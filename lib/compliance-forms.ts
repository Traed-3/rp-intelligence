/**
 * DQF Manager — blank RP-letterhead DOT forms people can download (DQF & Certs → Forms, and on each DQF item).
 *
 * The two new-hire packets (group 'packet') are the forms a new driver needs behind a 2-page instruction sheet; rebuild
 * them with scripts/build-dqf-packets.mts whenever one of the forms inside changes.
 *
 * The PDFs live in the private `hr-compliance` bucket under `_forms/` (source copies: docs/dqf-forms/, uploaded with
 * scripts/upload-dqf-forms.mjs). `no-prior-dot-note` is not a stored file — it is generated (lib/compliance-note-pdf.tsx),
 * blank or filled in for one driver.
 */

export const FORMS_PREFIX = '_forms/'
export const NO_PRIOR_DOT_SLUG = 'no-prior-dot-note'

/** The requirement the "no previous DOT employer" check mark satisfies (hr_requirement_types.name). */
export const SPH_TYPE_NAME = 'Safety Performance History (prior employers)'

export type FormGroup = 'company' | 'packet' | 'handout' | 'hire' | 'current' | 'annual' | 'office' | 'reference'
export const FORM_GROUPS: { value: FormGroup; label: string; note: string }[] = [
  { value: 'company',   label: 'Company new-hire packet', note: 'For every new hire, driver or not. Print the whole packet, or one piece of it.' },
  { value: 'packet',    label: 'New-hire driver packets',      note: 'One download for a new driver: an instruction sheet, then every form in the order it is filled out.' },
  { value: 'handout',   label: 'New-hire handouts',     note: 'Printed for every new hire, driver or not. Nothing to fill out.' },
  { value: 'hire',      label: 'At hire (once)',        note: 'Filled out when a driver starts. Keep for employment + 3 years.' },
  { value: 'current',   label: 'Kept current',          note: 'Redo each time a new DOT medical card comes in.' },
  { value: 'annual',    label: 'Every 12 months',       note: 'The yearly driving-record check and review.' },
  { value: 'office',    label: 'Company practice',      note: 'Not required by DOT for non-CDL drivers — RP keeps these by choice.' },
  { value: 'reference', label: 'Reference',             note: 'The one-page requirements sheet and the whole form set in one file.' },
]

export type DqfForm = {
  slug: string
  title: string
  /** File name the download is saved as. */
  filename: string
  group: FormGroup
  pages: number
  /** Who fills it out. */
  who: 'Driver' | 'Office' | 'Driver + office' | 'Employee' | 'Employee + office' | ''
  regulation: string | null
  note: string
  /** hr_requirement_types.name values this form belongs to — the form shows on those items in a driver's file. */
  types: string[]
  /** true = built on the fly, not a stored file. */
  generated?: boolean
}

/** The two new-hire packets (built by scripts/build-dqf-packets.mts from the single forms below). */
export const PACKET_EXPERIENCED_SLUG = 'new-hire-packet-experienced'
export const PACKET_FIRST_TIME_SLUG = 'new-hire-packet-first-time'

/** The truck log guide every new hire gets (source: docs/dqf-forms/src/truck-log-guide.html, printed to PDF with Chrome). */
export const TRUCK_LOG_GUIDE_SLUG = 'truck-log-guide'

/** The company new-hire packet and its pieces (built by scripts/build-new-hire-packet.mts from docs/dqf-forms/src/new-hire). */
export const COMPANY_PACKET_SLUG = 'company-new-hire-packet'

export const DQF_FORMS: DqfForm[] = [
  { slug: COMPANY_PACKET_SLUG, title: 'New Hire Packet (complete)', filename: 'RP - New Hire Packet.pdf', group: 'company', pages: 24, who: 'Employee + office', regulation: null,
    note: 'Everything a new hire gets on day one: welcome and first-week steps, employee handbook, drug testing policy, direct deposit form, W-4, Virginia VA-4, Form I-9, DOT physical guide, field procedures and the truck log guide. The new hire signs and returns the handbook and drug policy acknowledgments, the direct deposit form, page 1 of the W-4, the VA-4 and Section 1 of the I-9, and shows the office their ID for the I-9.',
    types: [] },
  { slug: 'employee-handbook', title: 'Employee Handbook', filename: 'RP - Employee Handbook.pdf', group: 'company', pages: 4, who: 'Employee', regulation: null,
    note: 'Pay, time off, conduct and timekeeping. The last page is the acknowledgment the employee signs; it goes in the personnel file.',
    types: [] },
  { slug: 'drug-testing-policy', title: 'Workplace Drug Testing Policy', filename: 'RP - Workplace Drug Testing Policy.pdf', group: 'company', pages: 2, who: 'Employee', regulation: null,
    note: 'When testing happens and what a positive test or a refusal means. Signed on page 2.',
    types: [] },
  { slug: 'direct-deposit', title: 'Direct Deposit Authorization', filename: 'RP - Direct Deposit Authorization.pdf', group: 'company', pages: 1, who: 'Employee + office', regulation: null,
    note: 'Bank, routing and account number, with a voided check or deposit slip attached. Also used when someone changes banks.',
    types: [] },
  { slug: 'w4', title: 'Form W-4 (2026): Employee\'s Withholding Certificate', filename: 'IRS Form W-4 (2026).pdf', group: 'company', pages: 5, who: 'Employee', regulation: 'IRS',
    note: 'The IRS form, unchanged. Page 1 comes back signed; pages 2 to 5 are instructions and worksheets the employee keeps.',
    types: [] },
  { slug: 'va4', title: 'Form VA-4: Virginia Withholding Exemption Certificate', filename: 'Virginia Form VA-4.pdf', group: 'company', pages: 2, who: 'Employee', regulation: 'Virginia Tax',
    note: 'The Virginia form, unchanged. The bottom half of page 1 comes back signed. Someone who lives in West Virginia or Maryland and drives in to work may be exempt from Virginia withholding (they mark that on the VA-4) and needs their home state form.',
    types: [] },
  { slug: 'i9', title: 'Form I-9: Employment Eligibility Verification', filename: 'USCIS Form I-9.pdf', group: 'company', pages: 4, who: 'Employee + office', regulation: 'USCIS',
    note: 'The USCIS form, unchanged (edition good through 05/31/2027). The employee fills in Section 1 by the first day; the office looks at their original ID (list on page 2) and fills in Section 2 within 3 business days. Pages 3 and 4 are only for a preparer or a rehire, so the packet carries pages 1 and 2. Kept by the office, not sent in.',
    types: [] },
  { slug: 'dot-physical-guide', title: 'Your DOT Physical (guide)', filename: 'RP - Your DOT Physical.pdf', group: 'company', pages: 1, who: '', regulation: null,
    note: 'Where to go for the physical and drug screen, what to bring, what the exam covers and how to get ready. Nothing to fill out.',
    types: [] },
  { slug: 'field-procedures', title: 'Field Procedures (Construction)', filename: 'RP - Field Procedures.pdf', group: 'company', pages: 3, who: '', regulation: null,
    note: 'Job ticket photos, truck log rules, fuel emails and PIN codes, receipts and vendor codes, trailers, spare trucks, shop tasks and tools. Nothing to fill out; it stays in the truck.',
    types: [] },

  { slug: PACKET_EXPERIENCED_SLUG, title: 'New-hire packet: driver who has driven before and has a DOT card', filename: 'RP DOT - New-Hire Packet (Experienced Driver).pdf', group: 'packet', pages: 16, who: 'Driver + office', regulation: '49 CFR 391.51',
    note: 'For someone who drove a truck over 10,001 lbs for another company in the last 3 years. Instruction sheet, application, 7-day hours statement, driving record request, Safety Performance History (previous employers), road test, National Registry check for the card they already hold.',
    types: [] },
  { slug: PACKET_FIRST_TIME_SLUG, title: 'New-hire packet: first-time driver (no DOT card yet)', filename: 'RP DOT - New-Hire Packet (First-Time Driver).pdf', group: 'packet', pages: 14, who: 'Driver + office', regulation: '49 CFR 391.51',
    note: 'For someone who has never driven a truck over 10,001 lbs for work. Same as above, except the one-page "No Previous DOT Employer" note takes the place of the Safety Performance History, and the driver is sent for a DOT physical before driving.',
    types: [] },

  { slug: TRUCK_LOG_GUIDE_SLUG, title: 'Truck Log: Clocking In and Out (new hire guide)', filename: 'RPS - Truck Log - Clocking In and Out (New Hire Guide).pdf', group: 'handout', pages: 2, who: '', regulation: null,
    note: 'How to clock in with the truck log email, what to send each time you leave and arrive, and how to write the EOD and EOW clock-out lines, with real examples from the log. Print one for every new hire.',
    types: [] },

  { slug: 'application', title: "Driver's Application for Employment", filename: "RP DOT - Driver's Application for Employment.pdf", group: 'hire', pages: 3, who: 'Driver', regulation: '49 CFR 391.21',
    note: '3 years of addresses, licenses, driving experience, accidents/tickets and every employer. Signed by the driver. An Indeed or general job application does not count.',
    types: ["Driver's Application for Employment"] },
  { slug: 'mvr-request-va', title: 'Request for Check of Driving Record — Virginia', filename: 'RP DOT - Driving Record Request (Virginia).pdf', group: 'hire', pages: 1, who: 'Driver + office', regulation: '49 CFR 391.23(a)(1) / 391.25(a)',
    note: 'The signed release Virginia DMV needs before it sends an employment driving record. Used at hire and again every year.',
    types: ['Request for Check of Driving Record (pre-hire MVR)', 'Annual MVR'] },
  { slug: 'mvr-request-wv', title: 'Request for Check of Driving Record — West Virginia', filename: 'RP DOT - Driving Record Request (West Virginia).pdf', group: 'hire', pages: 1, who: 'Driver + office', regulation: '49 CFR 391.23(a)(1) / 391.25(a)',
    note: 'Same request for a West Virginia license. Used at hire and again every year.',
    types: ['Request for Check of Driving Record (pre-hire MVR)', 'Annual MVR'] },
  { slug: 'safety-history', title: 'Safety Performance History Investigation', filename: 'RP DOT - Safety Performance History Investigation.pdf', group: 'hire', pages: 3, who: 'Driver + office', regulation: '49 CFR 391.23(a)(2)',
    note: 'For a driver who DID work for a DOT-regulated employer in the last 3 years: driver authorization, request to the previous employer, and the log of attempts.',
    types: [SPH_TYPE_NAME] },
  { slug: NO_PRIOR_DOT_SLUG, title: 'No Previous DOT Employer — Note to File', filename: 'RP DOT - No Previous DOT Employer Note.pdf', group: 'hire', pages: 1, who: 'Office', regulation: '49 CFR 391.23(a)(2)',
    note: 'For a driver who did NOT drive for a DOT-regulated employer in the last 3 years. This note takes the place of the safety history. Tick the box on the driver\'s file and it fills in for you.',
    types: [SPH_TYPE_NAME], generated: true },
  { slug: 'road-test', title: "Driver's Road Test Form and Certificate", filename: 'RP DOT - Road Test Form and Certificate.pdf', group: 'hire', pages: 4, who: 'Office', regulation: '49 CFR 391.31 / 391.33',
    note: 'The driver drives the truck type they will use; the examiner scores it and signs the certificate on page 4.',
    types: ['Record of Road Test'] },
  { slug: 'on-duty-statement', title: "Driver's Statement of On-Duty Hours (7 days)", filename: 'RP DOT - Statement of On-Duty Hours.pdf', group: 'hire', pages: 1, who: 'Driver', regulation: '49 CFR 395.1(e)(2)(v)(D)',
    note: 'Hours worked at any job in the 7 days before the first day. All zeros is fine. Keep 6 months.',
    types: ['Drivers Statement of On-Duty Hours'] },

  { slug: 'registry-verification', title: 'Medical Examiner National Registry Verification', filename: 'RP DOT - National Registry Verification.pdf', group: 'current', pages: 1, who: 'Office', regulation: '49 CFR 391.51(b)(9)',
    note: 'Note showing the examiner on the medical card is listed on the FMCSA National Registry. Staple to the copy of the card.',
    types: ['Medical Examiner National Registry Verification'] },

  { slug: 'annual-review', title: 'Annual Review of Driving Record', filename: 'RP DOT - Annual Review of Driving Record.pdf', group: 'annual', pages: 1, who: 'Office', regulation: '49 CFR 391.25(b)',
    note: 'Signed and dated note that the yearly MVR was reviewed and the driver still meets the requirements. Order the MVR with the driving record request above.',
    types: ['Annual Review of Driving Record'] },

  { slug: 'medical-card-notice', title: 'Medical Card Expiration Notice', filename: 'RP DOT - Medical Card Expiration Notice.pdf', group: 'office', pages: 1, who: 'Office', regulation: null,
    note: 'Heads-up handed to a driver about 60 days before the DOT medical card runs out.',
    types: ["Medical Examiner's Certificate - DOT Card"] },
  { slug: 'cover-sheet', title: 'Driver File Cover Sheet and Checklist', filename: 'RP DOT - Driver File Cover Sheet.pdf', group: 'office', pages: 1, who: 'Office', regulation: null,
    note: 'Goes on top of the paper file.', types: [] },
  { slug: 'record-card', title: 'Driver Record Card', filename: 'RP DOT - Driver Record Card.pdf', group: 'office', pages: 1, who: 'Office', regulation: null,
    note: 'One-page summary of the driver, second page of the paper file.', types: ['Driver Record Card'] },
  { slug: 'license-compliance', title: 'Certificate of Compliance with Driver License Requirements', filename: 'RP DOT - Certificate of Compliance (License).pdf', group: 'office', pages: 1, who: 'Driver', regulation: null,
    note: 'Driver confirms they hold only one license.', types: ['Cert. of Compliance with Driver License Req.'] },

  { slug: 'requirements', title: 'DOT Driver Qualification File — Required Contents (non-CDL)', filename: 'DOT DQF Requirements - Non-CDL Drivers.pdf', group: 'reference', pages: 1, who: '', regulation: '49 CFR 391 & 395',
    note: 'The one-page list of everything a driver file must have, and what does not apply to RP.', types: [] },
  { slug: 'complete-form-set', title: 'Complete Driver File Form Set', filename: 'RP DOT - Complete Driver File Form Set.pdf', group: 'reference', pages: 19, who: '', regulation: null,
    note: 'Every form above in one file, in file order.', types: [] },
]

export const formBySlug = (slug: string) => DQF_FORMS.find(f => f.slug === slug)
export const formsForType = (typeName: string) => DQF_FORMS.filter(f => f.types.includes(typeName))
/** Lightweight shape handed to client components. */
export type FormLink = { slug: string; title: string; generated: boolean }
export const formLinksForType = (typeName: string): FormLink[] => formsForType(typeName).map(f => ({ slug: f.slug, title: f.title, generated: !!f.generated }))

/** What goes in the item's Notes when the "no previous DOT employer" box is ticked. */
export function noPriorDotNote(by: string | null, dateISO: string): string {
  const d = `${dateISO.slice(5, 7)}/${dateISO.slice(8, 10)}/${dateISO.slice(0, 4)}`
  return `No DOT-regulated employer in the 3 years before hire - no previous-employer safety history to request. Note to file ${d}${by ? ` (${by})` : ''}.`
}
export const isNoPriorDotNote = (notes: string | null | undefined) => !!notes && notes.startsWith('No DOT-regulated employer in the 3 years before hire')
