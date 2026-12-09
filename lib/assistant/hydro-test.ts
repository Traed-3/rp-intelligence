// ============================================================
// RP Assist — filling out a hydro test report (the Hydrostatic Test Report, /construction/surveys/tests).
// PURE module (no server-only imports) so it can be tested on its own. The database side is tools/hydro.ts.
//
// RP Assist only ever makes or changes a DRAFT. It never signs, finishes or emails: the person opens the draft, signs
// and presses Finish on the test page, which runs the real finish check and makes the PDF.
// What is "still needed" comes straight from missingForFinish (lib/containment-test.ts), the same check Finish runs,
// so the questions always match what Finish would refuse.
// ============================================================

import {
  type TestRow, type ItemRow, type ItemKind, type TestState,
  ITEM_KINDS, METHOD_BY, REASONS, CERT_TYPES, HEADER_TEXT_FIELDS, ITEM_TEXT_FIELDS,
  isBucket, missingForFinish, itemTitle, computeChange, thresholdFor, stateInfo, kindInfo,
} from '@/lib/containment-test'

/** Header boxes RP Assist may fill. next_due is set by Finish; signature, status and the PDF are never touched here. */
export const HYDRO_HEADER_FIELDS = HEADER_TEXT_FIELDS.filter(f => f !== 'next_due')
export type HeaderField = (typeof HYDRO_HEADER_FIELDS)[number]
export type HeaderPatch = Partial<Record<HeaderField, string | null>>

type ItemText = (typeof ITEM_TEXT_FIELDS)[number]
/** One bucket or sump as RP Assist was told about it. Only the keys that were given are set. */
export type ItemInput = Partial<Pick<ItemRow, ItemText | 'material' | 'construction' | 'method' | 'visual' | 'result' | 'sensor_restored' | 'debris_removed'>> & {
  kind: ItemKind
  item_id?: string
  remove?: boolean
}
/** An item as it will be saved: an existing row (with its id) or a new one (no id yet). */
export type DraftItem = Omit<ItemRow, 'id' | 'test_id'> & { id: string | null; test_id: string | null }

const KIND_VALUES = ITEM_KINDS.map(k => k.value) as string[]
const LONG_TEXT = new Set(['notes', 'comments', 'address', 'owner_address'])
const text = (v: unknown, max = 120): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).replace(/\s+/g, ' ').trim().slice(0, max)
  return s || null
}
const pick = <T extends string>(v: unknown, opts: readonly T[]): T | null | undefined => {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const s = String(v).trim().toLowerCase()
  return (opts as readonly string[]).includes(s) ? (s as T) : undefined
}
const yesNo = (v: unknown): boolean | null | undefined => {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  if (v === true || /^(y|yes|true)$/i.test(String(v).trim())) return true
  if (v === false || /^(n|no|false)$/i.test(String(v).trim())) return false
  return undefined
}
const isoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v + 'T12:00:00Z').getTime())

/** The header boxes the model sent, checked. Unknown keys are dropped; a bad choice or date is an error, not a guess. */
export function cleanHeader(raw: unknown, today: string): { patch: HeaderPatch; errors: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const patch: HeaderPatch = {}
  const errors: string[] = []
  for (const f of HYDRO_HEADER_FIELDS) {
    if (!(f in r)) continue
    const v = text(r[f], LONG_TEXT.has(f) ? 600 : 120)
    if (f === 'test_date') {
      if (!v || !isoDate(v)) { errors.push('test_date must be a date written YYYY-MM-DD'); continue }
      if (v > today) { errors.push(`test_date ${v} is in the future`); continue }
    }
    if (f === 'method_by' && v && !METHOD_BY.some(m => m.value === v)) { errors.push(`method_by must be one of ${METHOD_BY.map(m => m.value).join(', ')}`); continue }
    if (f === 'reason' && v && !REASONS.some(m => m.value === v)) { errors.push(`reason must be one of ${REASONS.map(m => m.value).join(', ')}`); continue }
    if (f === 'tester_cert_type' && v && !CERT_TYPES.MD.some(m => m.value === v)) { errors.push(`tester_cert_type must be one of ${CERT_TYPES.MD.map(m => m.value).join(', ')}`); continue }
    patch[f] = v
  }
  return { patch, errors }
}

const MATERIAL: Record<string, 'frp' | 'plastic'> = { frp: 'frp', fiberglass: 'frp', plastic: 'plastic', poly: 'plastic', polyethylene: 'plastic' }

/** The buckets and sumps the model sent, checked. A choice the form does not have is an error, never a guess. */
export function cleanItems(raw: unknown): { items: ItemInput[]; errors: string[] } {
  const list = Array.isArray(raw) ? raw.slice(0, 30) : []
  const items: ItemInput[] = []
  const errors: string[] = []
  list.forEach((r0, n) => {
    const r = (r0 && typeof r0 === 'object' ? r0 : {}) as Record<string, unknown>
    const where = `item ${n + 1}${r.label ? ` (${text(r.label, 30)})` : ''}`
    const kind = String(r.kind ?? '').trim()
    if (!KIND_VALUES.includes(kind)) { errors.push(`${where}: kind must be one of ${KIND_VALUES.join(', ')}`); return }
    const it: ItemInput = { kind: kind as ItemKind }
    if (typeof r.item_id === 'string' && /^[0-9a-f-]{36}$/i.test(r.item_id)) it.item_id = r.item_id
    if (r.remove === true) it.remove = true
    for (const f of ITEM_TEXT_FIELDS) if (f in r) it[f] = text(r[f], f === 'notes' ? 500 : 60)
    if ('material' in r) {
      const m = r.material === null || r.material === '' ? null : MATERIAL[String(r.material).trim().toLowerCase()]
      if (m === undefined) errors.push(`${where}: material must be fiberglass or poly`); else it.material = m
    }
    const choices: [keyof ItemInput, readonly string[]][] = [
      ['construction', ['sw', 'dw']], ['method', ['hydrostatic', 'vacuum', 'pressure', 'other']], ['visual', ['pass', 'fail']],
      ['result', ['pass', 'fail']], ['sensor_restored', ['yes', 'no', 'na']],
    ]
    for (const [f, opts] of choices) {
      if (!(f in r)) continue
      const v = pick(r[f], opts)
      if (v === undefined) errors.push(`${where}: ${String(f)} must be one of ${opts.join(', ')}`)
      else (it as unknown as Record<string, unknown>)[f] = v
    }
    if ('debris_removed' in r) {
      const v = yesNo(r.debris_removed)
      if (v === undefined) errors.push(`${where}: debris_removed must be yes or no`); else it.debris_removed = v
    }
    items.push(it)
  })
  return { items, errors }
}

/** "Disp 1/2", "UDC 1/2" and "1/2" are the same UDC; "rul" and "RUL" the same bucket. */
export function sameLabel(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/^(dispenser|disp|udc|stp|sump)\s*#?/i, '').replace(/[\s#.-]+/g, '')
  return n(a) === n(b)
}

/** A blank item of a kind, with the same structural defaults the test page's "+ Add" gives it. */
export function blankItem(kind: ItemKind, state: TestState, sort: number): DraftItem {
  const bucket = isBucket(kind)
  return {
    id: null, test_id: null, sort_order: sort, kind, label: null, kind_other: null, tank_size: null, product: null, manufacturer: null,
    construction: null, install_type: bucket ? 'direct' : null, material: null, installed_after_2008: null, method: 'hydrostatic',
    debris_removed: null, visual: null, riser_cap: null, drain_valve: null, depth: null, penetration_height: null, wait_minutes: null,
    start_time: null, start_reading: null, end_time: null, end_reading: null, level_change: null, threshold: thresholdFor(state, kind, 'hydrostatic'),
    ist_start_time: null, ist_start_reading: null, ist_end_time: null, ist_end_reading: null,
    sensor_restored: null, sensor_low: null, sensor_alarmed: null, sensor_shutoff: null, alarm_level: null,
    result: null, failure_reported_at: null, notes: null,
  }
}

/** Lay what was said over an item. The level change is worked out from the readings when it was left blank, like the page. */
function applyItem(base: DraftItem, it: ItemInput, state: TestState): DraftItem {
  const next = { ...base }
  for (const [k, v] of Object.entries(it)) if (!['item_id', 'remove'].includes(k) && v !== undefined) (next as Record<string, unknown>)[k] = v
  if (it.method && it.method !== base.method) next.threshold = thresholdFor(state, next.kind, it.method)
  // Worked out from the readings unless the person gave it; new readings replace an old worked-out change.
  if (it.level_change === undefined && (it.start_reading !== undefined || it.end_reading !== undefined || !next.level_change))
    next.level_change = computeChange(next.start_reading, next.end_reading)
  return next
}

/**
 * Put what was said onto the draft's items. An item with item_id updates that row; one without is matched to an
 * existing row by kind + number/product, or added. remove:true takes a row off the draft. Rows not mentioned stay.
 */
export function mergeItems(existing: ItemRow[], inputs: ItemInput[], state: TestState): { items: DraftItem[]; removed: DraftItem[]; errors: string[] } {
  const items: DraftItem[] = existing.map(i => ({ ...i }))
  const removed: DraftItem[] = []
  const errors: string[] = []
  let sort = Math.max(0, ...existing.map(i => i.sort_order ?? 0))
  for (const it of inputs) {
    const at = it.item_id
      ? items.findIndex(i => i.id === it.item_id)
      : items.findIndex(i => i.kind === it.kind && sameLabel(i.label, it.label ?? null))
    if (it.item_id && at < 0) { errors.push(`No item ${it.item_id} on this draft`); continue }
    if (it.remove) {
      if (at < 0) errors.push(`${itemTitle({ kind: it.kind, label: it.label ?? null, kind_other: it.kind_other ?? null })} is not on this draft, so there is nothing to take off`)
      else removed.push(...items.splice(at, 1))
      continue
    }
    // Matched by number: keep the number as it was written on the draft ("1/2", not "Disp 1/2"). By item_id it may be renamed.
    if (at >= 0) items[at] = applyItem(items[at], it.item_id ? it : { ...it, label: undefined }, state)
    else items.push(applyItem(blankItem(it.kind, state, ++sort), it, state))
  }
  return { items, removed, errors }
}

/** missingForFinish takes full rows; a draft item that is not saved yet stands in with an empty id. */
const asRows = (items: DraftItem[]): ItemRow[] => items.map(i => ({ ...i, id: i.id ?? '', test_id: i.test_id ?? '' }))

export const SIGN_ON_PAGE = 'Tester signature'

/**
 * What to ask for.
 *   needed      = exactly what Finish would refuse (missingForFinish), less the signature: the person signs on the page.
 *   form_asks   = boxes the state's form prints that are still blank. Finish does not need them, so a blank is allowed
 *                 when the person does not have it, but ask.
 *   on_the_page = what only the person can do, on the test page.
 */
export function hydroQuestions(t: TestRow, items: DraftItem[], opts: { dateGiven?: boolean } = {}): { needed: string[]; form_asks: string[]; on_the_page: string[] } {
  const needed = missingForFinish(t, asRows(items)).filter(m => m !== SIGN_ON_PAGE)
  const md = t.state === 'MD'
  const asks: string[] = []
  if (!opts.dateGiven) asks.push(`Test date (set to ${t.test_date}; check it: one report is one test date)`)
  const blank = (v: unknown) => v === null || v === undefined || v === ''
  const head: [unknown, string][] = md
    ? [[t.facility_id, 'MDE facility ID #'], [t.owner_name, 'UST owner name'], [t.owner_address, 'UST owner address, city, state, zip'], [t.owner_phone, 'UST owner phone'], [t.weather, 'Weather'], [t.temperature, 'Temperature']]
    : [[t.facility_id, 'State facility ID #'], [t.facility_contact, 'Facility contact'], [t.contact_phone, 'Facility contact phone'], [t.test_equipment, 'Test equipment used'], [t.equipment_precision, 'Equipment precision']]
  for (const [v, label] of head) if (blank(v)) asks.push(label)
  if (!md && t.reason === 'other' && blank(t.reason_other)) asks.push('Other reason for the test (say what)')
  if (!md && t.method_by === 'other' && blank(t.method_other)) asks.push('Other test method (say what)')

  for (const i of items) {
    const sump = !isBucket(i.kind)
    const fields: [unknown, string][] = md
      ? [
          ...(i.kind === 'udc' ? [] : [[i.product, 'product'] as [unknown, string]]),
          [i.construction, 'single or double wall'],
          [i.start_reading, 'starting level'], [i.start_time, 'start time'], [i.end_reading, 'ending level'], [i.end_time, 'end time'],
          ...(i.result === 'fail' ? [[i.failure_reported_at, 'when the failure was reported to MDE'] as [unknown, string]] : []),
        ]
      : [
          ...(sump ? [[i.material, 'material (fiberglass or poly)'] as [unknown, string], [i.debris_removed, 'liquid and debris removed?'] as [unknown, string]] : []),
          [i.visual, 'visual inspection pass/fail'],
          ...(sump ? [[i.depth, 'sump depth (in)'] as [unknown, string], [i.penetration_height, 'height to the highest penetration (in)'] as [unknown, string], [i.wait_minutes, 'wait time before the test (min)'] as [unknown, string]] : []),
          [i.start_reading, 'starting water level'], [i.start_time, 'start time'], [i.end_reading, 'ending water level'], [i.end_time, 'end time'],
          ...(sump ? [[i.sensor_restored, 'sensor put back and working (yes/no/n/a)'] as [unknown, string]] : []),
        ]
    if (blank(i.level_change) && !blank(i.start_reading) && !blank(i.end_reading)) fields.push([null, 'water level change'])
    const gaps = fields.filter(([v]) => blank(v)).map(([, l]) => l)
    if (gaps.length) asks.push(`${itemTitle(i)}: ${gaps.join(', ')}`)
  }
  return {
    needed,
    form_asks: asks,
    on_the_page: ['Tester signature: signed on the test page, never by RP Assist', `Finish: on the test page; it makes the PDF on the ${stateInfo(t.state).agency} form and files it on the job`],
  }
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : v === true ? 'yes' : v === false ? 'no' : v)

/** The draft's header as the preview shows it: only boxes with something in them. */
export function headerView(t: TestRow): Record<string, unknown> {
  const out: Record<string, unknown> = { form: `${stateInfo(t.state).label}: ${stateInfo(t.state).form}`, state: t.state === 'XX' ? 'not known (RPS hydro form)' : t.state }
  for (const f of HYDRO_HEADER_FIELDS) { const v = show(t[f]); if (v !== undefined) out[f] = v }
  return out
}

/** One item as the preview shows it. Readings are shown exactly as entered. */
export function itemView(i: DraftItem): Record<string, unknown> {
  const out: Record<string, unknown> = { item: itemTitle(i), kind: kindInfo(i.kind).label }
  if (i.id) out.item_id = i.id
  const keys = ['label', 'product', 'tank_size', 'manufacturer', 'material', 'construction', 'method', 'debris_removed', 'visual', 'depth', 'penetration_height', 'wait_minutes',
    'start_reading', 'start_time', 'end_reading', 'end_time', 'level_change', 'threshold', 'result', 'sensor_restored', 'failure_reported_at', 'notes'] as const
  for (const k of keys) { const v = show(i[k]); if (v !== undefined) out[k] = k === 'material' ? (v === 'frp' ? 'fiberglass' : 'poly') : v }
  return out
}

/** The columns a new item row is written with (no id; test, company and sort order are added by the caller). */
export function itemColumns(i: DraftItem): Record<string, unknown> {
  const { id: _id, test_id: _t, ...rest } = i
  return rest
}

/** What changed on an existing item, so only those columns are written. */
export function itemChanges(before: ItemRow, after: DraftItem): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(itemColumns(after))) if ((before as Record<string, unknown>)[k] !== v && k !== 'sort_order') out[k] = v
  return out
}

// ── What the app already knows is at the site (to ask which ones were tested) ──

/** A bucket or sump seen at the site before. Only its make-up, never an old reading or result. */
export type KnownItem = { kind: ItemKind; label: string | null; material?: 'frp' | 'plastic'; product?: string; tank_size?: string; manufacturer?: string; construction?: 'sw' | 'dw'; depth?: string; penetration_height?: string; from: string }

const surveyMaterial = (v: unknown): 'frp' | 'plastic' | undefined => MATERIAL[String(v ?? '').trim().toLowerCase()]
const keep = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '')) as T

/** The items on an earlier test at this site, without its readings or results. */
export function knownFromTest(items: Pick<ItemRow, 'kind' | 'label' | 'kind_other' | 'material' | 'product' | 'tank_size' | 'manufacturer' | 'construction' | 'depth' | 'penetration_height'>[], from: string): KnownItem[] {
  return items.map(i => keep({
    kind: i.kind, label: i.kind === 'other' ? (i.label || i.kind_other) : i.label, material: i.material ?? undefined, product: i.product ?? undefined,
    tank_size: i.tank_size ?? undefined, manufacturer: i.manufacturer ?? undefined, construction: i.construction ?? undefined,
    depth: i.depth ?? undefined, penetration_height: i.penetration_height ?? undefined, from,
  }) as KnownItem)
}

type SurveyLists = { lists?: Record<string, { v?: Record<string, string> }[]> } | null | undefined
const OTHER_SUMP: Record<string, ItemKind> = { 'transition sump': 'transition', 'vent sump': 'vent_riser' }

/** The UDCs, STP sumps, other sumps and buckets on a Site Survey (site_surveys.data). */
export function knownFromSiteSurvey(data: SurveyLists, from: string): KnownItem[] {
  const list = (k: string) => (data?.lists?.[k] ?? []).map(x => x?.v ?? {}).filter(v => Object.values(v).some(Boolean))
  const out: KnownItem[] = []
  for (const v of list('udcs')) if (v.present !== 'No') out.push(keep({ kind: 'udc' as ItemKind, label: v.number || null, material: surveyMaterial(v.material), manufacturer: v.manufacturer, from }))
  for (const v of list('stp_sumps')) if (v.present !== 'No') out.push(keep({ kind: 'stp' as ItemKind, label: v.label || v.tank || null, material: surveyMaterial(v.material), manufacturer: v.manufacturer, from }))
  for (const v of list('other_sumps')) {
    const kind = OTHER_SUMP[(v.type ?? '').toLowerCase()] ?? 'other'
    out.push(keep({ kind, label: kind === 'other' ? [v.type, v.label].filter(Boolean).join(' ') || null : v.label || null, material: surveyMaterial(v.material), from }))
  }
  for (const v of list('buckets')) {
    const kind: ItemKind = /vapor|stage/i.test(v.purpose ?? '') ? 'stage1_bucket' : 'spill_bucket'
    out.push(keep({ kind, label: v.tank || null, manufacturer: v.manufacturer, construction: /double/i.test(v.wall ?? '') ? 'dw' as const : /single/i.test(v.wall ?? '') ? 'sw' as const : undefined, from }))
  }
  return out
}

/** The sumps on an ICON Fittings Survey (con_survey_sumps). */
export function knownFromIconSurvey(sumps: { sump_type: string | null; sump_number: string | null; sump_label: string | null; material: string | null }[], from: string): KnownItem[] {
  return sumps.map(s => {
    const kind: ItemKind = s.sump_type === 'udc' ? 'udc' : s.sump_type === 'stp' ? 'stp' : 'other'
    return keep({ kind, label: s.sump_number || s.sump_label || null, material: surveyMaterial(s.material), from }) as KnownItem
  })
}

/** One list, no repeats (same kind + number), first source wins. */
export function mergeKnown(...lists: KnownItem[][]): KnownItem[] {
  const out: KnownItem[] = []
  for (const k of lists.flat()) if (!out.some(o => o.kind === k.kind && sameLabel(o.label, k.label))) out.push(k)
  return out.slice(0, 30)
}
