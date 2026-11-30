/**
 * Twist-Lok Retrofit Kit Pre-Installation Survey: Petroleum Containment, Inc.'s one-page sheet (REV 02-19), filled on
 * the phone. One row per sump. PCI wants it back with the purchase order, so the PDF is what gets sent to them.
 *
 * PURE module: the measurement list, the finish rules and the shapes the form, the PDF and the actions share.
 * The paper original is docs/reference/PCI_Twist-Lok_Pre-Installation_Survey.pdf.
 */
export type SumpType = 'fiberglass' | 'plastic'
export const SUMP_TYPES: { value: SumpType; label: string }[] = [{ value: 'fiberglass', label: 'Fiberglass' }, { value: 'plastic', label: 'Plastic' }]

export type DimKey = 'dim_a' | 'dim_b' | 'dim_c' | 'dim_d' | 'dim_e'
/** The five measurements, in the paper's order and wording. `view` = which drawing shows it. */
export const DIMS: { key: DimKey; letter: string; label: string; view: 'section' | 'plan' }[] = [
  { key: 'dim_a', letter: 'A', label: 'Manhole opening I.D.', view: 'section' },
  { key: 'dim_b', letter: 'B', label: 'Bottom of manhole cover to top of sump riser', view: 'section' },
  { key: 'dim_c', letter: 'C', label: 'Bottom of manhole cover to top of sump canopy', view: 'section' },
  { key: 'dim_d', letter: 'D', label: 'I.D. of sump opening (position 1)', view: 'plan' },
  { key: 'dim_e', letter: 'E', label: 'I.D. of sump opening (position 2)', view: 'plan' },
]
export const MIN_MANHOLE_OPENING = 36

export type TwistlokRow = {
  id: string; company_id: string
  site_number: string | null; store_name: string | null; site_address: string | null
  sump_id: string | null; sump_type: SumpType | null
  dim_a: string | null; dim_b: string | null; dim_c: string | null; dim_d: string | null; dim_e: string | null
  survey_by: string | null; survey_date: string; notes: string | null
  contact_name: string | null; contact_address: string | null; contact_city: string | null; contact_state: string | null
  contact_zip: string | null; contact_phone: string | null; contact_email: string | null
  signature: string | null; signed_at: string | null
  status: 'draft' | 'complete'; completed_at: string | null; emailed_to: string | null; emailed_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}

/** Where the finished survey goes (printed on the sheet). PCI lists a fax number only. */
export const PCI = {
  name: 'Petroleum Containment, Inc.', fax: '(904) 358-1702', phone: '(904) 358-1700',
  address: '8873 Western Way, Jacksonville, Florida 32256', web: 'www.petroleum-containment.com',
}
/** The contact block starts as the office; the tech's own name and email go on top of it. */
export const RPS_CONTACT = { address: '225 Ritter Rd', city: 'Winchester', state: 'VA', zip: '22602', phone: '(540) 869-5033' }

/** Inches out of what a tech types: 36, 36.5, 36 1/2, 36-1/2, 36", 3/4. Null when it is not a number. */
export function inches(v: string | null | undefined): number | null {
  const s = (v ?? '').replace(/["”″]|in(ch(es)?)?\.?/gi, '').trim()
  if (!s) return null
  const m = s.match(/^(\d+(?:\.\d+)?)?(?:[\s-]+)?(?:(\d+)\s*\/\s*(\d+))?$/)
  if (!m || (m[1] === undefined && m[2] === undefined)) return null
  const frac = m[2] !== undefined ? Number(m[2]) / Number(m[3]) : 0
  const n = (m[1] !== undefined ? Number(m[1]) : 0) + frac
  return Number.isFinite(n) ? n : null
}
/** A measurement as it prints: what was typed, with the inch mark added when it is a plain number. */
export const showIn = (v: string | null | undefined) => { const s = (v ?? '').trim(); return !s ? '' : inches(s) !== null && !/["”″]|in/i.test(s) ? `${s}"` : s }

type Dims = Pick<TwistlokRow, DimKey>
/** Things worth a second look before the sheet goes to PCI. They never block finishing. */
export function dimWarnings(r: Dims): string[] {
  const out: string[] = []
  const a = inches(r.dim_a), b = inches(r.dim_b), c = inches(r.dim_c), d = inches(r.dim_d), e = inches(r.dim_e)
  if (a !== null && a < MIN_MANHOLE_OPENING) out.push(`A is ${showIn(r.dim_a)}: the sheet calls for a ${MIN_MANHOLE_OPENING}" minimum manhole opening.`)
  if (b !== null && c !== null && c <= b) out.push('C (down to the sump canopy) should be larger than B (down to the top of the riser). Check both.')
  if (d !== null && e !== null && Math.abs(d - e) > 0.5) out.push(`D and E are ${Math.round(Math.abs(d - e) * 100) / 100}" apart. Measure the opening again at both positions.`)
  for (const dim of DIMS) if ((r[dim.key] ?? '').trim() && inches(r[dim.key]) === null) out.push(`${dim.letter} does not read as inches ("${r[dim.key]}"). Use 36, 36.5 or 36 1/2.`)
  return out
}

/** What still has to be filled in before the survey can be finished. */
export function missingForFinish(r: TwistlokRow): string[] {
  const out: string[] = []
  for (const d of DIMS) if (!(r[d.key] ?? '').trim()) out.push(`${d.letter}: ${d.label}`)
  if (!r.survey_by?.trim()) out.push('Survey by')
  if (!r.site_number?.trim() && !r.store_name?.trim()) out.push('Store name and number')
  if (!r.sump_id?.trim()) out.push('Sump identification')
  if (!r.sump_type) out.push('Sump type (fiberglass or plastic)')
  if (!r.contact_name?.trim()) out.push('Contact name')
  if (!r.contact_phone?.trim()) out.push('Contact phone')
  if (!r.signature) out.push('Signature (sign in the box under the form)')
  return out
}

export const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${Number(m)}/${Number(dd)}/${y}` : d }
/** "7-Eleven 34006" for headings and the PDF's store line. */
export const storeLine = (r: Pick<TwistlokRow, 'site_number' | 'store_name'>) => [r.store_name?.trim(), r.site_number?.trim()].filter(Boolean).join(' ')
const safe = (v: string | null | undefined, fallback: string) => (v ?? '').replace(/[^A-Za-z0-9 #-]+/g, ' ').replace(/\s+/g, ' ').trim() || fallback
export const twistlokFileName = (r: Pick<TwistlokRow, 'site_number' | 'sump_id' | 'survey_date'>) =>
  `${safe(r.site_number, 'Site')} Twist-Lok Survey ${safe(r.sump_id, 'sump')} ${r.survey_date}.pdf`
