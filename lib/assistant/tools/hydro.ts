// Hydro test reports (the Hydrostatic Test Report, /construction/surveys/tests), area `hydro_tests`.
//   hydro_test_lookup  — what the app already knows for a site (or a draft) and what is still needed. Reads only.
//   save_hydro_test    — previews, then (confirm:true) creates or updates a DRAFT test and its buckets / sumps.
// RP Assist never signs, finishes or emails a report: the person opens the draft (a card under the answer), signs and
// presses Finish on the test page, which runs the real finish check, makes the PDF and files it.
// Access copies the test pages: requireFieldSurveys to look (canUseFieldSurveys), the page's actions to change
// (canEditFieldSurveys), and the locked-down field_surveyor role only ever sees tests it started (surveyOwnOnly).
// Every query filters on company_id.

import { canEditFieldSurveys, surveyOwnOnly } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import { type TestRow, type ItemRow, type TestState, detectState, isMd, testTitle, stateInfo, RPS_TEST_EQUIPMENT, RPS_EQUIPMENT_PRECISION } from '@/lib/containment-test'
import { resolveJobSites } from '@/lib/containment-test-sites'
import { siteFacility, contactFor } from '@/lib/facility-id'
import {
  cleanHeader, cleanItems, mergeItems, hydroQuestions, headerView, itemView, itemColumns, itemChanges,
  knownFromTest, knownFromSiteSurvey, knownFromIconSurvey, mergeKnown, HYDRO_HEADER_FIELDS, type HeaderPatch, type DraftItem, type KnownItem,
} from '../hydro-test'
import { type AssistantCtx, type ToolDef, out, str, term, today, siteVariants } from '../types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const testHref = (id: string) => `/construction/surveys/tests/${id}`
const who = (ctx: AssistantCtx) => ({ id: ctx.userId, role: ctx.role })
export const mayEditTests = (ctx: AssistantCtx) => canEditFieldSurveys(who(ctx))

type JobRow = { id: string; site_id: string | null; site_number: string | null; gas_brand: string | null; facility_address: string | null; stage: string | null; job_number: string | null; work_order_number: string | null; date_received: string | null }
const JOB_COLS = 'id, site_id, site_number, gas_brand, facility_address, stage, job_number, work_order_number, date_received'
/** What the person is told about a job. Techs get what the test page's job list shows them (site, brand); the office gets the rest. */
const jobLine = (j: JobRow, full: boolean) => ({ job_id: j.id, site: j.site_number, brand: j.gas_brand, ...(full ? { job: j.job_number, wo: j.work_order_number, stage: j.stage, link: `/construction/jobs/${j.id}` } : {}) })

/** A test row that is not saved yet, with the same starting values the test page's "Start test" gives one. */
function blankTest(ctx: AssistantCtx, state: TestState): TestRow {
  const t = { id: '', company_id: ctx.companyId, job_id: null, site_id: null, state, sump_test_kind: 'full', test_date: today(), method_by: 'industry', reason: 'routine',
    signature: null, signed_at: null, next_due: null, status: 'draft', pdf_document_id: null, pdf_path: null, sent_to: null, sent_at: null,
    created_by: ctx.userId, created_at: '', updated_at: '' } as Record<string, unknown>
  for (const f of HYDRO_HEADER_FIELDS) if (!(f in t)) t[f] = null
  return t as TestRow
}

type Earlier = Pick<TestRow, 'state' | 'tester_cert' | 'tester_cert_type' | 'test_equipment' | 'equipment_precision' | 'created_at'>
type Base = {
  test: TestRow; before: TestRow | null; items: ItemRow[]; isNew: boolean
  /** The tester's earlier tests, newest first: where the cert # and equipment come from. */
  earlier: Earlier[]
  siteState: string | null
  job: JobRow | null; jobChoice: JobRow[]
  known: KnownItem[]; drafts: { test_id: string; test_date: string; tester: string | null; items: number; link: string }[]
  notes: string[]
}

/** Load a draft by id, or everything the app knows to start a new one at a site. A string = tell the person that. */
async function loadBase(ctx: AssistantCtx, input: Record<string, unknown>, testerAsked: string | null): Promise<Base | string> {
  const a = ctx.admin, own = surveyOwnOnly(ctx.role), full = canReadConstruction(who(ctx))
  const notes: string[] = []
  const testId = str(input.test_id, 40)

  // ── An existing draft ──
  if (testId) {
    if (!UUID.test(testId)) return 'That test_id is not a test id. Use the test_id from hydro_test_lookup.'
    const { data } = await a.from('con_containment_tests').select('*').eq('id', testId).eq('company_id', ctx.companyId).maybeSingle()
    if (!data || (own && data.created_by !== ctx.userId)) return 'No hydro test with that id that this person can open.'
    const t = data as TestRow
    if (t.status !== 'draft') return `That test is ${t.status} (finished). RP Assist only fills drafts: it has to be reopened on the test page first (${testHref(t.id)}).`
    const { data: items } = await a.from('con_containment_test_items').select('*').eq('test_id', t.id).eq('company_id', ctx.companyId).order('sort_order')
    let job: JobRow | null = null
    if (t.job_id) { const { data: j } = await a.from('con_jobs').select(JOB_COLS).eq('id', t.job_id).eq('company_id', ctx.companyId).maybeSingle(); job = (j as JobRow | null) ?? null }
    return { test: { ...t }, before: t, items: (items ?? []) as ItemRow[], isNew: false, earlier: [], siteState: null, job, jobChoice: [], known: [], drafts: [], notes }
  }

  // ── A new test at a site ──
  const siteIn = term(input.site, 24)
  const jobIdIn = str(input.job_id, 40)
  if (!siteIn && !jobIdIn) return 'Which site? Ask for the site / store number.'
  let job: JobRow | null = null, jobChoice: JobRow[] = []
  if (jobIdIn) {
    if (!UUID.test(jobIdIn)) return 'That job_id is not a job id. Use a job_id from hydro_test_lookup.'
    const { data } = await a.from('con_jobs').select(JOB_COLS).eq('id', jobIdIn).eq('company_id', ctx.companyId).maybeSingle()
    if (!data) return 'No job with that job_id.'
    job = data as JobRow
  } else {
    const { data } = await a.from('con_jobs').select(JOB_COLS).eq('company_id', ctx.companyId).in('site_number', siteVariants(siteIn))
      .order('date_received', { ascending: false, nullsFirst: false }).limit(8)
    const jobs = (data ?? []) as JobRow[]
    const open = jobs.filter(j => j.stage !== 'complete')
    if (input.no_job === true) job = null
    else if (open.length === 1) job = open[0]
    else if (open.length > 1) jobChoice = open
    else if (jobs.length) { job = jobs[0]; notes.push('No open job at this site: linked to its newest job, which is finished. Say so; they can pick another or no job.') }
  }

  const variants = [...new Set([...siteVariants(siteIn), ...siteVariants(job?.site_number)])]
  let siteNumber = job?.site_number ?? null, facilityName: string | null = null, address: string | null = null
  let city: string | null = null, zip: string | null = null, siteState: string | null = null, siteId: string | null = null
  if (job) {
    const r = (await resolveJobSites(a, ctx.companyId, [job])).get(job.id)
    if (r) { siteId = r.site_id; facilityName = r.facility_name; address = r.address; city = r.city; zip = r.zip; siteState = r.state }
  }
  if (variants.length && (!address || !zip || !siteState)) {
    // A site can be on the list twice (one copy with the ZIP and state, one without): fill the blanks from the fullest
    // copy, as long as it is the same street address.
    const { data: sites } = await a.from('con_sites').select('id, site_number, address, city, state, zip, store_brand').eq('company_id', ctx.companyId).in('site_number', variants).limit(5)
    const s = ((sites ?? []) as { id: string; site_number: string; address: string | null; city: string | null; state: string | null; zip: string | null; store_brand: string | null }[])
      .sort((x, y) => Number(!!y.address) + Number(!!y.zip) + Number(!!y.state) - Number(!!x.address) - Number(!!x.zip) - Number(!!x.state))[0]
    const same = (x: string | null) => (x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
    if (s && (!address || same(s.address) === same(address))) {
      siteId = siteId ?? s.id; siteNumber = siteNumber ?? s.site_number; facilityName = facilityName ?? s.store_brand
      address = address ?? s.address; city = city ?? s.city; zip = zip ?? s.zip; siteState = siteState ?? s.state
    }
    if (!s && !job) {
      const { data: d } = await a.from('con_directory_sites').select('site_number, address, city, state, zip, brand, gas_brand').eq('company_id', ctx.companyId).in('site_number', variants).limit(1).maybeSingle()
      if (d) { siteNumber = d.site_number; facilityName = d.gas_brand ?? d.brand; address = d.address; city = d.city; zip = d.zip; siteState = d.state }
    }
  }
  if (!address) notes.push('No address on file for this site number (Site Lookup or the store directory): ask for the site address.')
  siteNumber = siteNumber ?? siteIn.toUpperCase()
  const keys = [...new Set([...variants, siteNumber])]

  // The last test at this site: facility ID, owner and contact carry over (as the test page does), and its sumps / buckets.
  const testsAt = () => { const q = a.from('con_containment_tests').select('*').eq('company_id', ctx.companyId).in('site_number', keys); return own ? q.eq('created_by', ctx.userId) : q }
  const { data: atSite } = await testsAt().order('test_date', { ascending: false }).limit(10)
  const siteTests = (atSite ?? []) as TestRow[]
  const prior = siteTests.find(t => t.status !== 'draft') ?? null

  const t = blankTest(ctx, 'XX')
  Object.assign(t, { job_id: job?.id ?? null, site_id: siteId, site_number: siteNumber, facility_name: prior?.facility_name ?? facilityName, address, city, zip })
  if (prior) for (const f of ['facility_id', 'county', 'owner_name', 'owner_address', 'owner_city', 'owner_state', 'owner_zip', 'owner_phone', 'facility_contact', 'contact_phone'] as const) t[f] = prior[f]
  // No facility ID from an earlier test: the site's own state facility ID, else the state's registry by address (nothing is
  // written here). Facility contact + that contact's phone: the site's when it has one (contactFor), as the test page does.
  {
    const st = detectState({ state: siteState, address: [address, city, siteState, zip].filter(Boolean).join(', '), zip })
    const f = await siteFacility(a, ctx.companyId, { id: siteId, address, city, zip, state: st }, { lookup: !t.facility_id })
    t.facility_id = t.facility_id || f.facility_id; t.county = t.county || f.county
    Object.assign(t, contactFor(t, f))
  }

  // Tester: the person asking unless they name someone else; cert # and equipment from that tester's earlier tests.
  const self = !testerAsked || testerAsked.toLowerCase() === (ctx.fullName || '').toLowerCase()
  const testerName = self ? (ctx.fullName || null) : testerAsked
  t.tester_name = testerName
  if (self) {
    const { data: me } = await a.from('profiles').select('phone, email').eq('id', ctx.userId).eq('company_id', ctx.companyId).maybeSingle()
    t.tester_phone = me?.phone ?? null; t.tester_email = me?.email ?? null
  }
  const certCols = 'state, tester_cert, tester_cert_type, test_equipment, equipment_precision, created_at'
  const mine = self ? a.from('con_containment_tests').select(certCols).eq('company_id', ctx.companyId).eq('created_by', ctx.userId).order('created_at', { ascending: false }).limit(10) : null
  const named = testerName ? (() => { const q = a.from('con_containment_tests').select(certCols).eq('company_id', ctx.companyId).ilike('tester_name', term(testerName, 60)); return (own ? q.eq('created_by', ctx.userId) : q).order('created_at', { ascending: false }).limit(10) })() : null
  const [r1, r2] = await Promise.all([mine ?? Promise.resolve({ data: [] }), named ?? Promise.resolve({ data: [] })]) as { data: Earlier[] | null }[]
  const earlier = [...(r1.data ?? []), ...(r2.data ?? [])].sort((x, y) => (y.created_at ?? '').localeCompare(x.created_at ?? ''))

  // Drafts already started at this site (continue one instead of starting another).
  const drafts = siteTests.filter(x => x.status === 'draft')
  const draftCounts = new Map<string, number>()
  if (drafts.length) {
    const { data: rows } = await a.from('con_containment_test_items').select('test_id').eq('company_id', ctx.companyId).in('test_id', drafts.map(d => d.id))
    for (const r of (rows ?? []) as { test_id: string }[]) draftCounts.set(r.test_id, (draftCounts.get(r.test_id) ?? 0) + 1)
  }

  // Sumps and buckets seen here before: the last test's, else the latest Site Survey's and ICON survey's.
  let known: KnownItem[] = []
  if (prior) {
    const { data: its } = await a.from('con_containment_test_items').select('*').eq('test_id', prior.id).eq('company_id', ctx.companyId).order('sort_order')
    known = knownFromTest((its ?? []) as ItemRow[], `hydro test ${prior.test_date}`)
  }
  if (!known.length) {
    const ss = a.from('site_surveys').select('survey_date, data').eq('company_id', ctx.companyId).in('site_number', keys)
    const ic = a.from('con_surveys').select('id, survey_date').eq('company_id', ctx.companyId).in('site_number', keys)
    // Same rule as each survey page: Site Surveys show techs only their own; ICON surveys hide only from field_surveyor.
    const [{ data: s1 }, { data: s2 }] = await Promise.all([
      (full ? ss : ss.eq('created_by', ctx.userId)).order('survey_date', { ascending: false }).limit(1),
      (own ? ic.eq('created_by', ctx.userId) : ic).order('survey_date', { ascending: false }).limit(1),
    ])
    const site = (s1 ?? [])[0] as { survey_date: string; data: Parameters<typeof knownFromSiteSurvey>[0] } | undefined
    const icon = (s2 ?? [])[0] as { id: string; survey_date: string } | undefined
    let iconSumps: Parameters<typeof knownFromIconSurvey>[0] = []
    if (icon) { const { data } = await a.from('con_survey_sumps').select('sump_type, sump_number, sump_label, material').eq('company_id', ctx.companyId).eq('survey_id', icon.id).order('sort_order'); iconSumps = (data ?? []) as typeof iconSumps }
    known = mergeKnown(site ? knownFromSiteSurvey(site.data, `site survey ${site.survey_date}`) : [], icon ? knownFromIconSurvey(iconSumps, `ICON survey ${icon.survey_date}`) : [])
  }

  return {
    test: t, before: null, items: [], isNew: true, earlier, siteState, job, jobChoice, known, notes,
    drafts: drafts.map(d => ({ test_id: d.id, test_date: d.test_date, tester: d.tester_name, items: draftCounts.get(d.id) ?? 0, link: testHref(d.id) })),
  }
}

/** The form follows the site's state (Maryland → MDE, anything else → the RPS hydro form); `form` forces one. */
function settleState(b: Base, form: unknown): string | null {
  const t = b.test
  const detected = detectState({ state: b.isNew ? b.siteState : null, address: [t.address, t.city, b.isNew ? b.siteState : null, t.zip].filter(Boolean).join(', '), zip: t.zip })
  if (form === 'MD') t.state = 'MD'
  else if (form === 'OTHER') t.state = detected && detected !== 'MD' ? detected : (!b.isNew && t.state !== 'MD' ? t.state : 'XX')
  else if (b.isNew) { if (!detected) return 'The state could not be told from the site address. Ask whether the site is in Maryland (MDE form) or another state (RPS hydro form) and pass form.'; t.state = detected }
  return null
}

/** Cert # and equipment from the tester's earlier tests, once the form is known (an MDE cert # only from an MD test). */
function fillTesterHistory(b: Base) {
  const t = b.test, md = isMd(t.state)
  const same = b.earlier.filter(e => isMd(e.state) === md)
  const first = (k: Exclude<keyof Earlier, 'state' | 'created_at'>, rows: Earlier[]) => rows.find(r => r[k])?.[k] ?? null
  if (md) { t.tester_cert = first('tester_cert', same); t.tester_cert_type = first('tester_cert_type', same) ?? 'mde_tech' }
  t.test_equipment = first('test_equipment', same) ?? first('test_equipment', b.earlier) ?? (md ? null : RPS_TEST_EQUIPMENT)
  t.equipment_precision = first('equipment_precision', same) ?? first('equipment_precision', b.earlier) ?? (md ? null : RPS_EQUIPMENT_PRECISION)
}

const INPUT_PROPS = {
  site: { type: 'string', description: 'Site / store number as the person typed it (32311, SU-5015). For a new test.' },
  test_id: { type: 'string', description: 'Continue this existing DRAFT instead of starting a new one (from existing_drafts).' },
  job_id: { type: 'string', description: 'Link this job (from job_choice). Leave out to let the app pick the site\'s job.' },
  no_job: { type: 'boolean', description: 'Do not link any job.' },
  form: { type: 'string', enum: ['MD', 'OTHER'], description: 'Force the form: MD = Maryland MDE form, OTHER = RPS hydro form. Normally left out (the site\'s state decides).' },
} as const

export const hydroTools: ToolDef[] = [
  {
    name: 'hydro_test_lookup', area: 'hydro_tests',
    description: `Start or continue a hydro test report (the Hydrostatic Test Report: sump, UDC, STP and spill bucket tests). Use first whenever the person wants to fill out a hydro test. Give the site number (or test_id of a draft). Returns what the app already knows (site, address, state and which form it prints on, the job, the tester and cert #, equipment), the sumps and buckets seen at the site before (known_items: ask which were tested), drafts already started there, and what is still needed: "needed" = every box on the form still blank (all are required; Finish refuses until each is filled). Reads only.`,
    input_schema: { type: 'object', properties: { ...INPUT_PROPS, tester_name: { type: 'string', description: 'Only if someone other than the person asking did the test.' } } },
    async run(input, ctx) {
      const b = await loadBase(ctx, input, str(input.tester_name, 60) || null)
      if (typeof b === 'string') return b
      const stop = settleState(b, input.form); if (stop) return stop
      if (b.isNew) fillTesterHistory(b)
      const q = hydroQuestions(b.test, b.items.map(i => ({ ...i })), { dateGiven: !b.isNew })
      const full = canReadConstruction(who(ctx))
      return out({
        ...(b.isNew ? { new_test: true } : { test_id: b.test.id, link: testHref(b.test.id) }),
        form: `${stateInfo(b.test.state).label}: ${stateInfo(b.test.state).form}`,
        prefilled: headerView(b.test),
        job: b.job ? jobLine(b.job, full) : null,
        ...(b.jobChoice.length ? { job_choice: b.jobChoice.map(j => jobLine(j, full)), job_note: 'More than one open job at this site: ask which one (pass its job_id) or no_job.' } : {}),
        ...(b.items.length ? { items_on_draft: b.items.map(i => itemView({ ...i })) } : {}),
        ...(b.known.length ? { known_items: b.known } : {}),
        ...(b.drafts.length ? { existing_drafts: b.drafts, drafts_note: 'A draft is already started at this site: ask whether to continue it (pass its test_id) or start a new one.' } : {}),
        needed: q.needed, form_asks: q.form_asks, on_the_page: q.on_the_page,
        ...(b.notes.length ? { notes: b.notes } : {}),
        can_save: mayEditTests(ctx),
        tell: mayEditTests(ctx)
          ? 'Ask for what is missing in plain words, a few at a time: first which sumps / buckets were tested and their readings and pass/fail, then the other blanks. Then call save_hydro_test without confirm for the preview.'
          : 'This person can look at hydro tests but not fill them in. Tell them what is on file and that someone with test access fills it in on the test page.',
      })
    },
  },
  {
    name: 'save_hydro_test', area: 'hydro_tests', writes: true, allowed: mayEditTests,
    description: `Create or update a DRAFT hydro test report with its sumps / buckets. Call once WITHOUT confirm to get the preview, show it, and only after the person says yes call again with the same details and confirm:true. Never signs, finishes or emails the report: after saving, a button to open the draft goes under your answer, where the person signs and presses Finish.
Readings are text, entered exactly as the person said them ("3 1/4\\"", "10:05"). One report = one test date. Items: one per bucket or sump tested; to change one already on the draft pass its item_id (or the same kind + number); remove:true takes one off the draft.`,
    input_schema: {
      type: 'object',
      properties: {
        ...INPUT_PROPS,
        header: {
          type: 'object', description: 'Report boxes to fill (only the ones the person gave).',
          properties: {
            test_date: { type: 'string', description: 'YYYY-MM-DD' }, site_number: { type: 'string' }, facility_name: { type: 'string' }, facility_id: { type: 'string', description: 'State / MDE facility ID #' },
            address: { type: 'string' }, city: { type: 'string' }, zip: { type: 'string' }, county: { type: 'string' }, facility_contact: { type: 'string' }, contact_phone: { type: 'string' },
            owner_name: { type: 'string' }, owner_address: { type: 'string' }, owner_city: { type: 'string' }, owner_state: { type: 'string' }, owner_zip: { type: 'string' }, owner_phone: { type: 'string' },
            weather: { type: 'string' }, temperature: { type: 'string' }, tester_name: { type: 'string' }, tester_cert: { type: 'string', description: 'MDE cert # MDIC-YYYY-####-T (Maryland)' },
            tester_cert_type: { type: 'string', enum: ['mde_tech', 'mde_inspector', 'precision'] }, tester_phone: { type: 'string' }, tester_email: { type: 'string' },
            method_by: { type: 'string', enum: ['manufacturer', 'industry', 'other'] }, method_other: { type: 'string' }, test_equipment: { type: 'string' }, equipment_precision: { type: 'string' }, gauge_range: { type: 'string' },
            reason: { type: 'string', enum: ['routine', 'suspected', 'install', 'other'], description: 'install = installation / repair (entry boots, new sumps)' }, reason_other: { type: 'string' }, comments: { type: 'string' },
          },
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              item_id: { type: 'string' }, remove: { type: 'boolean' },
              kind: { type: 'string', enum: ['spill_bucket', 'stage1_bucket', 'udc', 'stp', 'tank_top', 'transition', 'vent_riser', 'other'] },
              label: { type: 'string', description: 'Dispenser numbers for a UDC (1/2), product for an STP or bucket (RUL, PUL, DSL)' },
              kind_other: { type: 'string' }, product: { type: 'string' }, tank_size: { type: 'string' }, manufacturer: { type: 'string' },
              material: { type: 'string', enum: ['fiberglass', 'poly'] }, construction: { type: 'string', enum: ['sw', 'dw'] },
              method: { type: 'string', enum: ['hydrostatic', 'vacuum', 'pressure', 'other'] }, debris_removed: { type: 'boolean' }, visual: { type: 'string', enum: ['pass', 'fail'] },
              depth: { type: 'string' }, penetration_height: { type: 'string' }, wait_minutes: { type: 'string' },
              start_time: { type: 'string', description: 'Military time HH:MM, e.g. 13:00 (RP uses military time only)' }, start_reading: { type: 'string' }, end_time: { type: 'string', description: 'Military time HH:MM, e.g. 14:00' }, end_reading: { type: 'string' }, level_change: { type: 'string' },
              result: { type: 'string', enum: ['pass', 'fail'] }, sensor_restored: { type: 'string', enum: ['yes', 'no', 'na'], description: 'Sensors put back and verified working after the test. Required on EVERY sump (UDC, STP...) on the RPS hydro form: ask for each one.' }, failure_reported_at: { type: 'string' }, notes: { type: 'string' },
            },
            required: ['kind'],
          },
        },
        confirm: { type: 'boolean' },
      },
    },
    async run(input, ctx) {
      const { patch, errors: hErr } = cleanHeader(input.header, today())
      const { items: itemIn, errors: iErr } = cleanItems(input.items)
      if (hErr.length || iErr.length) return `Not saved. Fix these and try again: ${[...hErr, ...iErr].join('; ')}.`
      const b = await loadBase(ctx, input, patch.tester_name ?? null)
      if (typeof b === 'string') return b
      if (b.isNew && b.jobChoice.length) return `Not saved: there is more than one open job at this site (${b.jobChoice.map(j => j.site_number + (j.gas_brand ? ' ' + j.gas_brand : '') + ' job_id ' + j.id).join('; ')}). Ask which one and pass job_id, or no_job:true.`
      // A different job on an existing draft.
      if (!b.isNew && (input.job_id || input.no_job === true)) {
        if (input.no_job === true) { b.test.job_id = null; b.job = null }
        else {
          const jid = str(input.job_id, 40)
          const { data: j } = UUID.test(jid) ? await ctx.admin.from('con_jobs').select(JOB_COLS).eq('id', jid).eq('company_id', ctx.companyId).maybeSingle() : { data: null }
          if (!j) return 'Not saved: no job with that job_id.'
          b.test.job_id = (j as JobRow).id; b.job = j as JobRow
        }
      }
      for (const [k, v] of Object.entries(patch) as [keyof HeaderPatch, string | null][]) (b.test as Record<string, unknown>)[k] = v
      const stop = settleState(b, input.form); if (stop) return stop
      if (b.isNew) {
        const keepTester = { cert: patch.tester_cert, type: patch.tester_cert_type, eq: patch.test_equipment, prec: patch.equipment_precision }
        fillTesterHistory(b)
        if (keepTester.cert !== undefined) b.test.tester_cert = keepTester.cert
        if (keepTester.type !== undefined) b.test.tester_cert_type = keepTester.type
        if (keepTester.eq !== undefined) b.test.test_equipment = keepTester.eq
        if (keepTester.prec !== undefined) b.test.equipment_precision = keepTester.prec
      }
      const { items, removed, errors: mErr } = mergeItems(b.items, itemIn, b.test.state)
      if (mErr.length) return `Not saved: ${mErr.join('; ')}.`
      const q = hydroQuestions(b.test, items, { dateGiven: !b.isNew || patch.test_date !== undefined })
      const full = canReadConstruction(who(ctx))
      const summary = {
        will: b.isNew ? 'start a new DRAFT hydro test' : `update the DRAFT hydro test ${b.test.id}`,
        form: `${stateInfo(b.test.state).label}: ${stateInfo(b.test.state).form}`,
        report: headerView(b.test), job: b.job ? jobLine(b.job, full) : 'none',
        items: items.map(itemView), ...(removed.length ? { taking_off: removed.map(i => itemView(i)) } : {}),
        still_needed_for_finish: q.needed, form_blanks: q.form_asks, on_the_page: q.on_the_page,
      }

      if (input.confirm !== true) {
        return `READY (needs confirmation): ${summary.will} for ${testTitle(b.test)}. Show the person a short preview (the report boxes, each sump / bucket with its readings and pass/fail) and ask them to confirm. Only after they say yes, call save_hydro_test again with the same details and confirm:true.${q.needed.length ? ` Finish will still refuse until these are filled: ${q.needed.join('; ')}. Ask for them first unless the person wants to save what they have.` : ''}\n${out(summary)}`
      }

      const saved = b.isNew ? await createDraft(ctx, b.test, items) : await updateDraft(ctx, b, items, removed)
      if (typeof saved !== 'string' || !UUID.test(saved)) return `Not saved: ${saved}`
      if (!ctx.cards.some(c => c.kind === 'open' && c.href === testHref(saved)))
        ctx.cards.push({ kind: 'open', label: `Hydro test draft: ${testTitle(b.test)} (${b.test.test_date})`, href: testHref(saved), note: 'Sign and press Finish there' })
      return `Done: ${b.isNew ? 'started' : 'updated'} the DRAFT hydro test for ${testTitle(b.test)} (${b.test.test_date}), ${items.length} sump${items.length === 1 ? '' : 's'} / bucket${items.length === 1 ? '' : 's'}${removed.length ? `, ${removed.length} taken off` : ''}. It is NOT signed, finished or emailed. An Open button for it is under your answer: tell the person to open it, check it, sign at the bottom and press Finish there.${q.needed.length ? ` Finish will still ask for: ${q.needed.join('; ')}.` : ''}\n${out({ test_id: saved, link: testHref(saved) })}`
    },
  },
]

/** Header columns written for a new draft: the report boxes plus who, where and which form. Never a signature or a status other than draft. */
function headerColumns(t: TestRow): Record<string, unknown> {
  const row: Record<string, unknown> = { company_id: t.company_id, job_id: t.job_id, site_id: t.site_id, state: t.state, sump_test_kind: t.sump_test_kind ?? 'full', status: 'draft', created_by: t.created_by }
  for (const f of HYDRO_HEADER_FIELDS) row[f] = t[f]
  return row
}

async function createDraft(ctx: AssistantCtx, t: TestRow, items: DraftItem[]): Promise<string> {
  const { data, error } = await ctx.admin.from('con_containment_tests').insert({ ...headerColumns(t), company_id: ctx.companyId, created_by: ctx.userId }).select('id').single()
  if (error || !data) return error?.message ?? 'the test could not be started'
  if (items.length) {
    const { error: e2 } = await ctx.admin.from('con_containment_test_items').insert(items.map((i, k) => ({ ...itemColumns(i), sort_order: k + 1, company_id: ctx.companyId, test_id: data.id })))
    if (e2) {
      // Do not leave a half-made draft behind: take back the test row this call just made.
      await ctx.admin.from('con_containment_tests').delete().eq('id', data.id).eq('company_id', ctx.companyId).eq('status', 'draft')
      return e2.message
    }
  }
  return data.id as string
}

async function updateDraft(ctx: AssistantCtx, b: Base, items: DraftItem[], removed: DraftItem[]): Promise<string> {
  const a = ctx.admin, t = b.test, before = b.before!
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const f of [...HYDRO_HEADER_FIELDS, 'job_id', 'state'] as const) if (t[f] !== before[f]) patch[f] = t[f]
  // Only while it is still a draft: someone may have pressed Finish on the page since the preview.
  const { data: upd, error } = await a.from('con_containment_tests').update(patch).eq('id', t.id).eq('company_id', ctx.companyId).eq('status', 'draft').select('id')
  if (error) return error.message
  if (!upd?.length) return 'the test is no longer a draft (it was finished on the test page). Nothing was changed.'
  const now = new Date().toISOString()
  const beforeItems = new Map(b.items.map(i => [i.id, i]))
  for (const i of items) {
    if (i.id) {
      const ch = itemChanges(beforeItems.get(i.id)!, i)
      if (Object.keys(ch).length) { const { error: e } = await a.from('con_containment_test_items').update({ ...ch, updated_at: now }).eq('id', i.id).eq('test_id', t.id).eq('company_id', ctx.companyId); if (e) return e.message }
    } else {
      const { error: e } = await a.from('con_containment_test_items').insert({ ...itemColumns(i), company_id: ctx.companyId, test_id: t.id }); if (e) return e.message
    }
  }
  for (const r of removed) if (r.id) { const { error: e } = await a.from('con_containment_test_items').delete().eq('id', r.id).eq('test_id', t.id).eq('company_id', ctx.companyId); if (e) return e.message }
  return t.id
}
