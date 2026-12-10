/**
 * Sump / UDC / spill bucket integrity tests filled on the phone at the site. The site's state decides which agency form
 * the finished PDF is printed on:
 *   MD → MDE "Maryland Catchment Basin and Containment Sump Test Report" (March 2017, 3 items per page)
 *   every other state (VA, WV) → the RPS "Hydro Testing Report Form" (Trae's own sheet, 6 buckets/sumps per page)
 * PURE module: option lists, labels, state detection and the shapes the form, the PDF and the actions share.
 */

/** A site's two-letter state. Maryland prints on the MDE form; every other state prints on the RPS hydro form. */
export type TestState = string
export type ItemKind = 'spill_bucket' | 'stage1_bucket' | 'udc' | 'stp' | 'tank_top' | 'transition' | 'vent_riser' | 'other'
export type YNA = 'yes' | 'no' | 'na'

/** The two forms. `state` on a test is the site's real two-letter state ('XX' when it could not be told and the tech picked the RPS form). */
export const FORMS: { value: 'MD' | 'OTHER'; label: string; agency: string; form: string }[] = [
  { value: 'MD', label: 'Maryland', agency: 'MDE', form: 'MDE Catchment Basin and Containment Sump Test Report' },
  { value: 'OTHER', label: 'Any other state', agency: 'RPS hydro', form: 'RPS Hydro Testing Report Form' },
]
export const isMd = (s: string | null | undefined) => s === 'MD'
export const stateInfo = (s: string | null | undefined) => (isMd(s) ? FORMS[0] : FORMS[1])

/** Every bucket/sump kind the three forms name (MDE lists them all; VA/WV group them into bucket vs sump). */
export const ITEM_KINDS: { value: ItemKind; label: string; group: 'bucket' | 'sump'; numbers: string[] }[] = [
  { value: 'spill_bucket', label: 'Spill bucket', group: 'bucket', numbers: ['RUL', 'PUL', 'MUL', 'DSL', 'RUL 2', 'PUL 2', 'DSL 2', 'KERO', 'E85'] },
  { value: 'stage1_bucket', label: 'Stage I (vapor) bucket', group: 'bucket', numbers: ['RUL VAP', 'PUL VAP', 'MUL VAP', 'VAP'] },
  { value: 'udc', label: 'Dispenser sump (UDC)', group: 'sump', numbers: ['1/2', '3/4', '5/6', '7/8', '9/10', '11/12', '13/14', '15/16', '17/18', '19/20'] },
  { value: 'stp', label: 'STP sump', group: 'sump', numbers: ['RUL', 'PUL', 'MUL', 'DSL', 'RUL 2', 'PUL 2', 'DSL 2', 'KERO', 'E85'] },
  { value: 'tank_top', label: 'Tank top sump', group: 'sump', numbers: ['RUL', 'PUL', 'DSL'] },
  { value: 'transition', label: 'Transition sump', group: 'sump', numbers: ['TS-1', 'TS-2', 'TS-3'] },
  { value: 'vent_riser', label: 'Vent riser sump', group: 'sump', numbers: ['Vent'] },
  { value: 'other', label: 'Other', group: 'sump', numbers: [] },
]
export const kindInfo = (k: string | null | undefined) => ITEM_KINDS.find(x => x.value === k) ?? ITEM_KINDS[0]
export const isBucket = (k: string | null | undefined) => kindInfo(k).group === 'bucket'

export const METHODS = [{ value: 'hydrostatic', label: 'Hydrostatic' }, { value: 'vacuum', label: 'Vacuum' }, { value: 'pressure', label: 'Pressure' }, { value: 'other', label: 'Other' }] as const
export const METHOD_BY = [{ value: 'manufacturer', label: 'Manufacturer' }, { value: 'industry', label: 'Industry standard (PEI RP1200)' }, { value: 'other', label: 'Other' }] as const
export const REASONS = [{ value: 'routine', label: 'Required routine test' }, { value: 'suspected', label: 'Suspected release' }, { value: 'install', label: 'Installation / repair' }, { value: 'other', label: 'Other' }] as const
export const CERT_TYPES: Record<'MD' | 'VA' | 'WV', { value: string; label: string }[]> = {
  MD: [{ value: 'mde_tech', label: 'MDE Technician' }, { value: 'mde_inspector', label: 'MDE Inspector' }, { value: 'precision', label: 'Precision Tester' }],
  VA: [{ value: 'tester', label: 'Tester' }],
  WV: [{ value: 'wvdep', label: 'WVDEP Certified Worker' }],
}
export const INSTALL_TYPES = [{ value: 'direct', label: 'Direct bury' }, { value: 'direct_liner', label: 'Direct bury w/ liner' }, { value: 'sump', label: 'In containment sump' }] as const

export type TestRow = {
  id: string; company_id: string; job_id: string | null; site_id: string | null; state: TestState
  site_number: string | null; facility_name: string | null; facility_id: string | null; address: string | null; city: string | null; zip: string | null; county: string | null
  facility_contact: string | null; contact_phone: string | null
  owner_name: string | null; owner_address: string | null; owner_city: string | null; owner_state: string | null; owner_zip: string | null; owner_phone: string | null
  test_date: string; weather: string | null; temperature: string | null
  tester_name: string | null; tester_cert: string | null; tester_cert_type: string | null; tester_phone: string | null; tester_email: string | null
  method_by: string | null; method_other: string | null; test_equipment: string | null; equipment_precision: string | null; gauge_range: string | null
  reason: string | null; reason_other: string | null; sump_test_kind: 'full' | 'low_level'
  signature: string | null; signed_at: string | null; comments: string | null; next_due: string | null
  status: 'draft' | 'complete' | 'sent'; pdf_document_id: string | null; pdf_path: string | null; sent_to: string | null; sent_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}
export type ItemRow = {
  id: string; test_id: string; sort_order: number; kind: ItemKind; label: string | null; kind_other: string | null
  tank_size: string | null; product: string | null; manufacturer: string | null
  construction: 'sw' | 'dw' | null; install_type: 'direct' | 'direct_liner' | 'sump' | null; material: 'frp' | 'plastic' | null; installed_after_2008: boolean | null
  method: 'hydrostatic' | 'vacuum' | 'pressure' | 'other' | null
  debris_removed: boolean | null; visual: 'pass' | 'fail' | null; riser_cap: YNA | null; drain_valve: YNA | null
  depth: string | null; penetration_height: string | null; wait_minutes: string | null
  start_time: string | null; start_reading: string | null; end_time: string | null; end_reading: string | null; level_change: string | null; threshold: string | null
  ist_start_time: string | null; ist_start_reading: string | null; ist_end_time: string | null; ist_end_reading: string | null
  sensor_restored: YNA | null; sensor_low: boolean | null; sensor_alarmed: boolean | null; sensor_shutoff: YNA | null; alarm_level: string | null
  result: 'pass' | 'fail' | null; failure_reported_at: string | null; notes: string | null
}

/** Item fields the form posts as plain text (everything not a choice). */
export const ITEM_TEXT_FIELDS = ['label', 'kind_other', 'tank_size', 'product', 'manufacturer', 'depth', 'penetration_height', 'wait_minutes', 'start_time', 'start_reading', 'end_time', 'end_reading', 'level_change', 'threshold', 'ist_start_time', 'ist_start_reading', 'ist_end_time', 'ist_end_reading', 'alarm_level', 'failure_reported_at', 'notes'] as const
export const HEADER_TEXT_FIELDS = ['site_number', 'facility_name', 'facility_id', 'address', 'city', 'zip', 'county', 'facility_contact', 'contact_phone', 'owner_name', 'owner_address', 'owner_city', 'owner_state', 'owner_zip', 'owner_phone', 'test_date', 'weather', 'temperature', 'tester_name', 'tester_cert', 'tester_cert_type', 'tester_phone', 'tester_email', 'method_by', 'method_other', 'test_equipment', 'equipment_precision', 'gauge_range', 'reason', 'reason_other', 'comments', 'next_due'] as const

/** The state-specific pass/fail rule printed next to the readings (and used to suggest a result). */
export function thresholdFor(state: TestState, kind: ItemKind, method: string | null): string {
  return method === 'vacuum' || method === 'pressure' ? 'No change' : '1/8"'
}
/** What the tech is told on screen for the fill level before the clock starts. */
export function fillRule(state: TestState, kind: ItemKind): string {
  if (isBucket(kind)) return 'Fill the bucket, wait, then 1 hour. A drop of 1/8" or more fails.'
  if (state === 'MD') return 'Fill 4" above the highest penetration or seam. 1 hour. A drop of 1/8" or more fails. Report a failure to MDE within 2 hours.'
  return 'Fill at least 6" above the highest penetration, fitting or joint, stand 15 min, then 1 hour. A change of 1/8" or more fails.'
}

/** Change between start and end readings when both are plain numbers (inches, psi, " WC); otherwise leave it to the tech. */
export function computeChange(start: string | null | undefined, end: string | null | undefined): string | null {
  const num = (v: string | null | undefined) => { if (!v) return null; const m = v.replace(/,/g, '').match(/-?\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|-?\d+\/\d+/); if (!m) return null; const t = m[0].trim(); if (t.includes('/')) { const [w, f] = t.includes(' ') ? t.split(/\s+/) : ['0', t]; const [a, b] = f.split('/').map(Number); return Number(w) + (b ? a / b : 0) } return Number(t) }
  const a = num(start), b = num(end)
  if (a == null || b == null) return null
  const d = Math.round((b - a) * 1000) / 1000
  const unit = (start ?? '').match(/(psi|"\s*wc|wc|in|")/i)?.[0] ?? ''
  return `${d}${unit ? (unit === '"' ? '"' : ' ' + unit) : ''}`
}

const STATE_NAMES: [RegExp, TestState][] = [[/\bwest\s+virginia\b/i, 'WV'], [/\bmaryland\b/i, 'MD'], [/\bvirginia\b/i, 'VA'], [/\bpennsylvania\b/i, 'PA'], [/\bdelaware\b/i, 'DE'], [/\bnew\s+jersey\b/i, 'NJ'], [/\bnew\s+york\b/i, 'NY'], [/\bnorth\s+carolina\b/i, 'NC'], [/\b(district\s+of\s+columbia|washington,?\s+d\.?c\.?)\b/i, 'DC']]
const US = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '))
/** The site's two-letter state from its state column, its address text, or its ZIP. Null when nothing says. */
export function detectState(input: { state?: string | null; address?: string | null; zip?: string | null }): TestState | null {
  const st = (input.state ?? '').trim().toUpperCase()
  if (US.has(st)) return st
  if (st) { for (const [re, v] of STATE_NAMES) if (re.test(st)) return v }
  const addr = input.address ?? ''
  // A ZIP settles it first, so a street type in front of it ("5 Oak Ct, 21701") is never read as a state.
  const zip = (input.zip ?? addr.match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1] ?? '').slice(0, 3)
  const z = Number(zip)
  if (zip.length === 3 && !Number.isNaN(z)) {
    if (z === 200 || (z >= 202 && z <= 205)) return 'DC'
    if (z >= 206 && z <= 219) return 'MD'
    if (z === 201 || (z >= 220 && z <= 246)) return 'VA'
    if (z >= 247 && z <= 268) return 'WV'
    if (z >= 150 && z <= 196) return 'PA'
    if (z >= 197 && z <= 199) return 'DE'
    if (z >= 70 && z <= 89) return 'NJ'
    if (z >= 270 && z <= 289) return 'NC'
  }
  // "…, MD 21225" or "… MD, 21225", then "…, MD" at the end, then a bare trailing MD/VA/WV/DC. Any other bare two letters
  // at the end are left alone: "Ct" and "La" are street types, not Connecticut and Louisiana.
  const abbr = addr.match(/[,\s]([A-Za-z]{2})\.?[,\s]+\d{5}(?:-\d{4})?\s*$/) ?? addr.match(/,\s*([A-Za-z]{2})\.?\s*$/) ?? addr.match(/\s(MD|VA|WV|DC)\.?\s*$/i)
  if (abbr && US.has(abbr[1].toUpperCase())) return abbr[1].toUpperCase()
  for (const [re, v] of STATE_NAMES) if (re.test(addr)) return v
  return null
}

export function itemTitle(i: Pick<ItemRow, 'kind' | 'label' | 'kind_other'>): string {
  const k = kindInfo(i.kind)
  const n = (i.label ?? '').trim()
  if (i.kind === 'other') return n || i.kind_other || 'Other sump'
  if (i.kind === 'udc') return n ? `UDC ${n}` : 'UDC'
  if (i.kind === 'stp') return n ? `STP ${n}` : 'STP sump'
  if (i.kind === 'spill_bucket') return n ? `${n} spill bucket` : 'Spill bucket'
  if (i.kind === 'stage1_bucket') return n ? `${n} Stage I bucket` : 'Stage I bucket'
  return n ? `${k.label} ${n}` : k.label
}
export const testTitle = (t: Pick<TestRow, 'site_number' | 'facility_name'>) => [t.site_number, t.facility_name].filter(Boolean).join(' · ') || 'Containment test'
export const overallResult = (items: Pick<ItemRow, 'result'>[]): 'pass' | 'fail' | 'incomplete' => items.some(i => i.result === 'fail') ? 'fail' : items.length && items.every(i => i.result === 'pass') ? 'pass' : 'incomplete'

/**
 * RP writes every time in military (24-hour) time (Trae, 12/10/26). Reads what a tech or RP Assist typed and gives it
 * back as HH:MM: "13:00", "1300", "930" -> "09:30", "1:05 PM" -> "13:05", "12 am" -> "00:00", "13" -> "13:00".
 * A plain "1:00" with no AM / PM is read as military (01:00). Empty gives null; anything it cannot read gives undefined.
 */
export function parseMilitary(v: string | null | undefined): string | null | undefined {
  const s = (v ?? '').trim().toLowerCase().replace(/\s*(hrs?|hours)\.?$/, '').replace(/\s+/g, ' ')
  if (!s) return null
  const m = s.match(/^(\d{1,2})(?:[:.h](\d{2}))?\s*(a|p)?\.?\s*(?:m\.?)?$/) ?? s.match(/^(\d{1,2})(\d{2})\s*(a|p)?\.?\s*(?:m\.?)?$/)
  if (!m) return undefined
  let h = Number(m[1]); const min = Number(m[2] ?? 0), ap = m[3]
  if (min > 59) return undefined
  if (ap) { if (h < 1 || h > 12) return undefined; h = (h % 12) + (ap === 'p' ? 12 : 0) }
  else if (h > 23) return undefined
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}
export const isMilitary = (v: string | null | undefined) => !!v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim())
/** A time as it prints on a report: military when it can be read, else exactly as typed. */
export const printTime = (v: string | null | undefined) => parseMilitary(v) ?? v ?? ''
/** Any "2:15 PM" inside a longer note ("11/10/26 2:15 PM") written as military ("11/10/26 14:15"). */
export const militaryInText = (v: string | null) => v ? v.replace(/\b(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b\.?/gi, (all, h, m, ap) => parseMilitary(`${h}:${m} ${ap}m`) ?? all) : v
/** Item fields that hold a time of day. */
export const TIME_FIELDS = ['start_time', 'end_time', 'ist_start_time', 'ist_end_time'] as const

const blank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && !v.trim())

/**
 * Every box a bucket or sump fills on its state's form that is still blank (Trae, 12/10/26: "I want the questions on the
 * hydro test form to be required so nothing gets missed" — a UDC went out with its sensor question blank). A text box that
 * truly does not apply can say N/A. Times must be military.
 */
export function missingForItem(state: TestState, i: Pick<ItemRow, 'kind' | 'label' | 'kind_other' | 'product' | 'construction' | 'material' | 'debris_removed' | 'visual' | 'depth' | 'penetration_height' | 'wait_minutes' | 'start_reading' | 'start_time' | 'end_reading' | 'end_time' | 'level_change' | 'result' | 'sensor_restored' | 'failure_reported_at'>): string[] {
  const sump = !isBucket(i.kind)
  const md = state === 'MD'
  const need: [unknown, string][] = [
    [i.kind === 'other' ? i.kind_other || i.label : i.label, i.kind === 'udc' ? 'dispenser #' : i.kind === 'other' ? 'what the sump is' : sump ? 'sump ID / product' : 'tank / product'],
    ...(md
      ? [...(i.kind === 'udc' ? [] : [[i.product, 'product'] as [unknown, string]]), [i.construction, 'single or double wall'] as [unknown, string]]
      : [[i.material, 'material (fiberglass or poly)'], [i.debris_removed, 'liquid and debris removed?'], [i.visual, 'visual inspection'], [i.depth, 'depth'],
         ...(sump ? [[i.penetration_height, 'height to the top penetration'] as [unknown, string]] : []), [i.wait_minutes, 'wait time before the test']] as [unknown, string][]),
    [i.start_reading, 'starting level'], [i.start_time, 'start time'], [i.end_reading, 'ending level'], [i.end_time, 'end time'],
    [i.level_change, 'level change'], [i.result, 'pass or fail'],
    ...(!md && sump ? [[i.sensor_restored, 'sensors put back and working (yes / no / N/A)'] as [unknown, string]] : []),
    ...(md && i.result === 'fail' ? [[i.failure_reported_at, 'when the failure was reported to MDE'] as [unknown, string]] : []),
  ]
  const out = need.filter(([v]) => blank(v)).map(([, l]) => l)
  if (!blank(i.start_time) && !isMilitary(i.start_time)) out.push('start time in military time (like 13:00)')
  if (!blank(i.end_time) && !isMilitary(i.end_time)) out.push('end time in military time (like 14:00)')
  return out
}

/** What RPS tests with on its own hydro form (Trae, 12/10/26): a new non-Maryland test starts with these when the tester has none on file. */
export const RPS_TEST_EQUIPMENT = 'HYDRO/Tape Measure'
export const RPS_EQUIPMENT_PRECISION = '1/16"'

/**
 * The report's own boxes (facility, owner, tester) that are still blank on the state's form. Facility contact may stay blank
 * (Trae, 12/10/26: "until I get a solid list"); the phone beside it is the contact's, so it is asked for only once a contact
 * is filled in.
 */
export function missingForHeader(t: TestRow): string[] {
  const out: string[] = []
  if (!t.site_number && !t.facility_name) out.push('Site # or facility name')
  if (!t.address) out.push('Site address')
  if (!t.test_date) out.push('Test date')
  const head: [unknown, string][] = t.state === 'MD'
    ? [[t.facility_id, 'MDE facility ID #'], [t.owner_name, 'UST owner name'], [t.owner_address, 'UST owner address'], [t.owner_city, 'UST owner city'],
       [t.owner_state, 'UST owner state'], [t.owner_zip, 'UST owner zip'], [t.owner_phone, 'UST owner phone'], [t.weather, 'Weather'], [t.temperature, 'Temperature'],
       [t.tester_name, 'Tester name'], [t.tester_cert, 'MDE certification # (MDIC-…)']]
    : [[t.facility_id, 'State facility ID #'], ...(blank(t.facility_contact) ? [] : [[t.contact_phone, 'Facility contact phone'] as [unknown, string]]),
       [t.tester_name, 'Tester name'], [t.method_by, 'Test method developed by'], ...(t.method_by === 'other' ? [[t.method_other, 'Other test method (say what)'] as [unknown, string]] : []),
       [t.test_equipment, 'Test equipment used'], [t.equipment_precision, 'Equipment precision'],
       [t.reason, 'Reason for the test'], ...(t.reason === 'other' ? [[t.reason_other, 'Other reason for the test (say what)'] as [unknown, string]] : [])]
  for (const [v, label] of head) if (blank(v)) out.push(label)
  return out
}

/** Everything that still blocks "Finish": every box the state's form prints, the signature, and at least one bucket or sump. */
export function missingForFinish(t: TestRow, items: ItemRow[]): string[] {
  const out = missingForHeader(t)
  if (!t.signature) out.push('Tester signature')
  if (!items.length) out.push('At least one bucket or sump')
  items.forEach(i => { const gaps = missingForItem(t.state, i); if (gaps.length) out.push(`${itemTitle(i)}: ${gaps.join(', ')}`) })
  return out
}

/** Blank 3-year due date from the test date (VA spill form asks for it; MD buckets are annual). */
export function nextDueFrom(testDate: string, state: TestState, hasBuckets: boolean): string {
  const d = new Date(testDate + 'T12:00:00')
  d.setFullYear(d.getFullYear() + (state === 'MD' && hasBuckets ? 1 : 3))
  return d.toISOString().slice(0, 10)
}
export const RPS_COMPANY = { name: 'Rappahannock Petroleum LLC', phone: '540-869-5033', address: '225 Ritter Rd', city: 'Winchester', state: 'VA', zip: '22602', email: 'econstruction.rp@gmail.com' }
export const DEFAULT_SEND_TO = 'econstruction.rp@gmail.com'
