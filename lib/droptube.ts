/**
 * Droptube Installation Procedure (Rappahannock Petroleum LLC, June 2023), filled on the phone: the five steps with
 * their drawings, the "Droptube Measurements Results" box, and the photos that go to management. One row per tank.
 * The optional last section is OPW's 71SO complete shut-off level worksheet (its Appendix C), which the paper packet
 * carries as its final page.
 *
 * PURE module: steps, photo list, the arithmetic, finish rules and the shapes the form, PDF and actions share.
 * The paper original is docs/reference/RPS_Droptube_Installation_Procedure.pdf.
 */
export type DroptubeBrand = 'opw' | 'defender' | 'other'
export const BRANDS: { value: DroptubeBrand; label: string }[] = [{ value: 'opw', label: 'OPW' }, { value: 'defender', label: 'Defender' }, { value: 'other', label: 'Other' }]
export const brandLabel = (b: DroptubeBrand | null | undefined) => BRANDS.find(x => x.value === b)?.label ?? ''

/** The droptubes RP buys (from the parts catalog). Anything else is picked as "Other" and typed in. */
export const MODELS: { brand: DroptubeBrand; value: string; label: string }[] = [
  { brand: 'opw', value: '71SO-400C', label: '71SO-400C (8 ft)' },
  { brand: 'opw', value: '71SO-410C', label: '71SO-410C (10 ft)' },
  { brand: 'opw', value: '71SO-4SC', label: '71SO-4SC (segmented)' },
  { brand: 'opw', value: '71SOM-412C', label: '71SOM-412C (E85)' },
  { brand: 'opw', value: '71SOM-4SC', label: '71SOM-4SC (E85, segmented)' },
  { brand: 'opw', value: '61SOP-4002', label: '61SOP-4002 (coaxial)' },
  { brand: 'opw', value: '61SOP-4012', label: '61SOP-4012 (coaxial)' },
  { brand: 'defender', value: '708590903', label: 'Defender 708590903' },
  { brand: 'defender', value: '708590930', label: 'Defender 708590930' },
  { brand: 'defender', value: '708592902', label: 'Defender 708592902' },
  { brand: 'defender', value: '708692901', label: 'Defender 708692901 (Wawa kit)' },
  { brand: 'defender', value: '708694901', label: 'Defender 708694901' },
]
export const MODEL_OTHER = '__other'

/** Tank / product is stored as one label ("Tank 1 RUL"), picked from two lists. */
export const TANKS = ['Tank 1', 'Tank 2', 'Tank 3', 'Tank 4', 'Tank 5', 'Tank 6', 'Tank 7', 'Tank 8']
export const GRADES: { value: string; label: string }[] = [
  { value: 'RUL', label: 'RUL (regular)' }, { value: 'MUL', label: 'MUL (midgrade)' }, { value: 'PUL', label: 'PUL (premium)' },
  { value: 'DSL', label: 'DSL (diesel)' }, { value: 'ORD', label: 'ORD (off-road diesel)' }, { value: 'KERO', label: 'KERO (kerosene)' },
  { value: 'E85', label: 'E85' }, { value: 'REC', label: 'REC (ethanol-free)' }, { value: 'DEF', label: 'DEF' },
]
/** Splits a saved label back into the two lists. `other` = it was typed by hand and fits neither. */
export function splitTankLabel(label: string | null | undefined): { tank: string; grade: string; other: boolean } {
  const s = (label ?? '').trim().replace(/\s+/g, ' ')
  if (!s) return { tank: '', grade: '', other: false }
  const tank = TANKS.find(t => s.toLowerCase() === t.toLowerCase() || s.toLowerCase().startsWith(t.toLowerCase() + ' ')) ?? ''
  const rest = s.slice(tank.length).trim()
  const grade = GRADES.find(g => g.value.toLowerCase() === rest.toLowerCase())?.value ?? ''
  return rest && !grade ? { tank: '', grade: '', other: true } : { tank, grade, other: false }
}

export const INTRO = 'This procedure is for installing and checking every model of droptube. Following it step by step puts the overfill prevention valve at 95% or lower.'
export const IMPORTANT = 'Read these instructions completely and carefully before installing.'
export const TOOLS = ['Tank stick', 'Marker', 'Tank chart']
/** The overfill valve is set from 93% of the tank; it may never shut off above this. */
export const ULLAGE_FACTOR = 0.93
export const MAX_SHUTOFF_PCT = 95
export const BOTTOM_GAP = '3-1/2"'

export type Step = { n: number; title: string; body: string; note?: string; diagram?: 'tank' | 'layout' }
export const STEPS: Step[] = [
  { n: 1, title: 'Measure', diagram: 'tank',
    body: 'Using your tank stick, measure from the bottom of the tank to the top of the sealing surface. Verify where the sealing surface is for the equipment installed and the store’s preference (example: an OPW 71SO with a jack screw kit sits inside the spill bucket beneath the 4" x 6" nipple; a Defender Series without a jack screw kit sits above the 4" x 6" nipple and seals between the nipple and the fill adapter). Use a tank stick, not a tape measure: tape measures can fold and give false measurements.' },
  { n: 2, title: 'Tank chart',
    body: 'Using your tank chart, multiply the total gallons in the tank by .93 (that is the gallons at 93% ullage). Find the number of gallons on the tank chart closest to that and record the inches that go with it.' },
  { n: 3, title: 'Mark droptube', diagram: 'layout',
    body: `Lay down the tank stick you used for the “A” measurement. Assemble the top half and bottom half of the droptube and lay it next to the tank stick with the top of the overfill valve at your “B” measurement. Mark your “A” measurement on the droptube for the sealing surface, then mark the bottom of the droptube ${BOTTOM_GAP} short of the bottom of the tank stick. Cut the bottom of the droptube straight, then cut a 2" 45-degree angle.`,
    note: 'This step varies by brand. Defender droptubes cannot be pre-assembled: the top half has to be cut first and then crimped onto the overfill valve. For a Defender, place the top half of the overfill valve at the “B” measurement, place the top half of the droptube on the other side of the tank stick with its sealing surface at your “A” measurement, and mark where to cut and crimp.' },
  { n: 4, title: 'Droptube assembly',
    body: 'Once the droptube is cut to length, follow the manufacturer’s assembly instructions.',
    note: 'This step varies by brand. Defender droptubes need a crimp tool to join the top half to the bottom half. OPW droptubes need the inlet tube installed on the top of the droptube.' },
  { n: 5, title: 'Verification', diagram: 'layout',
    body: `After assembly, lay the droptube next to the tank stick once more. The top of the overfill valve should match your “B” measurement, the sealing surface should match your “A” measurement, and the bottom of the droptube should be ${BOTTOM_GAP} short of the bottom of the tank stick. If all three match, the droptube is assembled within regulations.` },
]

/** Step 5's three checks. Every one has to be ticked to finish. */
export const CHECKS: { key: string; label: string }[] = [
  { key: 'valve_b', label: 'Top of the overfill valve matches the “B” measurement' },
  { key: 'seal_a', label: 'Sealing surface matches the “A” measurement' },
  { key: 'bottom_gap', label: `Bottom of the droptube is ${BOTTOM_GAP} short of the bottom of the tank stick` },
]

/** The photos the procedure requires. The paper's sixth ("completed Results sheet") is this form itself. */
export const PHOTO_SLOTS: { key: string; short: string; label: string }[] = [
  { key: 'stick_a', short: 'Tank stick at “A”', label: 'Tank stick inside the tank showing the “A” measurement' },
  { key: 'marked', short: 'Marked before cutting', label: 'Assembled droptube next to the tank stick with every measurement marked on it, before cutting' },
  { key: 'assembled', short: 'Assembled, cut to length', label: 'Assembled droptube next to the tank stick after assembly, showing it is cut to the recorded measurements' },
  { key: 'installed', short: 'Installed in the tank', label: 'Droptube after assembly and installation into the tank' },
  { key: 'veeder', short: 'Veeder-Root tank specs', label: 'Veeder-Root clearly showing the tank specs' },
]
export const MAX_PER_SLOT = 4
export const DROPTUBE_BUCKET = 'construction-docs'
export type DroptubePhoto = { slot: string; path: string }

/** OPW 71SO complete shut-off worksheet: the lengths (inches) and capacities (gallons) the tech fills in. */
export const OPW_FIELDS: { key: string; letter: string; label: string; unit: 'in' | 'gal' }[] = [
  { key: 'd', letter: 'D', label: 'Upper tube length: inlet tube flange to the cast lug in the 71SO body (at least 16")', unit: 'in' },
  { key: 'w', letter: 'W', label: 'Inlet tube flange to the bottom of the lower tube (valve length, bottom of cut)', unit: 'in' },
  { key: 'u', letter: 'U', label: 'Inlet tube flange to the top of the lower tube (valve length, top of cut)', unit: 'in' },
  { key: 'b', letter: 'B', label: 'Inlet tube flange to the bottom of the tank (add a tank bottom protector’s thickness; OPW 6111 and 61TP add 0.6")', unit: 'in' },
  { key: 'y', letter: 'Y', label: 'Tank chart dipstick number at 100% volume', unit: 'in' },
  { key: 'x_gal', letter: 'X', label: 'Tank capacity at the X dimension, from the tank chart', unit: 'gal' },
  { key: 'y_gal', letter: 'Y', label: 'Tank capacity at 100% volume', unit: 'gal' },
]
export const OPW_NOTE = 'Supplemental worksheet for an OPW 71SO installed for complete shut-off; it does not replace OPW’s installation instructions. All lengths in inches. The valve must be installed to what the authority having jurisdiction requires; if it is set above the allowable shut-off percentage it must be removed and replaced.'

export type DroptubeRow = {
  id: string; company_id: string
  site_number: string | null; store_name: string | null; site_address: string | null
  tank_label: string | null; brand: DroptubeBrand | null; model: string | null
  install_date: string; installed_by: string | null
  dim_a: string | null; total_gallons: string | null; ullage_gallons: string | null; dim_b: string | null
  tank_chart_id?: string | null
  checks: Record<string, boolean> | null; opw: Record<string, string> | null
  photos: DroptubePhoto[] | null; notes: string | null
  status: 'draft' | 'complete'; completed_at: string | null; emailed_to: string | null; emailed_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}

/** A number out of what a tech types: 12044, 12,044, 105", 105.5, 96 1/2. Null when it is not one. */
export function num(v: string | null | undefined): number | null {
  const s = (v ?? '').replace(/,/g, '').replace(/["”″]|gal(lons?)?\.?|in(ch(es)?)?\.?/gi, '').trim()
  if (!s) return null
  const m = s.match(/^(\d+(?:\.\d+)?)?(?:[\s-]+)?(?:(\d+)\s*\/\s*(\d+))?$/)
  if (!m || (m[1] === undefined && m[2] === undefined)) return null
  const n = (m[1] !== undefined ? Number(m[1]) : 0) + (m[2] !== undefined ? Number(m[2]) / Number(m[3]) : 0)
  return Number.isFinite(n) ? n : null
}
const commas = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
/** Total gallons x .93, rounded DOWN to a whole gallon (the paper's example: 12,044 -> 11,200). */
export function ullageGallons(total: string | null | undefined): string {
  const t = num(total)
  return t === null || t <= 0 ? '' : commas(Math.floor(t * ULLAGE_FACTOR))
}
/** 95% of the tank, whole gallons: the most the valve may ever shut off at. */
export function maxShutoffGallons(total: string | null | undefined): string {
  const t = num(total)
  return t === null || t <= 0 ? '' : commas(Math.floor(t * MAX_SHUTOFF_PCT / 100))
}
/** Inches the way a tank stick reads: to the nearest 1/8, as 101-1/2". */
export function inFrac(n: number): string {
  const e = Math.round(n * 8), whole = Math.trunc(e / 8), r = Math.abs(e % 8)
  if (!r) return `${whole}"`
  const g = r % 4 === 0 ? 4 : r % 2 === 0 ? 2 : 1
  return `${whole ? `${whole}-` : e < 0 ? '-' : ''}${r / g}/${8 / g}"`
}
export const BOTTOM_GAP_IN = 3.5
/**
 * Step 3's marks, worked out from A and B. All measured DOWN from the sealing surface mark on the droptube:
 * the top of the overfill valve sits A - B below it, and the tube is cut A - 3-1/2" below it.
 */
export function cutMarks(a: string | null | undefined, b: string | null | undefined): { valve: string; length: string; bottom: string } {
  const A = num(a), B = num(b)
  return {
    valve: A !== null && B !== null && A > B ? inFrac(A - B) : '',
    length: A !== null && A > BOTTOM_GAP_IN ? inFrac(A - BOTTOM_GAP_IN) : '',
    bottom: A !== null && B !== null && B > BOTTOM_GAP_IN && A > B ? inFrac(B - BOTTOM_GAP_IN) : '',
  }
}
export const showIn = (v: string | null | undefined) => { const s = (v ?? '').trim(); return !s ? '' : num(s) !== null && !/["”″]|in/i.test(s) ? `${s}"` : s }
export const showGal = (v: string | null | undefined) => { const n = num(v); return n === null ? (v ?? '').trim() : commas(n) }

/** OPW worksheet arithmetic: X = B - D + 1.5", complete shut-off % = X capacity / Y capacity x 100. */
export function opwCalc(o: Record<string, string> | null | undefined): { x: number | null; pct: number | null } {
  const b = num(o?.b), d = num(o?.d), xg = num(o?.x_gal), yg = num(o?.y_gal)
  return { x: b !== null && d !== null ? Math.round((b - d + 1.5) * 100) / 100 : null, pct: xg !== null && yg ? Math.round((xg / yg) * 1000) / 10 : null }
}
export const opwUsed = (o: Record<string, string> | null | undefined) => OPW_FIELDS.some(f => (o?.[f.key] ?? '').trim())

/** Things worth a second look. They never block finishing. */
export function droptubeWarnings(r: Pick<DroptubeRow, 'dim_a' | 'dim_b' | 'total_gallons' | 'ullage_gallons' | 'opw'>): string[] {
  const out: string[] = []
  const a = num(r.dim_a), b = num(r.dim_b), tg = num(r.total_gallons), ug = num(r.ullage_gallons)
  if (a !== null && b !== null && b >= a) out.push('B (93% ullage inches from the tank chart) should be less than A (bottom of tank to sealing surface). Check both.')
  if (tg !== null && ug !== null && ug > tg * (MAX_SHUTOFF_PCT / 100)) out.push(`The 93% gallons typed (${commas(ug)}) is above ${MAX_SHUTOFF_PCT}% of the tank (${commas(Math.floor(tg * MAX_SHUTOFF_PCT / 100))}).`)
  const { pct } = opwCalc(r.opw)
  if (pct !== null && pct > MAX_SHUTOFF_PCT) out.push(`OPW worksheet: complete shut-off works out to ${pct}%, above ${MAX_SHUTOFF_PCT}%. The valve has to come out and be reset.`)
  const d = num(r.opw?.d)
  if (d !== null && d < 16) out.push('OPW worksheet: the upper tube length (D) must be at least 16".')
  return out
}

export const photosIn = (r: Pick<DroptubeRow, 'photos'>, slot: string) => (r.photos ?? []).filter(p => p.slot === slot)

/** What still has to be filled in before the installation can be finished. */
export function missingForFinish(r: DroptubeRow): string[] {
  const out: string[] = []
  if (!r.site_number?.trim() && !r.store_name?.trim()) out.push('Store name or number')
  if (!r.tank_label?.trim()) out.push('Tank / grade')
  if (!r.brand) out.push('Droptube brand')
  if (!r.installed_by?.trim()) out.push('Installed by')
  if (!r.dim_a?.trim()) out.push('A: bottom of tank to sealing surface')
  if (!r.total_gallons?.trim()) out.push('Max gallons of tank')
  if (!r.ullage_gallons?.trim()) out.push('93% ullage, gallons')
  if (!r.dim_b?.trim()) out.push('B: 93% ullage, inches')
  const unchecked = CHECKS.filter(c => !r.checks?.[c.key])
  if (unchecked.length) out.push(`Step 5 not ticked: ${unchecked.map(c => c.label).join('; ')}`)
  const noPhoto = PHOTO_SLOTS.filter(s => !photosIn(r, s.key).length)
  if (noPhoto.length) out.push(`Photo${noPhoto.length === 1 ? '' : 's'} missing: ${noPhoto.map(s => s.short).join(', ')}`)
  return out
}

export const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${Number(m)}/${Number(dd)}/${y}` : d }
export const storeLine = (r: Pick<DroptubeRow, 'site_number' | 'store_name'>) => [r.store_name?.trim(), r.site_number?.trim()].filter(Boolean).join(' ')
const safe = (v: string | null | undefined, fallback: string) => (v ?? '').replace(/[^A-Za-z0-9 #-]+/g, ' ').replace(/\s+/g, ' ').trim() || fallback
export const droptubeFileName = (r: Pick<DroptubeRow, 'site_number' | 'tank_label' | 'install_date'>) =>
  `${safe(r.site_number, 'Site')} Droptube Installation ${safe(r.tank_label, 'tank')} ${r.install_date}.pdf`
