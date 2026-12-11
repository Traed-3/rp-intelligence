/**
 * Crew Board — where everyone is on a given day and who they are with (Trae, 12/08/26).
 * Two places say who is on a job:
 *   1. Crew Dispatch cards (con_dispatches): what was actually sent to the crew. These win for their site.
 *   2. A crew set on the Crew Board itself (con_crew_assignments): wins over the Master Schedule for that site and day.
 *   3. The red initials on the Master Schedule, which sync into con_schedule_entries.crew.
 * Initials are matched to people through con_contacts.initials, which are the initials each person signs their truck log
 * with ("12/11/26 DML"); the shorter ones the Master Schedule uses ("DL") are kept in con_contacts.alt_initials and map
 * to the same person, who is always shown by the truck-log initials (Trae, 12/11/26). Server-side only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { everyone, siteKey, type Dispatch, type DispatchPerson } from './crew-dispatch'

export type RosterPerson = { initials: string; name: string; title: string | null; email: string | null }
export type Roster = {
  /** Truck-log initials and the Master Schedule's older ones, both to the person. */
  byInitials: Map<string, RosterPerson>
  /** Everyone once, by name. */
  people: RosterPerson[]
  byEmail: Map<string, RosterPerson>
  byName: Map<string, RosterPerson>
  /** Construction people who should be somewhere every work day. */
  fieldCrew: RosterPerson[]
}

const cleanName = (s: string) => s.replace(/"[^"]*"/g, ' ').replace(/\s+-\s+.*$/, '').replace(/\s+/g, ' ').trim()

export async function loadRoster(admin: SupabaseClient, companyId: string): Promise<Roster> {
  // `initials` may not exist yet on a database that has not had the migration; then nobody has a name and initials show as typed.
  const { data } = await admin.from('con_contacts').select('name, title, email, initials, alt_initials')
    .eq('company_id', companyId).eq('kind', 'employee').eq('is_active', true).not('initials', 'is', null)
  return buildRoster((data ?? []) as RosterRow[])
}

type RosterRow = { name: string; title: string | null; email: string | null; initials: string; alt_initials?: string[] | null }

/** One person per row; someone's own initials win over another person's older ones. */
export function buildRoster(rows: RosterRow[]): Roster {
  const roster: Roster = { byInitials: new Map(), people: [], byEmail: new Map(), byName: new Map(), fieldCrew: [] }
  const withAlt: [RosterPerson, string[]][] = []
  for (const r of rows) {
    const p: RosterPerson = { initials: r.initials.trim().toUpperCase(), name: cleanName(r.name), title: r.title, email: r.email }
    roster.byInitials.set(p.initials, p)
    roster.people.push(p)
    withAlt.push([p, r.alt_initials ?? []])
    if (p.email) roster.byEmail.set(p.email.toLowerCase(), p)
    roster.byName.set(p.name.toLowerCase(), p)
    if (/construction/i.test(p.title ?? '')) roster.fieldCrew.push(p)
  }
  for (const [p, alt] of withAlt) for (const a of alt) {
    const k = a.trim().toUpperCase()
    if (k && !roster.byInitials.has(k)) roster.byInitials.set(k, p)
  }
  roster.people.sort((a, b) => a.name.localeCompare(b.name))
  roster.fieldCrew.sort((a, b) => a.name.localeCompare(b.name))
  return roster
}

/** "DL" (Master Schedule) -> "DML" (truck log). Initials nobody has claimed come back as typed. */
export function canonInitials(roster: Roster, initials: string): string {
  const k = initials.trim().toUpperCase()
  return roster.byInitials.get(k)?.initials ?? k
}

/** "JBS" -> "Jonathan Smith"; initials nobody has claimed come back as typed. */
export function crewName(roster: Roster, initials: string): string {
  return roster.byInitials.get(initials.toUpperCase())?.name ?? initials
}

/** The schedule initials for a person on a Crew Dispatch card. */
export function initialsOf(roster: Roster, p: DispatchPerson): string {
  const hit = (p.email && roster.byEmail.get(p.email.toLowerCase())) || roster.byName.get(cleanName(p.name).toLowerCase())
  if (hit) return hit.initials
  // Same first and last name as someone on the roster ("Andrew Lewis" is Andrew "Drew" Lewis).
  const words = cleanName(p.name).split(' ')
  for (const r of roster.byName.values()) {
    const rw = r.name.split(' ')
    if (rw[0].toLowerCase() === words[0]?.toLowerCase() && rw[rw.length - 1].toLowerCase() === words[words.length - 1]?.toLowerCase()) return r.initials
  }
  return words.map(w => w[0]).join('').toUpperCase() || '?'
}

export type CrewStop = {
  site: string; task: string | null; jobId: string | null; stage: string | null; address: string | null; order: number
  /** Set on the Crew Board, not read off the Master Schedule. */
  manual?: boolean
  /** The site as the Crew Board files it; empty for a row with no site number (its crew cannot be set here). */
  key?: string
}
export type CrewGroup = {
  key: string
  source: 'dispatch' | 'schedule'
  lead: string | null       // initials
  members: string[]         // initials, lead first
  reportTime: string | null
  stops: CrewStop[]
}
export type PersonRow = { initials: string; name: string; sites: string[]; with: string[]; status: 'working' | 'off' | 'open' }
export type CrewDay = {
  groups: CrewGroup[]
  noCrew: CrewStop[]                        // on the schedule this day, nobody on it yet
  off: { who: string[]; note: string | null }[]
  people: PersonRow[]
}

type Entry = {
  id: string; schedule_date: string; entry_type: string | null; job_id: string | null; site_number: string | null
  task_description: string | null; crew: string[] | null; sort_order: number | null; stage_text: string | null
}
export type CrewAssignment = { work_date: string; site_key: string; site_number: string; job_id: string | null; crew: string[] }
type JobLite = { id: string; site_number: string | null; stage: string | null; scope_of_work: string | null; facility_address: string | null }

/** "In-Progress JBS-TB 2" -> 2: the stop number typed after the initials on the Master Schedule. */
function stopNumber(e: Entry): number {
  const m = (e.stage_text ?? '').match(/\s(\d{1,2})\s*$/)
  return m ? Number(m[1]) : 50 + (e.sort_order ?? 0)
}

export async function loadCrewDay(admin: SupabaseClient, companyId: string, date: string, roster: Roster): Promise<CrewDay> {
  const [{ data: dRows }, { data: eRows }, { data: aRows }] = await Promise.all([
    admin.from('con_dispatches').select('*').eq('company_id', companyId).eq('dispatch_date', date).order('sort_order').order('created_at'),
    admin.from('con_schedule_entries').select('id, schedule_date, entry_type, job_id, site_number, task_description, crew, sort_order, stage_text')
      .eq('company_id', companyId).eq('schedule_date', date).order('sort_order'),
    // Missing table (migration not run yet) just means nobody has set a crew here.
    admin.from('con_crew_assignments').select('work_date, site_key, site_number, job_id, crew').eq('company_id', companyId).eq('work_date', date).order('created_at'),
  ])
  const dispatches = (dRows ?? []) as Dispatch[]
  const entries = (eRows ?? []) as Entry[]
  const assigned = new Map(((aRows ?? []) as CrewAssignment[]).map(a => [a.site_key, a]))
  const jobIds = [...new Set([...entries.map(e => e.job_id), ...dispatches.map(d => d.job_id), ...[...assigned.values()].map(a => a.job_id)].filter((x): x is string => !!x))]
  const { data: jRows } = jobIds.length
    ? await admin.from('con_jobs').select('id, site_number, stage, scope_of_work, facility_address').in('id', jobIds)
    : { data: [] }
  const jobById = new Map(((jRows ?? []) as JobLite[]).map(j => [j.id, j]))

  const stopOf = (e: Entry): CrewStop => {
    const job = e.job_id ? jobById.get(e.job_id) : null
    const site = e.site_number || job?.site_number || e.task_description || '—'
    return {
      key: siteKey(e.site_number || job?.site_number || ''),
      site, task: e.task_description && e.task_description !== site ? e.task_description : job?.scope_of_work ?? null,
      jobId: job?.id ?? null, stage: job?.stage ?? null, address: job?.facility_address ?? null, order: stopNumber(e),
    }
  }
  const jobEntries = entries.filter(e => e.entry_type !== 'time_off' && e.entry_type !== 'note')
  const entryBySite = new Map(jobEntries.map(e => [siteKey(e.site_number || (e.job_id ? jobById.get(e.job_id)?.site_number : '') || ''), e]))

  const groups: CrewGroup[] = []
  const covered = new Set<string>()
  for (const d of dispatches) {
    const people = everyone(d)
    if (people.length === 0) continue
    covered.add(siteKey(d.site_number))
    const e = entryBySite.get(siteKey(d.site_number))
    const job = d.job_id ? jobById.get(d.job_id) : null
    const stop: CrewStop = e ? { ...stopOf(e), site: d.site_number } : {
      site: d.site_number, task: d.goals || d.instructions || job?.scope_of_work || null,
      jobId: job?.id ?? null, stage: job?.stage ?? null, address: job?.facility_address ?? null, order: 0,
    }
    groups.push({
      key: `d:${d.id}`, source: 'dispatch', lead: d.lead?.name ? initialsOf(roster, d.lead) : null,
      members: people.map(p => initialsOf(roster, p)), reportTime: d.report_time, stops: [stop],
    })
  }

  // Master Schedule initials, or the crew set on the Crew Board for that site: the same set of people on several rows
  // is one crew making several stops.
  const noCrew: CrewStop[] = []
  const bySet = new Map<string, CrewGroup>()
  const place = (stop: CrewStop, initials: string[]) => {
    const crew = [...new Set(initials.map(c => canonInitials(roster, c)).filter(Boolean))]
    if (crew.length === 0) { noCrew.push(stop); return }
    const setKey = [...crew].sort().join('-')
    let g = bySet.get(setKey)
    if (!g) { g = { key: `s:${setKey}`, source: 'schedule', lead: null, members: crew, reportTime: null, stops: [] }; bySet.set(setKey, g); groups.push(g) }
    g.stops.push(stop)
  }
  const used = new Set<string>()
  for (const e of jobEntries) {
    const key = siteKey(e.site_number || (e.job_id ? jobById.get(e.job_id)?.site_number : '') || '')
    if (key && covered.has(key)) continue
    const a = key ? assigned.get(key) : undefined
    if (a) used.add(key)
    place(a ? { ...stopOf(e), manual: true } : stopOf(e), a ? a.crew : e.crew ?? [])
  }
  // A crew put on a site that is not on the Master Schedule that day.
  for (const a of assigned.values()) {
    if (used.has(a.site_key) || covered.has(a.site_key) || a.crew.length === 0) continue
    const job = a.job_id ? jobById.get(a.job_id) : null
    place({ key: a.site_key, site: a.site_number, task: job?.scope_of_work ?? null, jobId: job?.id ?? null, stage: job?.stage ?? null, address: job?.facility_address ?? null, order: 90, manual: true }, a.crew)
  }
  for (const g of groups) g.stops.sort((a, b) => a.order - b.order)

  const off = entries.filter(e => e.entry_type === 'time_off').map(e => ({
    who: (e.crew ?? []).map(c => canonInitials(roster, c)).filter(Boolean),
    note: [e.site_number, e.task_description].filter(Boolean).join(' ') || null,
  }))

  // One line per person.
  const rows = new Map<string, PersonRow>()
  const row = (i: string) => {
    let r = rows.get(i)
    if (!r) { r = { initials: i, name: crewName(roster, i), sites: [], with: [], status: 'working' }; rows.set(i, r) }
    return r
  }
  for (const g of groups) for (const m of g.members) {
    const r = row(m)
    for (const s of g.stops) if (!r.sites.includes(s.site)) r.sites.push(s.site)
    for (const o of g.members) if (o !== m && !r.with.includes(o)) r.with.push(o)
  }
  for (const o of off) for (const w of o.who) {
    const i = w.toUpperCase()
    if (!rows.has(i)) rows.set(i, { initials: i, name: crewName(roster, i), sites: [], with: [], status: 'off' })
  }
  for (const p of roster.fieldCrew) if (!rows.has(p.initials)) rows.set(p.initials, { initials: p.initials, name: p.name, sites: [], with: [], status: 'open' })
  const rank = { working: 0, open: 1, off: 2 }
  const people = [...rows.values()].sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name))

  return { groups, noCrew, off, people }
}

/**
 * For the calendars: who is on each site each day, from Crew Dispatch cards.
 * Key is `${date}|${siteKey}`; the schedule's own initials are used when a card does not cover the entry.
 */
export async function loadDispatchCrewMap(admin: SupabaseClient, companyId: string, start: string, end: string, roster: Roster): Promise<Map<string, string[]>> {
  const { data } = await admin.from('con_dispatches').select('dispatch_date, site_number, lead, crew')
    .eq('company_id', companyId).gte('dispatch_date', start).lte('dispatch_date', end)
  const map = new Map<string, string[]>()
  for (const d of (data ?? []) as Pick<Dispatch, 'dispatch_date' | 'site_number' | 'lead' | 'crew'>[]) {
    const k = `${d.dispatch_date}|${siteKey(d.site_number)}`
    const cur = map.get(k) ?? []
    for (const p of everyone(d)) { const i = initialsOf(roster, p); if (!cur.includes(i)) cur.push(i) }
    map.set(k, cur)
  }
  return map
}

/** For the calendars: the crews set on the Crew Board, same key as loadDispatchCrewMap. */
export async function loadBoardCrewMap(admin: SupabaseClient, companyId: string, start: string, end: string): Promise<Map<string, string[]>> {
  const { data } = await admin.from('con_crew_assignments').select('work_date, site_key, crew')
    .eq('company_id', companyId).gte('work_date', start).lte('work_date', end)
  return new Map(((data ?? []) as Pick<CrewAssignment, 'work_date' | 'site_key' | 'crew'>[]).map(a => [`${a.work_date}|${a.site_key}`, a.crew]))
}

/**
 * The crew to show on a schedule entry: the crew set on the Crew Board, else its own initials,
 * else the Crew Dispatch card for that site and day.
 */
export function entryCrew(e: { schedule_date: string; site_number: string | null; crew: string[] | null }, siteNumber: string | null | undefined, dispatchCrew: Map<string, string[]>, boardCrew?: Map<string, string[]>, roster?: Roster): string[] {
  const key = `${e.schedule_date}|${siteKey(e.site_number || siteNumber || '')}`
  const crew = boardCrew?.get(key) ?? (e.crew?.length ? e.crew : dispatchCrew.get(key) ?? [])
  return roster ? [...new Set(crew.map(i => canonInitials(roster, i)))] : crew
}
