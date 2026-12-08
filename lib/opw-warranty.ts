/**
 * OPW FlexWorks Warranty Registration (OPW Fueling Containment Systems, publication WRF-0001, issued 01-31-11), filled
 * on the phone. One row per installation. The PDF is OPW's own sheet with the answers marked on it, so it prints the
 * same as the paper one that goes in the close-out package and back to OPW.
 *
 * PURE module: the question lists (in the paper's order and wording), the finish rules and the shapes the form, the PDF
 * and the actions share. The paper original is docs/reference/OPW_FlexWorks_Warranty_Registration_WRF-0001.pdf.
 */
export type YesNo = 'yes' | 'no'
export type Question = { id: string; n: number; text: string }
export type Section = { key: string; title: string; questions: Question[] }

/** The yes / no questions. Ids never change once rows exist: they are the keys of `answers`. */
export const SECTIONS: Section[] = [
  { key: 'ts', title: 'Tank Sumps, Transition Sumps & Manhole Covers', questions: [
    { id: 'ts1', n: 1, text: 'Were all sumps inspected for damage prior to installation?' },
    { id: 'ts2', n: 2, text: 'Is the site known to have a high water table?' },
    { id: 'ts4', n: 4, text: 'Were all compression rings installed on two piece sumps? (if applicable)' },
    { id: 'ts5', n: 5, text: 'If the riser was cut down, was it measured and cut 1/4" below the inside valley of the corrugate at sump riser?' },
    { id: 'ts6', n: 6, text: 'Was the cover installed onto the sump riser during backfilling?' },
    { id: 'ts7', n: 7, text: 'Were the instructions in the product manual followed?' },
    { id: 'ts8', n: 8, text: 'Was a hydrostatic test performed on each sump?' },
    { id: 'ts9', n: 9, text: 'Was the sump cleaned of all debris?' },
  ] },
  { key: 'ds', title: 'Dispenser Sumps', questions: [
    { id: 'ds1', n: 1, text: 'Were all sumps inspected for damage prior to installation?' },
    { id: 'ds2', n: 2, text: 'Were all of the stabilizer bars secure?' },
    { id: 'ds3', n: 3, text: 'Were all the provided anchor bolts installed?' },
    { id: 'ds4', n: 4, text: 'Was a hydrostatic test performed on each sump?' },
    { id: 'ds5', n: 5, text: 'Were the instructions in the product manual followed?' },
    { id: 'ds6', n: 6, text: 'Was the sump cleaned of all debris?' },
  ] },
  { key: 'es', title: 'Pipe & Conduit Entry Seals', questions: [
    { id: 'es1', n: 1, text: 'Was the correct size hole saw used on each size entry boot?' },
    { id: 'es2', n: 2, text: 'Were all band clamps secure & tightened, not to exceed 30 in. lbs.?' },
    { id: 'es3', n: 3, text: 'Were all entry boot nuts secure & tightened to 60 in. lbs.?' },
    { id: 'es4', n: 4, text: 'Are all pipe & conduit entries less than 15° off center-line?' },
  ] },
  { key: 'fp', title: 'Flexible Piping', questions: [
    { id: 'fp5', n: 5, text: 'Was the site contaminated prior to install?' },
    { id: 'fp6', n: 6, text: 'Was all piping inspected for damage prior to & after installation?' },
    { id: 'fp7', n: 7, text: 'Were all couplings inspected for damage prior to & after installation?' },
    { id: 'fp8', n: 8, text: 'Were all fittings inspected for damage prior to & after installation?' },
    { id: 'fp9', n: 9, text: 'Were only approved backfill materials used around the piping?' },
    { id: 'fp10', n: 10, text: 'Were the instructions in the product manual followed?' },
    { id: 'fp11', n: 11, text: 'Were crossover supports used at all direct bury piping crossovers?' },
    { id: 'fp12', n: 12, text: 'Were all piping connections tightened to the required specification?' },
    { id: 'fp13', n: 13, text: 'Was the primary piping air tested?' },
    { id: 'fp14', n: 14, text: 'Was the interstitial space of the Double Wall piping air tested?' },
    { id: 'fp15', n: 15, text: 'Was Access Pipe (AXP) used?' },
    { id: 'fp16', n: 16, text: 'Was the secondary left open to atmosphere after testing?' },
    { id: 'fp17', n: 17, text: 'Were all connections/pipe entries/sumps straight & aligned properly?' },
  ] },
]
export const QUESTION_IDS = SECTIONS.flatMap(s => s.questions.map(q => q.id))
export const sectionOf = (key: string) => SECTIONS.find(s => s.key === key)!

/** Tank sumps question 3: "How many Tank Fitting Adapters (TFA-4090 or SMF-4E) were used?  ___(1) ___(2)". */
export const TFA_QUESTION = 'How many Tank Fitting Adapters (TFA-4090 or SMF-4E) were used?'
export const TFA_COUNTS = ['1', '2'] as const

/** The "check what applies" lines under Flexible Piping (questions 1 to 4). */
export type Option = { value: string; label: string }
export type CheckList = { key: 'pipe_sizes' | 'pipe_types' | 'fittings' | 'fuels'; n: number; text: string; options: Option[] }
export const CHECK_LISTS: CheckList[] = [
  { key: 'pipe_sizes', n: 1, text: 'What size Piping was installed?', options: [
    { value: '3/4', label: '3/4"' }, { value: '1', label: '1"' }, { value: '1-1/2', label: '1-1/2"' }, { value: '2', label: '2"' }, { value: '3', label: '3"' }, { value: '4', label: '4"' },
  ] },
  { key: 'pipe_types', n: 2, text: 'What type of flexible piping was installed?', options: [
    { value: 'fw_sw', label: 'UL Approved FlexWorks Single Wall' }, { value: 'fw_dw', label: 'UL Approved FlexWorks Double Wall' }, { value: 'axp', label: 'Access Pipe (AXP)' },
    { value: 'bl_sw', label: 'BlueLine Single Wall' }, { value: 'bl_dw', label: 'BlueLine Double Wall' }, { value: 'kiwa_sw', label: 'KIWA Single Wall' }, { value: 'kiwa_dw', label: 'KIWA Double Wall' },
  ] },
  { key: 'fittings', n: 3, text: 'What type of fittings were installed?', options: [
    { value: 'coaxial', label: 'Coaxial' }, { value: 'swivel', label: 'Swivel' }, { value: 'sbc', label: 'Swivel Bolt-On (SBC)' },
    { value: 'dpc', label: 'Double Wall Swivel (DPC)' }, { value: 'barbed', label: 'Barbed' }, { value: 'stainless', label: 'Stainless Steel' },
  ] },
  { key: 'fuels', n: 4, text: 'What type of fuel is to be stored?', options: [
    { value: 'gasoline', label: 'Gasoline' }, { value: 'gasohol', label: 'Gasohol' }, { value: 'methanol', label: 'Methanol' }, { value: 'ethanol', label: 'Ethanol' },
    { value: 'diesel', label: 'Diesel' }, { value: 'kerosene', label: 'Kerosene' }, { value: 'fuel_oil', label: 'Fuel Oil' }, { value: 'other', label: 'Other' },
  ] },
]

export type OpwWarrantyRow = {
  id: string; company_id: string
  site_number: string | null; store_name: string | null; site_address: string | null
  install_date: string; distributor: string | null
  contractor_name: string | null; contractor_address: string | null; contractor_city: string | null
  contractor_email: string | null; contractor_fax: string | null; contractor_phone: string | null; cert_expiration: string | null
  answers: Record<string, YesNo>; tfa_count: string | null
  pipe_sizes: string[]; pipe_date_code: string | null; pipe_types: string[]; fittings: string[]; fuels: string[]; fuel_other: string | null
  signature: string | null; signed_at: string | null; sign_date: string | null
  status: 'draft' | 'complete'; completed_at: string | null; emailed_to: string | null; emailed_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}

/** The Contractor block starts as the office. */
export const RPS_CONTRACTOR = { name: 'Rappahannock Petroleum LLC', address: '225 Ritter Rd', city: 'Winchester, VA 22602', phone: '(540) 869-5033' }
/** Where OPW wants the registration (printed on the sheet): within 14 days of the installation being finished. */
export const OPW = { name: 'OPW Fueling Containment Systems', fax: '919-573-9497', email: 'llovering@opwfcs.com', mail: 'Marketing Department, 3250 US 70 Business West, Smithfield, NC 27577', days: 14 }

/** Only the answers the form has a box for: { ts1: 'yes', fp16: 'no' }. Anything else posted is dropped. */
export function cleanAnswers(v: unknown): Record<string, YesNo> {
  const out: Record<string, YesNo> = {}
  if (!v || typeof v !== 'object') return out
  for (const id of QUESTION_IDS) { const a = (v as Record<string, unknown>)[id]; if (a === 'yes' || a === 'no') out[id] = a }
  return out
}
/** Only the boxes that are on the line, in the paper's order. */
export function cleanChecks(key: CheckList['key'], values: unknown[]): string[] {
  const picked = new Set(values.map(String))
  return CHECK_LISTS.find(c => c.key === key)!.options.map(o => o.value).filter(v => picked.has(v))
}
export const cleanTfa = (v: unknown): string | null => (TFA_COUNTS as readonly string[]).includes(String(v)) ? String(v) : null

/** How many of a section's questions are answered, for the "3 of 8" beside its heading. */
export function answered(r: Pick<OpwWarrantyRow, 'answers'>, key: string): number {
  return sectionOf(key).questions.filter(q => r.answers?.[q.id]).length
}
/** A section left completely blank is work that was not part of this job (the paper is turned in the same way). */
export function sectionsUsed(r: Pick<OpwWarrantyRow, 'answers' | 'tfa_count' | 'pipe_sizes' | 'pipe_types' | 'fittings' | 'fuels' | 'pipe_date_code'>): string[] {
  return SECTIONS.filter(s => answered(r, s.key) > 0
    || (s.key === 'ts' && !!r.tfa_count)
    || (s.key === 'fp' && (r.pipe_sizes.length + r.pipe_types.length + r.fittings.length + r.fuels.length > 0 || !!r.pipe_date_code?.trim()))).map(s => s.title)
}

/** What still has to be filled in before the registration can be finished. Sections that do not apply stay blank. */
export function missingForFinish(r: OpwWarrantyRow): string[] {
  const out: string[] = []
  if (!r.contractor_name?.trim()) out.push('Contractor name')
  if (!r.site_number?.trim() && !r.store_name?.trim()) out.push('Installation site name')
  if (!r.site_address?.trim()) out.push('Installation site address')
  if (!r.install_date) out.push('Installation date')
  if (!sectionsUsed(r).length) out.push('At least one section of questions')
  if (r.fuels.includes('other') && !r.fuel_other?.trim()) out.push('What the "Other" fuel is')
  if (!r.signature) out.push("Contractor's signature (sign in the box under the form)")
  return out
}

export const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${Number(m)}/${Number(dd)}/${y}` : d }
/** "Global 11012" for headings and the sheet's Installation Site name. */
export const storeLine = (r: Pick<OpwWarrantyRow, 'site_number' | 'store_name'>) => [r.store_name?.trim(), r.site_number?.trim()].filter(Boolean).join(' ')
/** The site address on the sheet's two lines: the street, then city, state and zip. */
export function addressLines(v: string | null | undefined): [string, string] {
  const s = (v ?? '').replace(/\s+/g, ' ').trim()
  const k = s.indexOf(',')
  return k < 0 ? [s, ''] : [s.slice(0, k).trim(), s.slice(k + 1).trim()]
}
const safe = (v: string | null | undefined, fallback: string) => (v ?? '').replace(/[^A-Za-z0-9 #-]+/g, ' ').replace(/\s+/g, ' ').trim() || fallback
export const opwWarrantyFileName = (r: Pick<OpwWarrantyRow, 'site_number' | 'install_date'>) => `${safe(r.site_number, 'Site')} OPW Warranty Registration ${r.install_date}.pdf`
