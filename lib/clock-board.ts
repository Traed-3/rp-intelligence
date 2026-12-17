/**
 * On the Clock board (/time/board): who is clocked in right now, where, and the last thing they logged.
 * Pure rules only; the page (app/(app)/time/board) reads the rows.
 *
 * Until the crews clock in on the app themselves, the open shifts come from their truck logs: ~/rps-timeclock/live.py on
 * the Mac Studio opens a shift from the day's first log line, keeps `notes` as "Truck log live | <newest line> (14:58)" (older rows say "(2:58 PM)"; both read),
 * and closes it with the typed times when the end-of-day line arrives (Trae, 12/8/26). A shift clocked in on the app has
 * no such note and simply shows without a "doing" line.
 */
import { nyDay } from '@/lib/time-clock'

export type BoardEntry = {
  id: string; profile_id: string; name: string; clock_in: string; clock_out: string | null; total_minutes: number | null
  notes: string | null; store_number: string | null; job_site: string | null; job_id: string | null; needs_review: boolean
  /** A fixed place for someone who works from a desk, whatever their log says. See homeOf. */
  home?: string | null
  /** Where they are when the log names no site: the shop crew is at the shop. See baseOf. */
  base?: string | null
  /** Someone who works from a desk at the office: "@ shop" (the office is at the shop) or no site reads as Office. See deskOf. */
  desk?: string | null
  /** Which part of the company they work in, for the board's sections. See deptOf. */
  dept?: Dept | null
}
export type Doing = { text: string; at: string | null }

const LIVE = /^Truck log live \| (.*?)(?: \((\d{1,2}:\d\d(?: [AP]M)?)\))?$/

/** "8:47 AM" / "1:19 PM" / "13:19" -> "08:47" / "13:19" / "13:19". RP uses military time (Trae, 12/17/26). */
export function military(t: string): string {
  const m = /^(\d{1,2}):(\d\d)(?: ([AP])M)?$/.exec(t.trim())
  if (!m) return t
  let h = Number(m[1])
  if (m[3]) h = (h % 12) + (m[3] === 'P' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/** The newest log line kept on a live shift, and the time it was sent (24-hour). Null for any other note. */
export function doingOf(notes: string | null | undefined): Doing | null {
  const m = LIVE.exec((notes ?? '').trim())
  if (!m || !m[1].trim()) return null
  return { text: m[1].trim(), at: m[2] ? military(m[2]) : null }
}

export const ROAD = 'On the road', NO_SITE = 'No site logged', OFFICE = 'Construction Office', DESK = 'Office'
/**
 * People who are always at the same desk. Peggy (construction admin) works from her office in the construction
 * department and is always there (Trae, 12/9/26), so she never belongs under "No site logged" or a site her log mentions.
 */
export function homeOf(role: string | null | undefined): string | null {
  return role === 'construction_admin' ? OFFICE : null
}
/**
 * People who work from a desk at the office (Trae, 12/11/26: Chris Hullihen's card said "Shop" from his "@ shop" line, and
 * "it should say office"; the office and the shop are the same building, so "@ shop" from the office staff means the office).
 * By the employee file's department (Office, Management) or a desk login (owner, manager, office staff, viewer).
 * A site or "on the road" in their log still shows as that.
 */
export function deskOf(role: string | null | undefined, department?: string | null): string | null {
  const d = (department ?? '').trim().toLowerCase()
  return d === 'office' || d === 'management' || ['owner', 'manager', 'office_staff', 'viewer'].includes(role ?? '') ? DESK : null
}
/** The shop crew works at the shop unless the log puts them somewhere else, so a line like "NN14 cab rust repair" means Shop. */
export function baseOf(role: string | null | undefined): string | null {
  return role === 'shop_employee' || role === 'shop_manager' || role === 'mechanic' ? 'Shop' : null
}

/**
 * The board's sections (Trae, 12/11/26: the company truck log rptrucklog@ "encompasses the company - I want the service
 * department and the shop separated out from each other"). Construction is split by site underneath; the rest are one list.
 * MAINTENANCE DEPARTMENT (Trae, 12/11/26): the shop crew, DQF department `mechanics`: Austin Renner (lead mechanic), Ritchie
 * Yatsko (mechanic / shop admin), Ariel Kerner (mechanic / facility maintenance), William Longo (mechanic / facility
 * maintenance / shop fabricator). "Shop" is still a PLACE (placeOf), for anyone at the shop.
 */
export const DEPTS = ['Construction', 'Service', 'Maintenance', 'Parts', 'Office'] as const
export type Dept = typeof DEPTS[number]
export const DEPT_LABEL: Record<Dept, string> = { Construction: 'Construction', Service: 'Service Department', Maintenance: 'Maintenance Department', Parts: 'Parts', Office: 'Office' }
const HR_DEPT: Record<string, Dept> = { construction: 'Construction', service: 'Service', mechanics: 'Maintenance', maintenance: 'Maintenance', shop: 'Maintenance', parts: 'Parts', office: 'Office', management: 'Office' }
/**
 * The board section: THE EMPLOYEE FILE decides (Trae, 12/11/26: "if chris employee file (which is the dqf) says what he is then
 * why is on the clock showing different - it should verify with employee file"): DQF & Certs hr_employees.department. Only
 * someone with no department on an employee file falls back to `profiles.board_dept`, then to their login role. To move
 * someone to another section, change the department on their employee file.
 * The construction admin (Peggy) is in Office by her file; her place card still says Construction Office (homeOf).
 */
export function deptOf(department: string | null | undefined, role: string | null | undefined, override?: string | null): Dept {
  const d = HR_DEPT[(department ?? '').trim().toLowerCase()]
  if (d) return d
  const o = HR_DEPT[(override ?? '').trim().toLowerCase()]
  if (o) return o
  if (role === 'construction_admin') return 'Office'
  if ((role ?? '').startsWith('construction')) return 'Construction'
  if (role === 'service_tech') return 'Service'
  if (role === 'mechanic' || role === 'shop_employee' || role === 'shop_manager') return 'Maintenance'
  if (role === 'parts_manager') return 'Parts'
  return 'Office'
}
const SHOP = /(?:^|[\s@])(?:the\s+)?shop\b/i
/** Where the person is, for grouping: on the road, the job's site, the site named in the log, "Shop", or no site logged. */
export function placeOf(e: Pick<BoardEntry, 'job_site' | 'store_number' | 'notes' | 'home' | 'base' | 'desk'>): string {
  if (e.home) return e.home
  const p = fieldPlace(e)
  return e.desk && (p === 'Shop' || p === NO_SITE) ? e.desk : p
}
function fieldPlace(e: Pick<BoardEntry, 'job_site' | 'store_number' | 'notes' | 'base'>): string {
  const d = doingOf(e.notes)
  if (d && new RegExp(ARRIVE.source + '(?:the\\s+)?shop\\b', 'i').test(d.text)) return 'Shop'
  if (isMoving(e.notes)) return ROAD                       // "L 10654 to shop": they have left, wherever they are headed
  const site = (e.job_site ?? e.store_number ?? '').trim()
  if (site) return site
  if (d && SHOP.test(d.text)) return 'Shop'
  if (e.base && d && ARRIVE.test(d.text)) return NO_SITE   // "Arrive Maaco": the shop crew is somewhere else, not at the shop
  return e.base ?? NO_SITE
}
/** An arriving line: "@ ...", "at ...", "now at ...", "arrive(d) (at) ...". */
const ARRIVE = /^(?:@|at\b|now at\b|arrived?\b(?:\s+at\b)?)\s*/i

/** "On the way" when the newest line is a leaving line ("L shop to 46623", "Leaving 46623 heading to 22095"). */
export function isMoving(notes: string | null | undefined): boolean {
  const d = doingOf(notes)
  if (!d || /^(?:@|at\b|now at\b|arrived?\b)/i.test(d.text)) return false
  // "L46623 to 22095" is leaving; "L12 tie rod ends" is the shop working on truck L12 (Trae's shop, 12/11/26), so a glued L
  // needs a "to" after it.
  return /(?:^|\s)(?:(?:L|LT|leaving|left)\s+\S|L\d\S*\s+to\s)/i.test(d.text)
}

export type PlaceGroup = { place: string; people: BoardEntry[] }
/** One section of the board. `places`: the section split by where people are (used for Construction); `people`: everyone in it by name. */
export type DeptGroup = { dept: Dept; people: BoardEntry[]; places: PlaceGroup[] }
export type Board = {
  on: DeptGroup[]
  out: BoardEntry[]
  absent: { profile_id: string; name: string; dept?: Dept | null }[]
}
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
const deptRank = (d: Dept | null | undefined) => DEPTS.indexOf(d ?? 'Office')

/**
 * Today's board. `entries`: every shift that started today (Eastern) or is still open. `regulars`: the people who have
 * had time lately, so someone with nothing today shows as "not in". One line per person: an open shift wins over a closed one.
 */
export function buildBoard(entries: BoardEntry[], regulars: { profile_id: string; name: string; dept?: Dept | null }[], now: Date = new Date()): Board {
  const today = nyDay(now)
  const mine = entries.filter(e => !e.clock_out || nyDay(e.clock_in) === today)
  const open = new Map<string, BoardEntry>(), closed = new Map<string, BoardEntry>()
  for (const e of [...mine].sort((a, b) => a.clock_in.localeCompare(b.clock_in))) (e.clock_out ? closed : open).set(e.profile_id, e)
  const rank = (p: string) => p === ROAD ? 1 : p === 'Shop' ? 2 : p === OFFICE || p === DESK ? 3 : p === NO_SITE ? 4 : 0
  const depts = new Map<Dept, BoardEntry[]>()
  for (const e of open.values()) { const d = e.dept ?? 'Office'; depts.set(d, [...(depts.get(d) ?? []), e]) }
  const on = [...depts.entries()].sort((a, b) => deptRank(a[0]) - deptRank(b[0])).map(([dept, people]) => {
    const groups = new Map<string, BoardEntry[]>()
    for (const e of people) groups.set(placeOf(e), [...(groups.get(placeOf(e)) ?? []), e])
    const places = [...groups.entries()]
      .map(([place, ps]) => ({ place, people: ps.sort(byName) }))
      .sort((a, b) => rank(a.place) - rank(b.place) || b.people.length - a.people.length || a.place.localeCompare(b.place, undefined, { numeric: true }))
    return { dept, people: [...people].sort(byName), places }
  })
  const out = [...closed.values()].filter(e => !open.has(e.profile_id)).sort((a, b) => deptRank(a.dept) - deptRank(b.dept) || byName(a, b))
  const seen = new Set([...open.keys(), ...closed.keys()])
  const absent = regulars.filter(r => !seen.has(r.profile_id)).sort((a, b) => deptRank(a.dept) - deptRank(b.dept) || byName(a, b))
  return { on, out, absent }
}
