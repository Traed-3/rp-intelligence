'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys, surveyOwnOnly } from '@/lib/field-surveys'
import { type TestState, type ItemKind, detectState, isBucket, thresholdFor, computeChange, missingForFinish, parseMilitary, militaryInText, TIME_FIELDS, RPS_TEST_EQUIPMENT, RPS_EQUIPMENT_PRECISION, nextDueFrom, testTitle, itemTitle, overallResult, stateInfo, ITEM_TEXT_FIELDS, HEADER_TEXT_FIELDS, ITEM_KINDS, DEFAULT_SEND_TO, type TestRow } from '@/lib/containment-test'
import { loadTestBundle, renderTestPdf, testPdfFileName } from '@/lib/containment-test-pdf'
import { resolveJobSites, fullAddress } from '@/lib/containment-test-sites'
import { sendDocumentEmail } from '@/lib/email'
import { canWriteConstruction } from '@/lib/construction'
import { siteFacility, rememberSiteFacility } from '@/lib/facility-id'

const BUCKET = 'construction-docs'
const str = (v: FormDataEntryValue | null) => { const s = (v as string | null)?.trim(); return s || null }
const oneOf = <T extends string>(v: FormDataEntryValue | null, opts: readonly T[]): T | null => { const s = str(v); return s && (opts as readonly string[]).includes(s) ? (s as T) : null }
const bool = (v: FormDataEntryValue | null) => { const s = str(v); return s === 'yes' ? true : s === 'no' ? false : null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

/** Signed-in tester. Same access as Field Surveys; the locked-down field_surveyor role only touches tests it started. */
async function me(testId?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, phone, email').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No field test access')
  if (testId) {
    const { data: own } = await admin.from('con_containment_tests').select('created_by, status').eq('id', testId).eq('company_id', p.company_id).maybeSingle()
    if (!own) throw new Error('Test not found')
    if (surveyOwnOnly(p.role) && own.created_by !== p.id) throw new Error('That test belongs to someone else')
  }
  return { admin, p }
}
const touch = (id?: string) => { revalidatePath('/construction/surveys/tests'); if (id) revalidatePath(`/construction/surveys/tests/${id}`) }
async function assertDraft(admin: ReturnType<typeof createAdminClient>, id: string) {
  const { data } = await admin.from('con_containment_tests').select('status').eq('id', id).single()
  if (data?.status !== 'draft') throw new Error('This test is finished. Reopen it to make changes.')
}

/** New test: pick the job (or type the site). The site's state picks the form; facility ID + owner carry over from the last test at that site. */
export async function createTest(formData: FormData): Promise<void> {
  const { admin, p } = await me()
  let jobId = str(formData.get('job_id'))
  let siteNumber = str(formData.get('site_number')), facilityName = str(formData.get('facility_name')), address = str(formData.get('address'))
  let city: string | null = null, zip: string | null = null, siteState: string | null = null, siteId: string | null = null
  let typedAddress = false   // the tech typed an address other than the site's: never save a look-up from it onto the site
  if (jobId) {
    const { data: j } = await admin.from('con_jobs').select('id, site_id, site_number, gas_brand, facility_address').eq('id', jobId).eq('company_id', p.company_id).maybeSingle()
    const r = j ? (await resolveJobSites(admin, p.company_id, [j])).get(j.id) : null
    if (r) {
      // The form shows the job's address on one line; when it was left as filled, keep the site's street / city / zip apart.
      const same = (a: string | null, b: string) => !!a && a.replace(/[\s,]+/g, ' ').trim().toLowerCase() === b.replace(/[\s,]+/g, ' ').trim().toLowerCase()
      if (same(address, fullAddress(r))) address = null
      siteId = r.site_id
      siteNumber = siteNumber ?? r.site_number; facilityName = facilityName ?? r.facility_name
      if (address) { siteState = r.state; typedAddress = true }   // typed a different address: keep it whole, the site's state still helps pick the form
      else { address = r.address; city = r.city; zip = r.zip; siteState = r.state }
    } else jobId = null   // not this company's job
  } else if (siteNumber) {
    const { data: site } = await admin.from('con_sites').select('id, address, city, state, zip, store_brand').eq('company_id', p.company_id).ilike('site_number', siteNumber).maybeSingle()
    if (site) { typedAddress = !!address && address.trim().toLowerCase() !== (site.address ?? '').trim().toLowerCase(); siteId = site.id; address = address ?? site.address; city = site.city; zip = site.zip; siteState = site.state; facilityName = facilityName ?? site.store_brand }
  }
  // The site's address picks the form (Maryland → MDE, any other state → RPS hydro form); the tech can force either.
  const picked = oneOf(formData.get('state'), ['MD', 'OTHER'] as const)
  const detected = detectState({ state: siteState, address: [address, city, siteState, zip].filter(Boolean).join(', '), zip })
  const state: TestState | null = picked === 'MD' ? 'MD' : picked === 'OTHER' ? (detected && detected !== 'MD' ? detected : 'XX') : detected
  if (!state) throw new Error('Could not tell the state from the address. Pick the form: Maryland (MDE) or any other state (RPS hydro form).')

  // Carry the facility ID, owner and contact from the last test at this site.
  let prior: Partial<TestRow> = {}
  if (siteNumber) {
    let q = admin.from('con_containment_tests').select('facility_id, county, owner_name, owner_address, owner_city, owner_state, owner_zip, owner_phone, facility_contact, contact_phone').eq('company_id', p.company_id).eq('site_number', siteNumber)
    if (surveyOwnOnly(p.role)) q = q.eq('created_by', p.id)   // the locked-down role only sees its own tests
    const { data } = await q.order('test_date', { ascending: false }).limit(1).maybeSingle()
    if (data) prior = data as Partial<TestRow>
  }
  // No facility ID / phone from an earlier test: the site's own (state facility ID from VA DEQ / MDE / WVDEP, the store's
  // phone), else the facility ID looked up by address. A look-up is only kept on the site when it used the site's own address.
  if (!prior.facility_id || !prior.county || !prior.contact_phone || !prior.facility_contact) {
    const f = await siteFacility(admin, p.company_id, { id: siteId, address, city, zip, state }, { save: !typedAddress })
    prior = { ...prior, facility_id: prior.facility_id || f.facility_id, county: prior.county || f.county, contact_phone: prior.contact_phone || f.phone, facility_contact: prior.facility_contact || f.contact }
  }
  const { data: lastMine } = await admin.from('con_containment_tests').select('tester_cert, tester_cert_type, test_equipment, equipment_precision').eq('company_id', p.company_id).eq('created_by', p.id).eq('state', state).order('created_at', { ascending: false }).limit(1).maybeSingle()

  const { data, error } = await admin.from('con_containment_tests').insert({
    company_id: p.company_id, job_id: jobId, site_id: siteId, state, site_number: siteNumber, facility_name: facilityName, address, city, zip,
    ...prior, test_date: str(formData.get('test_date')) ?? today(),
    tester_name: p.full_name, tester_phone: p.phone, tester_email: p.email,
    tester_cert: lastMine?.tester_cert ?? null, tester_cert_type: lastMine?.tester_cert_type ?? (state === 'MD' ? 'mde_tech' : null),
    // RPS's own hydro form: HYDRO / tape measure to 1/16" unless this tester has written something else before.
    test_equipment: lastMine?.test_equipment ?? (state === 'MD' ? null : RPS_TEST_EQUIPMENT),
    equipment_precision: lastMine?.equipment_precision ?? (state === 'MD' ? null : RPS_EQUIPMENT_PRECISION),
    method_by: 'industry', reason: 'routine', created_by: p.id,
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'could not start the test')
  const kind = oneOf(formData.get('kind'), ITEM_KINDS.map(k => k.value)) ?? 'udc'
  await insertItem(admin, p.company_id, data.id, state, kind, str(formData.get('label')), 1)
  touch(data.id)
  redirect(`/construction/surveys/tests/${data.id}`)
}

async function insertItem(admin: ReturnType<typeof createAdminClient>, companyId: string, testId: string, state: TestState, kind: ItemKind, label: string | null, sort: number) {
  const bucket = isBucket(kind)
  const { error } = await admin.from('con_containment_test_items').insert({
    company_id: companyId, test_id: testId, sort_order: sort, kind, label, method: 'hydrostatic',
    construction: 'sw', install_type: bucket ? 'direct' : null, material: bucket ? null : (kind === 'udc' ? 'plastic' : null),
    threshold: thresholdFor(state, kind, 'hydrostatic'), wait_minutes: bucket ? null : '15', sensor_restored: null, riser_cap: bucket ? 'na' : null, drain_valve: bucket ? 'no' : null,
  })
  if (error) throw new Error(error.message)
}

export async function saveTestHeader(id: string, formData: FormData): Promise<void> {
  const { admin, p } = await me(id)
  await assertDraft(admin, id)
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const f of HEADER_TEXT_FIELDS) if (formData.has(f)) patch[f] = str(formData.get(f))
  const form = oneOf(formData.get('state'), ['MD', 'OTHER'] as const)
  if (form) {
    const { data: cur } = await admin.from('con_containment_tests').select('state, address, city, zip').eq('id', id).single()
    const address = formData.has('address') ? str(formData.get('address')) : cur?.address, city = formData.has('city') ? str(formData.get('city')) : cur?.city, zip = formData.has('zip') ? str(formData.get('zip')) : cur?.zip
    const detected = detectState({ address: [address, city, zip].filter(Boolean).join(', '), zip })
    if (form === 'MD') patch.state = 'MD'
    else patch.state = detected && detected !== 'MD' ? detected : cur?.state && cur.state !== 'MD' ? cur.state : 'XX'
  }
  const kind = oneOf(formData.get('sump_test_kind'), ['full', 'low_level'] as const); if (kind) patch.sump_test_kind = kind
  if (formData.has('job_id')) {
    const jobId = str(formData.get('job_id'))
    if (jobId) { const { data: j } = await admin.from('con_jobs').select('id').eq('id', jobId).eq('company_id', p.company_id).maybeSingle(); if (!j) throw new Error('Job not found') }
    patch.job_id = jobId
  }
  if (!patch.test_date) delete patch.test_date
  const { data: saved, error } = await admin.from('con_containment_tests').update(patch).eq('id', id).eq('company_id', p.company_id).select('site_id, facility_id, contact_phone, facility_contact').maybeSingle()
  if (error) throw new Error(error.message)
  // A facility ID or store phone typed here by the construction office sticks to the site (only where the site had none), so
  // the next test there fills it in. A tech's typing stays on this report: sites are the office's to change.
  const typed = (k: 'facility_id' | 'contact_phone' | 'facility_contact') => typeof patch[k] === 'string' ? saved?.[k] ?? null : null
  if (saved && canWriteConstruction(p) && (typed('facility_id') || typed('contact_phone') || typed('facility_contact')))
    await rememberSiteFacility(admin, p.company_id, saved.site_id, typed('facility_id'), typed('contact_phone'), typed('facility_contact'))
  touch(id)
}

export async function addTestItem(testId: string, formData: FormData): Promise<void> {
  const { admin, p } = await me(testId)
  await assertDraft(admin, testId)
  const { data: t } = await admin.from('con_containment_tests').select('state').eq('id', testId).single()
  const { count } = await admin.from('con_containment_test_items').select('id', { count: 'exact', head: true }).eq('test_id', testId)
  const kind = oneOf(formData.get('kind'), ITEM_KINDS.map(k => k.value)) ?? 'udc'
  await insertItem(admin, p.company_id, testId, (t?.state ?? 'VA') as TestState, kind, str(formData.get('label')), (count ?? 0) + 1)
  touch(testId)
}

/** One bucket/sump card posts at once. Change in reading is worked out when both readings are numbers and the tech left it blank. */
export async function saveTestItem(testId: string, itemId: string, formData: FormData): Promise<void> {
  const { admin, p } = await me(testId)
  await assertDraft(admin, testId)
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const f of ITEM_TEXT_FIELDS) if (formData.has(f)) patch[f] = str(formData.get(f))
  // RP uses military time only: "1:05 PM" and "1305" are saved as 13:05; something that is not a time is refused.
  for (const f of TIME_FIELDS) {
    if (!(f in patch)) continue
    const t = parseMilitary(patch[f] as string | null)
    if (t === undefined) throw new Error(`"${patch[f]}" is not a time. Write it in military time, like 13:00.`)
    patch[f] = t
  }
  if ('failure_reported_at' in patch) patch.failure_reported_at = militaryInText(patch.failure_reported_at as string | null)
  const kind = oneOf(formData.get('kind'), ITEM_KINDS.map(k => k.value)); if (kind) patch.kind = kind
  patch.construction = oneOf(formData.get('construction'), ['sw', 'dw'] as const)
  patch.install_type = oneOf(formData.get('install_type'), ['direct', 'direct_liner', 'sump'] as const)
  patch.material = oneOf(formData.get('material'), ['frp', 'plastic'] as const)
  patch.method = oneOf(formData.get('method'), ['hydrostatic', 'vacuum', 'pressure', 'other'] as const)
  patch.visual = oneOf(formData.get('visual'), ['pass', 'fail'] as const)
  patch.result = oneOf(formData.get('result'), ['pass', 'fail'] as const)
  for (const f of ['riser_cap', 'drain_valve', 'sensor_restored', 'sensor_shutoff'] as const) patch[f] = oneOf(formData.get(f), ['yes', 'no', 'na'] as const)
  for (const f of ['debris_removed', 'installed_after_2008', 'sensor_low', 'sensor_alarmed'] as const) patch[f] = bool(formData.get(f))
  if (!patch.level_change) patch.level_change = computeChange(patch.start_reading as string | null, patch.end_reading as string | null)
  const { error } = await admin.from('con_containment_test_items').update(patch).eq('id', itemId).eq('test_id', testId).eq('company_id', p.company_id)
  if (error) throw new Error(error.message)
  await admin.from('con_containment_tests').update({ updated_at: new Date().toISOString() }).eq('id', testId)
  touch(testId)
}

export async function deleteTestItem(testId: string, itemId: string): Promise<void> {
  const { admin, p } = await me(testId)
  await assertDraft(admin, testId)
  await admin.from('con_containment_test_items').delete().eq('id', itemId).eq('test_id', testId).eq('company_id', p.company_id)
  touch(testId)
}

/** The tester signs on the phone screen; the PNG (data URL) prints on the form's signature line. */
export async function saveSignature(testId: string, dataUrl: string | null): Promise<void> {
  const { admin, p } = await me(testId)
  await assertDraft(admin, testId)
  if (dataUrl && (!dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > 400_000)) throw new Error('Signature image is not valid')
  await admin.from('con_containment_tests').update({ signature: dataUrl, signed_at: dataUrl ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', testId).eq('company_id', p.company_id)
  touch(testId)
}

export type FinishResult = { ok: boolean; missing?: string[]; emailed?: string[]; emailError?: string; error?: string }

/**
 * Finish: check the state form's required boxes, render the PDF on the state's form, file it on the job (Closeout →
 * Testing Form), mark the test complete, and email the PDF to the addresses on the finish box.
 */
export async function finishTest(id: string, _prev: FinishResult | null, formData: FormData): Promise<FinishResult> {
  try {
    const { admin, p } = await me(id)
    const bundle = await loadTestBundle(admin, id, p.company_id)
    if (!bundle) return { ok: false, error: 'Test not found' }
    const missing = missingForFinish(bundle.test, bundle.items)
    if (missing.length) return { ok: false, missing }
    if (!bundle.test.next_due) {
      bundle.test.next_due = nextDueFrom(bundle.test.test_date, bundle.test.state, bundle.items.some(i => isBucket(i.kind)))
      await admin.from('con_containment_tests').update({ next_due: bundle.test.next_due }).eq('id', id)
    }
    const pdf = await renderTestPdf(bundle)
    const fileName = testPdfFileName(bundle.test)
    const path = `${p.company_id}/containment-tests/${id}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error: upErr } = await admin.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf', upsert: true })
    if (upErr) return { ok: false, error: upErr.message }
    // A re-finish (after Reopen) replaces the earlier PDF on the job instead of stacking copies.
    if (bundle.test.pdf_document_id) await admin.from('con_documents').delete().eq('id', bundle.test.pdf_document_id).eq('company_id', p.company_id)
    if (bundle.test.pdf_path) await admin.storage.from(BUCKET).remove([bundle.test.pdf_path])
    let docId: string | null = null
    const { data: ownJob } = bundle.test.job_id ? await admin.from('con_jobs').select('id').eq('id', bundle.test.job_id).eq('company_id', p.company_id).maybeSingle() : { data: null }
    if (ownJob) {
      const { data: doc } = await admin.from('con_documents').insert({
        company_id: p.company_id, job_id: bundle.test.job_id, file_name: fileName, original_filename: fileName, storage_path: path,
        category: 'closeout', doc_type: 'testing_form', review_status: 'filed', uploaded_by: p.id, imported_by: 'containment_test', imported_at: new Date().toISOString(),
      }).select('id').single()
      docId = doc?.id ?? null
    }
    await admin.from('con_containment_tests').update({ status: 'complete', pdf_document_id: docId, pdf_path: path, updated_at: new Date().toISOString() }).eq('id', id)

    const to = (str(formData.get('send_to')) ?? DEFAULT_SEND_TO).split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    let emailed: string[] = [], emailError: string | undefined
    if (to.length) {
      const t = bundle.test, info = stateInfo(t.state), result = overallResult(bundle.items)
      const subject = `${t.site_number ?? testTitle(t)} ${t.state === 'MD' ? `${info.agency} Containment Test` : 'Hydro Test Report'} - ${bundle.items.map(itemTitle).join(', ').slice(0, 120)} - ${t.test_date}`
      const body = [
        `Attached is the ${t.state === 'MD' ? `${info.agency} test report` : 'hydro test report'} for ${testTitle(t)}${t.address ? `, ${t.address}` : ''}.`,
        '',
        ...bundle.items.map(i => `${itemTitle(i)}: ${i.result === 'pass' ? 'PASS' : i.result === 'fail' ? 'FAIL' : '—'}${i.level_change ? ` (change ${i.level_change})` : ''}`),
        '',
        `Tested ${t.test_date} by ${t.tester_name ?? 'tech'}.${result === 'fail' ? (t.state === 'MD' ? ' A failure must be reported to MDE within 2 hours.' : ' A failed sump or bucket must be repaired or replaced and retested.') : ''}`,
      ].join('\n')
      const sent = await sendDocumentEmail({ to, subject, body, attachment: { filename: fileName, content: pdf }, replyTo: t.tester_email })
      if (sent.ok) { emailed = to; await admin.from('con_containment_tests').update({ status: 'sent', sent_to: to.join(', '), sent_at: new Date().toISOString() }).eq('id', id) }
      else emailError = sent.error
    }
    touch(id)
    if (bundle.test.job_id) revalidatePath(`/construction/jobs/${bundle.test.job_id}`)
    return { ok: true, emailed, emailError }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function reopenTest(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from('con_containment_tests').update({ status: 'draft', updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export async function deleteTest(id: string): Promise<void> {
  const { admin, p } = await me(id)
  const { data } = await admin.from('con_containment_tests').select('status, pdf_path, pdf_document_id').eq('id', id).single()
  if (data?.status !== 'draft') throw new Error('Reopen a finished test before deleting it')
  await admin.from('con_containment_tests').delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect('/construction/surveys/tests')
}

