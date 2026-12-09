'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import { type TwistlokRow, type SumpType, DIMS, RPS_CONTACT, PCI, missingForFinish, dimWarnings, storeLine, showIn, fmtDate, twistlokFileName } from '@/lib/twistlok'
import { loadTwistlok, renderTwistlokPdf } from '@/lib/twistlok-pdf'
import { siteByNumber } from '@/lib/form-sites'
import { formsCopyFd } from '@/lib/forms-copy'
import { sendDocumentEmail } from '@/lib/email'

const TABLE = 'twistlok_surveys'
const BASE = '/forms/twist-lok'
const str = (v: FormDataEntryValue | null, max = 200) => { const s = (v as string | null)?.trim().slice(0, max); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const isSump = (v: unknown): v is SumpType => v === 'fiberglass' || v === 'plastic'

/** Signed-in person with Forms access. Techs only touch surveys they started; the construction office roles see all. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No access to Forms')
  let row: TwistlokRow | null = null
  if (id) {
    row = await loadTwistlok(admin, id, p.company_id)
    if (!row) throw new Error('Survey not found')
    if (!canReadConstruction(p) && row.created_by !== p.id) throw new Error('That survey belongs to someone else')
  }
  return { admin, p, row }
}
const touch = (id?: string) => { revalidatePath(BASE); if (id) revalidatePath(`${BASE}/${id}`) }

/**
 * New survey (one per sump). From the list page it starts on a site number; "Add another sump" on a survey passes
 * `copy_from`, which carries the store, the sump type and the contact block over so only the measurements are new.
 */
export async function createSurvey(formData: FormData): Promise<void> {
  const { admin, p } = await me()
  const copyId = str(formData.get('copy_from'))
  const from = copyId ? await loadTwistlok(admin, copyId, p.company_id) : null
  if (from && !canReadConstruction(p) && from.created_by !== p.id) throw new Error('That survey belongs to someone else')
  const site = from?.site_number ?? str(formData.get('site_number'), 40)
  const hit = from ? null : await siteByNumber(admin, p.company_id, site)
  // The contact block: carried from the survey being copied, else this person's last survey, else the office.
  const { data: last } = from ? { data: from } : await admin.from(TABLE).select('contact_name, contact_address, contact_city, contact_state, contact_zip, contact_phone, contact_email')
    .eq('company_id', p.company_id).eq('created_by', p.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  const { data, error } = await admin.from(TABLE).insert({
    company_id: p.company_id, created_by: p.id,
    site_number: hit?.site_number ?? site, store_name: from?.store_name ?? hit?.site_name ?? null, site_address: from?.site_address ?? hit?.address ?? null,
    sump_type: from?.sump_type ?? null, survey_by: from?.survey_by ?? p.full_name, survey_date: today(),
    contact_name: last?.contact_name ?? p.full_name, contact_address: last?.contact_address ?? RPS_CONTACT.address,
    contact_city: last?.contact_city ?? RPS_CONTACT.city, contact_state: last?.contact_state ?? RPS_CONTACT.state,
    contact_zip: last?.contact_zip ?? RPS_CONTACT.zip, contact_phone: last?.contact_phone ?? RPS_CONTACT.phone, contact_email: last?.contact_email ?? p.email,
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the survey')
  touch()
  redirect(`${BASE}/${data.id}`)
}

export type SubmitResult = { ok: boolean; saved?: boolean; missing?: string[]; error?: string }

/** Save the whole sheet. The Finish button posts the same form with intent=finish: it saves, then checks nothing is left blank. */
export async function submitSurvey(id: string, _prev: SubmitResult | null, formData: FormData): Promise<SubmitResult> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { ok: false, error: 'This survey is finished. Reopen it to make changes.' }
    const sump = formData.get('sump_type')
    const patch = {
      site_number: str(formData.get('site_number'), 40), store_name: str(formData.get('store_name')), site_address: str(formData.get('site_address'), 300),
      sump_id: str(formData.get('sump_id')), sump_type: isSump(sump) ? sump : null,
      ...Object.fromEntries(DIMS.map(d => [d.key, str(formData.get(d.key), 30)])) as Pick<TwistlokRow, typeof DIMS[number]['key']>,
      survey_by: str(formData.get('survey_by')), survey_date: str(formData.get('survey_date')) ?? row!.survey_date, notes: str(formData.get('notes'), 2000),
      contact_name: str(formData.get('contact_name')), contact_address: str(formData.get('contact_address')), contact_city: str(formData.get('contact_city')),
      contact_state: str(formData.get('contact_state'), 20), contact_zip: str(formData.get('contact_zip'), 20),
      contact_phone: str(formData.get('contact_phone'), 40), contact_email: str(formData.get('contact_email')),
      updated_at: new Date().toISOString(),
    }
    const { error } = await admin.from(TABLE).update(patch).eq('id', id).eq('company_id', p.company_id)
    if (error) return { ok: false, error: error.message }
    if (formData.get('intent') === 'finish') {
      const missing = missingForFinish({ ...row!, ...patch })
      if (missing.length) { touch(id); return { ok: false, saved: true, missing } }
      const { error: e2 } = await admin.from(TABLE).update({ status: 'complete', completed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
      if (e2) return { ok: false, error: e2.message }
      // A copy of the finished PDF goes to the Construction Department mailbox. It never blocks finishing.
      const copy = formsCopyFd()
      if (copy) await emailSurvey(id, null, copy).catch(() => null)
    }
    touch(id)
    return { ok: true, saved: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The surveyor signs on the phone screen; the PNG (data URL) prints in the Signature box. */
export async function saveSignature(id: string, dataUrl: string | null): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('This survey is finished. Reopen it to make changes.')
  if (dataUrl && (!dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > 400_000)) throw new Error('Signature image is not valid')
  await admin.from(TABLE).update({ signature: dataUrl, signed_at: dataUrl ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export type EmailResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Email the PDF to the addresses typed in the box. Nothing is sent unless someone types an address and presses the button. */
export async function emailSurvey(id: string, _prev: EmailResult | null, formData: FormData): Promise<EmailResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    if (r.status === 'draft') return { ok: false, error: 'Finish the survey before emailing it.' }
    const to = (str(formData.get('send_to'), 600) ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    const pdf = await renderTwistlokPdf(r)
    const store = storeLine(r) || 'the site'
    const warn = dimWarnings(r)
    const body = [
      `Attached is the Twist-Lok retrofit kit pre-installation survey for ${store}, sump ${r.sump_id ?? ''} (${r.sump_type ?? 'type not marked'}), measured ${fmtDate(r.survey_date)} by ${r.survey_by ?? 'the crew'}.`,
      '',
      ...DIMS.map(d => `${d.letter}  ${d.label}: ${showIn(r[d.key])}`),
      ...(warn.length ? ['', ...warn.map(w => `Check: ${w}`)] : []),
      ...(r.notes ? ['', `Notes: ${r.notes}`] : []),
      '', `${PCI.name} takes this sheet by fax with the purchase order: ${PCI.fax}.`,
    ].join('\n')
    const sent = await sendDocumentEmail({ to, subject: `${store} Twist-Lok Pre-Installation Survey - ${r.sump_id ?? 'sump'}`.replace(/\s+/g, ' '), body, attachment: { filename: twistlokFileName(r), content: pdf }, replyTo: p.email })
    if (!sent.ok) return { ok: false, error: sent.error }
    await admin.from(TABLE).update({ emailed_to: to.join(', '), emailed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function reopenSurvey(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from(TABLE).update({ status: 'draft', completed_at: null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

/** Only an unfinished survey can be thrown away. */
export async function deleteSurvey(id: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('Reopen a finished survey before deleting it')
  await admin.from(TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect(BASE)
}
