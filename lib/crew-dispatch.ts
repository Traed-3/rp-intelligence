/**
 * Crew Dispatch — takes the place of the Smartsheet "Construction Dispatcher 2.0" (Trae, 12/04/26).
 * One row per crew per day. Pressing Dispatch tells the lead and the team (bell, phone push, email) and copies the
 * Construction Department mailbox and the person who sent it, the same people the Smartsheet workflow emailed.
 * This file is the rules only (safe for the browser); reading sites and sending live in crew-dispatch-send.ts.
 */
import { nyParts } from '@/lib/time-clock'

export type DispatchPerson = { name: string; email: string | null; profile_id: string | null }

export type Dispatch = {
  id: string
  company_id: string
  dispatch_date: string
  site_number: string
  job_id: string | null
  report_time: string | null
  lead: DispatchPerson | null
  crew: DispatchPerson[]
  /** Office staff and managers copied on the alert (Trae, 12/8/26). Not part of the crew. */
  cc?: DispatchPerson[] | null
  equipment: string[]
  tools: string[]
  instructions: string | null
  goals: string | null
  foreman_reminder: boolean
  sort_order: number
  dispatched_at: string | null
  dispatched_by: string | null
  created_at: string
  updated_at: string
}

export type SiteAddress = { address: string | null; city: string | null; state: string | null }

/** The times on the Smartsheet list. */
export const REPORT_TIMES = ['4:30', '4:45', '5:00', '5:30', '6:00', '6:15', '6:30', '6:45', '7:00', '7:15', '7:30', '7:45', '8:00', '8:15', '8:30', '9:00', '9:30', '10:00', '10:30', '11:00', '11:30', '12:00'] as const

export const FOREMAN_REMINDER = 'Make sure to complete the Tool Box Talk Sheet and the Site Sign In / Sign Out Sheet throughout the day.'

/** Roles offered in the lead and team pickers: the superintendent and the construction techs. No office staff (Trae, 12/08/26). */
export const DISPATCH_PEOPLE_ROLES: readonly string[] = ['construction_superintendent', 'construction_tech']

/** The only people outside those roles who are offered: Starsky Dodson and Trae Dodson (by profile id). */
export const DISPATCH_ALSO_PROFILE_IDS: readonly string[] = ['870d2ba3-0def-4384-a7b3-c5fc8ad6810c', '09d76016-7ed8-427d-83c3-1f94c484c1ce']

/** Who can be picked in the CC list on a card: the office and the managers (Trae, 12/8/26). */
export const DISPATCH_CC_ROLES: readonly string[] = ['owner', 'manager', 'office_staff', 'construction_manager', 'construction_superintendent', 'construction_admin', 'estimator', 'parts_manager', 'shop_manager', 'service_manager']

/** Copied on every dispatch, as the Smartsheet workflow did. */
export const DISPATCH_COPY_TO = 'econstruction.rp@gmail.com'

export const MY_DISPATCH_LINK = '/my/dispatch'

/** "SU 8001", "su-8001" and "SU8001" are the same site. */
export function siteKey(s: string | null | undefined): string {
  return (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function fmtDispatchDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'numeric', day: 'numeric', year: '2-digit' })
}

/** Sent, and nothing was saved on it afterwards. */
export function isCurrent(d: Pick<Dispatch, 'dispatched_at' | 'updated_at'>): boolean {
  return !!d.dispatched_at && new Date(d.updated_at).getTime() <= new Date(d.dispatched_at).getTime()
}

export function everyone(d: Pick<Dispatch, 'lead' | 'crew'>): DispatchPerson[] {
  const seen = new Set<string>()
  const out: DispatchPerson[] = []
  for (const p of [d.lead, ...(d.crew ?? [])]) {
    if (!p?.name) continue
    const k = p.profile_id ?? p.email?.toLowerCase() ?? p.name.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(p)
  }
  return out
}

export function isOn(d: Pick<Dispatch, 'lead' | 'crew'>, profileId: string, email?: string | null): boolean {
  const mail = email?.toLowerCase()
  return everyone(d).some(p => p.profile_id === profileId || (!!mail && p.email?.toLowerCase() === mail))
}

export function addressLine(a?: SiteAddress | null): string {
  if (!a) return ''
  return [a.address, [a.city, a.state].filter(Boolean).join(', ')].filter(Boolean).join(', ')
}

export function dispatchTitle(d: Dispatch): string {
  return `Dispatch ${fmtDispatchDay(d.dispatch_date)}: ${d.site_number || 'Assignment'}${d.report_time ? ` at ${d.report_time}` : ''}`
}

export function dispatchSummary(d: Dispatch): string {
  return [
    d.report_time ? `Be at the shop at ${d.report_time}.` : '',
    d.lead?.name ? `Lead: ${d.lead.name}.` : '',
    d.instructions ?? '',
  ].filter(Boolean).join(' ')
}

/** The truck-log mailboxes in RPMail: the construction log, and the company log the crews copy. */
export const TRUCK_LOG_MAILBOXES: readonly string[] = ['const.log.rp@gmail.com', 'rptrucklog@gmail.com']

export type TruckLogLine = { date: string; from_addr: string | null; site: string | null; subject: string | null; snippet: string | null }
export type SiteVisit = { name: string; time: string; arrived: boolean }

/**
 * Who the truck log puts at each site on a day (Trae, 12/11/26: Drew delivered to 28960 and Crew Dispatch still said
 * "no crew yet"). Only people in `nameByEmail` count, so a service call at the same store does not cover a construction job.
 * A line sent under another day's subject ("Re: 12/10/26 DML" sent the next morning) belongs to that day.
 * "@ 28960" = there; "L shop to 28960" = on the way. One entry per person per site: there beats on the way, earliest first.
 */
export function truckLogVisits(lines: TruckLogLine[], day: string, nameByEmail: Map<string, string>): Map<string, SiteVisit[]> {
  const best = new Map<string, Map<string, SiteVisit>>()
  for (const l of lines) {
    const name = nameByEmail.get((l.from_addr ?? '').toLowerCase())
    const key = siteKey(l.site)
    if (!name || !key) continue
    const when = nyParts(l.date)
    const m = /\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(l.subject ?? '')
    const logDay = m ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : when.day
    if (logDay !== day) continue
    const v: SiteVisit = { name, time: when.hhmm, arrived: /^\W*@/.test(l.snippet ?? '') }
    const at = best.get(key) ?? new Map<string, SiteVisit>()
    const had = at.get(name)
    if (!had || (v.arrived && !had.arrived) || (v.arrived === had.arrived && v.time < had.time)) at.set(name, v)
    best.set(key, at)
  }
  return new Map([...best].map(([k, at]) => [k, [...at.values()].sort((a, b) => a.time.localeCompare(b.time))]))
}

export function visitText(v: SiteVisit): string {
  return `${v.name} ${v.arrived ? 'there' : 'on the way'} ${v.time}`
}
