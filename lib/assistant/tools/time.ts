// Hours: a person's own (Time Entries) and, for the payroll roles, everyone's (Reports → Payroll).
// The numbers are worked out the same way the Payroll report does it: closed shifts only, Eastern days, pay week
// Thursday through Wednesday, overtime past 40 hours in a pay week. So an answer here always matches that report.

import { addDaysTo, hoursText, isDay, nyDay, nyRange, nyTime, payWeekOf, splitOvertime } from '@/lib/time-clock'
import { type AssistantCtx, type ToolDef, out, term, today } from '../types'

type Entry = {
  profile_id: string; clock_in: string; clock_out: string | null; total_minutes: number | null; break_minutes: number | null
  is_approved: boolean; needs_review: boolean; review_reason: string | null; fix_requested_at: string | null
  store_number: string | null; con_jobs: { site_number: string | null } | null
}

const MAX_DAYS = 62

/** The days a question is about. "week" always means the pay week (Thu–Wed). A typed range wins. */
export function hoursRange(input: Record<string, unknown>, now = today()): { start: string; end: string; label: string } {
  if (isDay(input.from)) {
    const to = isDay(input.to) && input.to >= input.from ? input.to : input.from
    const end = to > addDaysTo(input.from, MAX_DAYS - 1) ? addDaysTo(input.from, MAX_DAYS - 1) : to
    return { start: input.from, end, label: 'the dates asked for' }
  }
  if (input.period === 'last_week') return { ...payWeekOf(addDaysTo(now, -7)), label: 'last pay week' }
  if (input.period === 'today') return { start: now, end: now, label: 'today' }
  if (input.period === 'yesterday') return { start: addDaysTo(now, -1), end: addDaysTo(now, -1), label: 'yesterday' }
  return { ...payWeekOf(now), label: 'this pay week' }
}

async function loadEntries(ctx: AssistantCtx, start: string, end: string, profileIds: string[] | null): Promise<Entry[]> {
  const { from, before } = nyRange(start, end)
  const rows: Entry[] = []
  for (let page = 0; page < 5; page++) {
    let q = ctx.admin.from('time_clock_entries')
      .select('profile_id, clock_in, clock_out, total_minutes, break_minutes, is_approved, needs_review, review_reason, fix_requested_at, store_number, con_jobs(site_number)')
      .eq('company_id', ctx.companyId).gte('clock_in', from).lt('clock_in', before).order('clock_in').range(page * 1000, page * 1000 + 999)
    if (profileIds) q = q.in('profile_id', profileIds)
    const { data } = await q
    rows.push(...((data ?? []) as unknown as Entry[]))
    if ((data ?? []).length < 1000) break
  }
  return rows
}

/** One person's hours from their entries: day lines, pay-week totals, and what is not final yet. */
export function summarize(entries: Entry[]) {
  const byDay: Record<string, number> = {}
  const days = entries.map(e => {
    const day = nyDay(e.clock_in)
    if (e.clock_out) byDay[day] = (byDay[day] ?? 0) + (e.total_minutes ?? 0)
    return {
      day, in: nyTime(e.clock_in), out: e.clock_out ? nyTime(e.clock_out) : null,
      hours: e.clock_out ? hoursText(e.total_minutes) : null,
      site: e.con_jobs?.site_number ?? e.store_number ?? null,
      ...(e.clock_out ? {} : { still_open: true }),
      ...(e.needs_review ? { on_hold: (e.review_reason ?? '').trim() || 'a manager needs to check this day' } : {}),
      ...(e.fix_requested_at && !e.needs_review ? { correction_asked: true } : {}),
    }
  })
  const split = splitOvertime(byDay)
  return {
    total_hours: hoursText(split.regular + split.overtime), regular_hours: hoursText(split.regular), overtime_hours: hoursText(split.overtime),
    pay_weeks: split.weeks.map(w => ({ thursday: w.start, wednesday: w.end, hours: hoursText(w.minutes), overtime: hoursText(w.overtime) })),
    days,
    not_final: days.filter(d => 'still_open' in d || 'on_hold' in d || 'correction_asked' in d).length,
    not_approved_yet: entries.filter(e => e.clock_out && !e.is_approved).length,
  }
}

const PERIOD = { type: 'string', enum: ['this_week', 'last_week', 'today', 'yesterday'], description: 'this_week (default) and last_week are PAY weeks, Thursday through Wednesday.' } as const
const NOTE = 'The pay week runs Thursday through Wednesday. Crew hours come from the truck log and are loaded each weekday morning, so the last day or two may not be in yet. Days marked on_hold or still_open are not counted until a manager fixes them.'

export const timeTools: ToolDef[] = [
  {
    name: 'my_hours', area: 'time',
    description: "The signed-in person's OWN hours: total, regular and overtime, each day's start and stop, by pay week. Use for \"my hours last week\", \"how many hours do I have\", \"what time did I clock out Tuesday\". Never for someone else's hours.",
    input_schema: { type: 'object', properties: { period: PERIOD, from: { type: 'string', description: 'YYYY-MM-DD, for a range other than a pay week (up to 62 days)' }, to: { type: 'string', description: 'YYYY-MM-DD' } } },
    async run(input, ctx) {
      const r = hoursRange(input)
      const entries = await loadEntries(ctx, r.start, r.end, [ctx.userId])
      return out({ for: ctx.fullName, range: r, ...summarize(entries), note: NOTE, link: '/time' })
    },
  },
  {
    name: 'payroll_hours', area: 'payroll',
    description: "Hours for the company or for one named person, the same numbers as the Payroll report: total, regular and overtime per person. Give a name to get that person's days. Use for \"how many hours did Brandon have last week\", \"who has overtime this week\", \"total hours last pay week\".",
    input_schema: { type: 'object', properties: { person: { type: 'string', description: 'Part of a name. Leave out for everyone.' }, period: PERIOD, from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } } },
    async run(input, ctx) {
      const r = hoursRange(input)
      const { data: people } = await ctx.admin.from('profiles').select('id, full_name').eq('company_id', ctx.companyId)
      const nameOf = new Map((people ?? []).map(p => [p.id as string, (p.full_name as string) ?? 'Unknown']))
      const name = term(input.person, 40).toLowerCase()
      let only: string[] | null = null
      if (name) {
        const words = name.split(' ').filter(Boolean)
        only = (people ?? []).filter(p => words.every(w => String(p.full_name ?? '').toLowerCase().includes(w))).map(p => p.id as string)
        if (!only.length) return out({ found: 0, message: `Nobody named "${name}" is in the app.` })
      }
      const entries = await loadEntries(ctx, r.start, r.end, only)
      const byPerson = new Map<string, Entry[]>()
      for (const e of entries) byPerson.set(e.profile_id, [...(byPerson.get(e.profile_id) ?? []), e])
      const rows = [...byPerson.entries()].map(([id, list]) => ({ name: nameOf.get(id) ?? 'Unknown', ...summarize(list) })).sort((a, b) => a.name.localeCompare(b.name))
      const link = `/reports/payroll?period=custom&start=${r.start}&end=${r.end}`
      if (only && rows.length <= 3) return out({ range: r, people: rows, note: NOTE, link })
      // Everyone: one line each, no day detail (ask about one person for their days).
      const mins = (h: string) => Math.round(Number(h) * 60)
      return out({
        range: r, people_with_time: rows.length,
        total_hours: hoursText(rows.reduce((s, p) => s + mins(p.total_hours), 0)), overtime_hours: hoursText(rows.reduce((s, p) => s + mins(p.overtime_hours), 0)),
        people: rows.map(p => ({ name: p.name, total: p.total_hours, regular: p.regular_hours, overtime: p.overtime_hours, not_final: p.not_final })),
        note: NOTE, link,
      })
    },
  },
]
