// "Possibly 13400": the job site a tech was at on the day of a receipt they charged to a truck.
// Trae, 12/16/26: "If a technician charged blades and a pry bar in the middle of a job and put his truck number
// down - I want it flagged ... where I can get a site number the technician either left the site from or was at
// the entire day ... charged to 018 (Possibly 13400)".
// Where a tech was that day, best first:
//   1. their time clock: the per-site minutes log (`site_log`, most minutes first), else the job / store they clocked into
//   2. a construction dispatch that names them (lead or crew) for that date
// Fuel is left alone (fuel belongs on the truck). The pure half is tested in tests/charge-suggest.test.ts.

import { siteKey } from '@/lib/tank-charts'
import { nyDay } from '@/lib/time-clock'

export type ChargeHint = { site: string; also: string[]; source: 'clock' | 'dispatch' }

export type ClockRow = { profile_id: string; clock_in: string; site_log: unknown; store_number: string | null; job_site: string | null }
export type DispatchRow = { dispatch_date: string; site_number: string | null; people: { id: string | null; email: string | null }[] }
export type HintAsk = { id: string; date: string; profileId: string | null; email: string | null }

const NOT_A_SITE = /^(shop|office|home|yard|hill|n\/?a|none|-)$/i

function tidy(s: unknown): string | null {
  const t = typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : typeof s === 'number' ? String(s) : ''
  return t && !NOT_A_SITE.test(t) && t.length <= 40 ? t : null
}

/** Fuel stays on the truck: no hint for a fuel receipt. */
export function looksLikeFuel(e: { is_fuel?: boolean | null; gallons?: number | string | null; vendor?: string | null; description?: string | null }): boolean {
  if (e.is_fuel || Number(e.gallons) > 0) return true
  return /\b(fuel|gasoline|diesel|unleaded|fill ?up)\b|\bgas\b(?!\s*(cap|can|can's|cans|line|detector|monitor|valve))/i.test(`${e.vendor ?? ''} ${e.description ?? ''}`)
}

/** Sites from one day's clock entries, most time first. */
export function clockSites(rows: ClockRow[]): string[] {
  const mins = new Map<string, { label: string; minutes: number }>()
  const add = (raw: unknown, minutes: number) => {
    const label = tidy(raw); const key = label && siteKey(label)
    if (!label || !key) return
    const had = mins.get(key)
    mins.set(key, { label: had?.label ?? label, minutes: (had?.minutes ?? 0) + minutes })
  }
  for (const r of rows) {
    const log = Array.isArray(r.site_log) ? r.site_log as { site?: unknown; minutes?: unknown }[] : []
    if (log.length) for (const l of log) add(l?.site, Math.max(1, Number(l?.minutes) || 0))
    else { add(r.job_site, 1); add(r.store_number, 1) }
  }
  return [...mins.values()].sort((a, b) => b.minutes - a.minutes).map(v => v.label)
}

/** The hint for each receipt: clock first, else a dispatch. Receipts with nothing found are left out. */
export function buildHints(asks: HintAsk[], clocks: ClockRow[], dispatches: DispatchRow[]): Map<string, ChargeHint> {
  const byDay = new Map<string, ClockRow[]>()
  for (const c of clocks) {
    const k = `${c.profile_id}|${nyDay(c.clock_in)}`
    byDay.set(k, [...(byDay.get(k) ?? []), c])
  }
  const out = new Map<string, ChargeHint>()
  for (const a of asks) {
    const fromClock = a.profileId ? clockSites(byDay.get(`${a.profileId}|${a.date}`) ?? []) : []
    if (fromClock.length) { out.set(a.id, { site: fromClock[0], also: fromClock.slice(1, 4), source: 'clock' }); continue }
    const email = a.email?.toLowerCase() ?? null
    const seen = new Map<string, string>()
    for (const d of dispatches) {
      if (d.dispatch_date !== a.date) continue
      if (!d.people.some(p => (a.profileId && p.id === a.profileId) || (email && p.email?.toLowerCase() === email))) continue
      const label = tidy(d.site_number); const key = label && siteKey(label)
      if (label && key && !seen.has(key)) seen.set(key, label)
    }
    const sites = [...seen.values()]
    if (sites.length) out.set(a.id, { site: sites[0], also: sites.slice(1, 4), source: 'dispatch' })
  }
  return out
}

type Admin = { from: (t: string) => any } // eslint-disable-line @typescript-eslint/no-explicit-any

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** Load what buildHints needs for these receipts (one company) and return the hints. */
export async function loadChargeHints(admin: Admin, companyId: string, asks: HintAsk[]): Promise<Map<string, ChargeHint>> {
  if (!asks.length) return new Map()
  const dates = asks.map(a => a.date).sort()
  const from = dates[0], to = dates[dates.length - 1]

  // People known only by email: find their login.
  const emails = [...new Set(asks.filter(a => !a.profileId && a.email).map(a => a.email!.toLowerCase()))]
  if (emails.length) {
    const { data } = await admin.from('profiles').select('id, email').eq('company_id', companyId).in('email', emails)
    const idOf = new Map(((data ?? []) as { id: string; email: string }[]).map(p => [p.email.toLowerCase(), p.id]))
    asks = asks.map(a => a.profileId || !a.email ? a : { ...a, profileId: idOf.get(a.email.toLowerCase()) ?? null })
  }
  const ids = [...new Set(asks.map(a => a.profileId).filter((v): v is string => !!v))]

  const clocks: ClockRow[] = []
  if (ids.length) {
    const { data } = await admin.from('time_clock_entries')
      .select('profile_id, clock_in, site_log, store_number, con_jobs(site_number)')
      .eq('company_id', companyId).in('profile_id', ids)
      // a day either side: an Eastern day starts the evening before in UTC
      .gte('clock_in', `${addDays(from, -1)}T00:00:00Z`).lte('clock_in', `${addDays(to, 1)}T23:59:59Z`)
      .limit(5000)
    for (const r of (data ?? []) as { profile_id: string; clock_in: string; site_log: unknown; store_number: string | null; con_jobs: { site_number: string | null } | null }[]) {
      clocks.push({ profile_id: r.profile_id, clock_in: r.clock_in, site_log: r.site_log, store_number: r.store_number, job_site: r.con_jobs?.site_number ?? null })
    }
  }

  const { data: disp } = await admin.from('con_dispatches')
    .select('dispatch_date, site_number, lead, crew')
    .eq('company_id', companyId).gte('dispatch_date', from).lte('dispatch_date', to).limit(5000)
  type Person = { profile_id?: string | null; email?: string | null }
  const dispatches: DispatchRow[] = ((disp ?? []) as { dispatch_date: string; site_number: string | null; lead: Person | null; crew: Person[] | null }[])
    .map(d => ({
      dispatch_date: d.dispatch_date,
      site_number: d.site_number,
      people: [d.lead, ...(Array.isArray(d.crew) ? d.crew : [])].filter(Boolean).map(p => ({ id: p!.profile_id ?? null, email: p!.email ?? null })),
    }))

  return buildHints(asks, clocks, dispatches)
}
