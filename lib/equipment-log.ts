/**
 * Trailer & Equipment Log (Trae, 2026-12-17): etrailerlog@gmail.com ("Trailer Log") is where the crews send the pre-trip
 * inspection (PTI) each morning: for the truck they drive and for any trailer or machine they take with it. The app reads
 * every email there and keeps, for each trailer and machine, who took it last, with which truck, to which job, and when.
 *
 * What the crews really write (the mailbox, Dec 2026). The pieces are in any order, split by "-", "/", "." or spaces:
 *   "PTI-N14-105187-9/Trl.642/BC3"  truck N14, mileage, oil level, trailer 642, skid steer BC3
 *   "RR18/745/BC1", "LL12/363/Mini Ex", "U 21 504105-7 835 O", "PTI-Q17-T170-40103-O" (store 40103, O = out)
 *   "O15-30632-PTI", "TT20 PTI", "Pti q17 318956.5"   a truck's own PTI, no trailer
 * Peggy Wilmoth's written rule (4/23/25) was "Unit - Job# - O/I"; the "I" (back in) email almost never comes, so a trailer
 * named in a crew member's email = signed out to that person that day, and an "I" / "IN" = brought back.
 *
 * PURE module (no database): the reader, the "where is it now" rules and the labels. The sync pass that feeds it is
 * lib/equipment-log-sync.ts; the page is /assets/trailers; On the Clock and the Crew Board show today's.
 */
import { trucksIn, type TruckAsset } from '@/lib/truck-tools'

export type MoveKind = 'out' | 'in' | 'pti' | 'note'
export type LogAsset = TruckAsset & { type: string | null }

/** Asset types that are taken out with a truck (the ones the page tracks). */
export const TRACKED_TYPES = ['Trailer', 'Equipment', 'Machine'] as const
export const TRUCK_TYPES = ['Service Truck', 'Construction Truck', 'Pickup Truck'] as const
export const isTracked = (a: Pick<LogAsset, 'type' | 'unit_number'> | null | undefined) =>
  !!a && a.type !== 'Retired' && (TRACKED_TYPES.includes(a.type as (typeof TRACKED_TYPES)[number]) || /^T\d{3}$/i.test(a.unit_number))
export const isTruck = (a: Pick<LogAsset, 'type'> | null | undefined) => !!a && TRUCK_TYPES.includes(a.type as (typeof TRUCK_TYPES)[number])

/** Who may fix a row, set one aside or mark a unit in / out by hand: the same office roles that place truck tools. */
export const LOG_EDIT_ROLES: readonly string[] = [
  'owner', 'manager', 'shop_manager', 'construction_manager', 'construction_superintendent', 'construction_admin',
  'office_staff', 'parts_manager',
]
export const canEditLog = (role: string | null | undefined) => !!role && LOG_EDIT_ROLES.includes(role)

/** The Trailer Log mailbox. */
export const TRAILER_LOG_ADDRESS = 'etrailerlog@gmail.com'

/** Mail that is never a crew's PTI: Google's own notices and bounces. Read once, set aside. */
export const NOT_CREW_SENDER = /^(no-?reply|noreply|mailer-daemon|postmaster)@|@(accounts\.)?google\.com$/i

const REPLY_RE = /^\s*(re|fwd?|fw)\s*:/i
export const isReplySubject = (s: string | null | undefined) => REPLY_RE.test(s ?? '')
export const cleanSubject = (s: string | null | undefined) => (s ?? '').replace(/^(\s*(re|fwd?|fw)\s*:\s*)+/i, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const isTest = (s: string) => /^\s*test(ing)?\b/i.test(cleanSubject(s))

/** "12.489" (gallons) and "318956.5" (mileage) are numbers, not two pieces; "Trl.642" stays two. */
const dropDecimals = (s: string) => s.replace(/\d+\.\d+/g, ' ')
const tokens = (s: string) => s.split(/[\s\-–—_/,.;:()|#]+/).filter(Boolean)

/**
 * Out or in, from the subject. "O" / "OUT" / "I" / "IN" as its own piece, either as the LAST piece ("BC1-34516-O",
 * "T642 34516 out") or in capitals anywhere ("Truck, TJD, IN, CLEAN"). A lower-case "in" in the middle of a sentence
 * ("tools left in BC3") is English, not a direction.
 */
export function directionOf(subject: string): 'out' | 'in' | null {
  const t = tokens(cleanSubject(subject))
  if (!t.length) return null
  const word = (w: string): 'out' | 'in' | null => (/^(o|out)$/i.test(w) ? 'out' : /^(i|in)$/i.test(w) ? 'in' : null)
  const last = word(t[t.length - 1])
  if (last) return last
  for (const w of t) {
    if (w === 'OUT' || w === 'O') return 'out'
    if (w === 'IN' || w === 'I') return 'in'
  }
  if (/\b(checked|checking|taking|took)\s+out\b/i.test(subject)) return 'out'
  if (/\b(checked|checking)\s+in\b|\breturned\b|\bdropped off\b|\bbrought back\b/i.test(subject)) return 'in'
  return null
}

const PTI_RE = /\bP\.?T\.?I\b|pre[\s-]?trip|inspection/i

/** Words that belong in a checkout subject. Three or more OTHER words = a message about the unit, not a checkout. */
const CHECKOUT_WORDS = new Set(['pti', 'trl', 'trailer', 'dump', 'skid', 'steer', 'bobcat', 'mini', 'excavator', 'out', 'pre',
  'trip', 'inspection', 'truck', 'job', 'site', 'clean', 'flatbed', 'utility', 'tilt', 'ramp', 'fence', 'purge', 'test', 'and',
  'with', 'the', 'mixer', 'machine', 'equipment', 'store', 'mileage', 'miles', 'oil'])
export function isMessageSubject(subject: string): boolean {
  const words = tokens(cleanSubject(subject)).filter(w => /^[a-z]{3,}$/i.test(w) && !CHECKOUT_WORDS.has(w.toLowerCase()))
  return words.length >= 3
}

/**
 * "U 21 504105-7 835 O": a one-letter unit typed with a space. Joined to U21 only when U21 is a unit, so "SU 14709" or
 * "I 81" stay as written.
 */
function joinSpacedUnits(text: string, assets: readonly LogAsset[]): string {
  const units = new Set(assets.map(a => a.unit_number.toUpperCase()))
  return text.replace(/(^|[^A-Za-z0-9])([A-Za-z]{1,2}) (\d{1,3})(?![A-Za-z0-9])/g, (all, pre: string, l: string, d: string) =>
    units.has(`${l}${d}`.toUpperCase()) ? `${pre}${l}${d}` : all)
}

export type Units = {
  /** Trailers and machines named (what gets signed out). */
  tracked: LogAsset[]
  /** Trucks named (their own PTI; the first one pulls the trailer). */
  trucks: LogAsset[]
  /** Other units named (X24, shop units): logged like a truck's PTI. */
  other: LogAsset[]
  /** Trailer numbers written that are not in Assets ("Trl.6170"). */
  unknown: string[]
}

/** Every unit named in the subject. */
export function unitsIn(subject: string, assets: readonly LogAsset[]): Units {
  const text = joinSpacedUnits(dropDecimals(cleanSubject(subject)), assets)
  const found = trucksIn(text, assets) as LogAsset[]
  const t = tokens(text)
  const byNumber = (n: string) => assets.find(x => /^T\d{3}$/i.test(x.unit_number) && x.unit_number.slice(1) === n)
  const unknown: string[] = []
  t.forEach((w, i) => {
    // A trailer by its number alone ("074", "642"): exactly three digits that are a T### trailer's number.
    if (/^\d{3}$/.test(w)) { const a = byNumber(w); if (a && !found.some(f => f.id === a.id)) found.push(a) }
    // A trailer number not in Assets: "Trl.6170", "Trailer 6170", or "T6170".
    const afterTrl = i > 0 && /^(trl|trailer|tr)$/i.test(t[i - 1]) && /^\d{3,4}$/.test(w)
    const tShaped = /^T\d{3,4}$/i.test(w)
    if (afterTrl || tShaped) {
      const n = w.replace(/^T/i, '')
      if (!byNumber(n) && !assets.some(a => a.unit_number.toUpperCase() === `T${n}`) && !unknown.includes(`T${n}`)) unknown.push(`T${n}`)
    }
  })
  const live = found.filter(a => a.type !== 'Retired')
  return {
    // Trailers first, then the machine on it.
    tracked: live.filter(a => isTracked(a)).sort((a, b) => Number(b.type === 'Trailer') - Number(a.type === 'Trailer')),
    trucks: live.filter(a => !isTracked(a) && isTruck(a)),
    other: live.filter(a => !isTracked(a) && !isTruck(a)),
    unknown,
  }
}

/**
 * The job the unit went to. RPMail's own reading of the subject first ("SU-801", "SU 14709" -> SU-14709), else a 5-digit
 * store number that is a site on file, but never the piece right after the truck: that is the truck's mileage
 * ("O15-30632-PTI").
 */
export function siteOf(subject: string, rpmailSite: string | null | undefined, assets: readonly LogAsset[], isSite: (s: string) => boolean): string | null {
  if (rpmailSite?.trim()) return rpmailSite.trim()
  const text = joinSpacedUnits(dropDecimals(cleanSubject(subject)), assets)
  const t = tokens(text)
  const truckish = new Set(assets.filter(a => !isTracked(a)).map(a => a.unit_number.toUpperCase().replace(/^O/, '0')))
  for (let i = 0; i < t.length; i++) {
    if (!/^\d{5}$/.test(t[i]) || !isSite(t[i])) continue
    const prev = (t[i - 1] ?? '').toUpperCase().replace(/^O/, '0')
    if (truckish.has(prev)) continue
    return t[i]
  }
  return null
}

export type ReadRow = {
  asset_id: string | null; unit_text: string | null; kind: MoveKind; with_asset_id: string | null
  site: string | null; review: string | null
  /** Set aside as soon as it is read (a TEST email). */
  dismiss: string | null
}

export type LogEmail = { subject: string | null; has_att: boolean; site?: string | null; fromMailbox?: boolean }

/**
 * What one Trailer Log email says. One row per unit it names (the trailer and the skid steer on it both move, the truck
 * gets its PTI), one row per trailer number that is not in Assets (to be fixed), or one row with no unit and `review` set.
 * Replies ("Re: ..."), mail the mailbox sent and subjects that are sentences are notes: they never move a trailer.
 */
export function readLogEmail(m: LogEmail, assets: readonly LogAsset[], isSite: (s: string) => boolean = () => false): ReadRow[] {
  const subject = m.subject ?? ''
  const row = (r: Partial<ReadRow> & Pick<ReadRow, 'kind'>): ReadRow =>
    ({ asset_id: null, unit_text: null, with_asset_id: null, site: null, review: null, dismiss: null, ...r })
  if (isTest(subject)) return [row({ kind: 'note', dismiss: 'Test email' })]

  const talk = isReplySubject(subject) || !!m.fromMailbox || isMessageSubject(subject)
  const { tracked, trucks, other, unknown } = unitsIn(subject, assets)
  const dir = directionOf(subject)
  const site = siteOf(subject, m.site, assets, isSite)
  const puller = trucks[0] ?? other[0] ?? null
  const move: MoveKind = talk ? 'note' : dir === 'in' ? 'in' : 'out'
  const ptiKind: MoveKind = talk ? 'note' : 'pti'

  const rows: ReadRow[] = [
    ...tracked.map(a => row({ asset_id: a.id, unit_text: a.unit_number, kind: move, with_asset_id: puller?.id ?? null, site })),
    ...unknown.map(u => row({ unit_text: u, kind: move, with_asset_id: puller?.id ?? null, site,
      review: talk ? null : `Trailer ${u.replace(/^T/, '')} is not in Assets: fix the number or add the trailer` })),
    ...[...trucks, ...other].map(a => row({ asset_id: a.id, unit_text: a.unit_number, kind: ptiKind, site })),
  ]
  if (rows.length) return rows
  if (talk) return [row({ kind: 'note', site })]
  return [row({ kind: PTI_RE.test(subject) || m.has_att ? 'pti' : 'note', site, review: 'No trailer, machine or truck number in the subject' })]
}

// ── Where is it now ──────────────────────────────────────────────────────────

export type MoveRow = {
  id: string; asset_id: string | null; unit_text: string | null; kind: MoveKind; site: string | null; with_asset_id: string | null
  person_id: string | null; person_name: string | null; person_email: string | null; happened_at: string
  source: 'email' | 'app' | 'office'; subject: string | null; has_att: boolean; pretrip_id: string | null
  review: string | null; dismissed_at: string | null; note: string | null; mailbox_id: string | null; gmail_id: string | null
}

export type UnitState = {
  status: 'out' | 'in' | 'unknown'
  /** The out / in row that set the status. */
  last: MoveRow | null
  /** Newest PTI on file (any row with the PTI attached or finished in the app). */
  lastPti: MoveRow | null
  /** Out longer than this many days = flag it (it may have come back without an "in" email). */
  daysOut: number | null
}

/** Days out before the page asks whether it really is still out. */
export const LONG_OUT_DAYS = 14

/** The state of one unit from its rows (any order). Set-aside rows never count. */
export function unitState(rows: readonly MoveRow[], now = Date.now()): UnitState {
  const live = rows.filter(r => !r.dismissed_at).sort((a, b) => b.happened_at.localeCompare(a.happened_at))
  const last = live.find(r => r.kind === 'out' || r.kind === 'in') ?? null
  const lastPti = live.find(r => r.kind === 'pti' || r.pretrip_id || ((r.kind === 'out' || r.kind === 'in') && r.has_att)) ?? null
  const status = last?.kind === 'out' ? 'out' : last?.kind === 'in' ? 'in' : 'unknown'
  const daysOut = status === 'out' && last ? Math.floor((now - Date.parse(last.happened_at)) / 86_400_000) : null
  return { status, last, lastPti, daysOut }
}

/** Initials of a name, for the short "who": "Tristin J Dondero" -> "TJD". */
export const initialsOf = (name: string | null | undefined) => (name ?? '').split(/\s+/).filter(Boolean).map(w => w[0]!.toUpperCase()).join('')

export const kindLabel = (k: MoveKind) => (k === 'out' ? 'Out' : k === 'in' ? 'In' : k === 'pti' ? 'PTI' : 'Note')

/** The Trailer Log subject for a PTI finished in the app: Peggy's "unit - job - O/I", then what it is. */
export function trailerLogSubject(p: { unit: string; site: string | null; direction: 'out' | 'in' | null; checkedBy: string | null; flagged: boolean }): string {
  const parts = [p.unit.trim()]
  if (p.site?.trim()) parts.push(p.site.trim())
  if (p.direction) parts.push(p.direction === 'out' ? 'O' : 'I')
  return `${parts.join('-')} PTI${p.checkedBy ? ` ${initialsOf(p.checkedBy)}` : ''}${p.flagged ? ' - NEEDS ATTENTION' : ''}`
}
