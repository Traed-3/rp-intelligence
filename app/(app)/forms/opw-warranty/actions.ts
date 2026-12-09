'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import { type OpwWarrantyRow, CHECK_LISTS, OPW, RPS_CONTRACTOR, cleanAnswers, cleanChecks, cleanTfa, missingForFinish, sectionsUsed, storeLine, fmtDate, opwWarrantyFileName } from '@/lib/opw-warranty'
import { loadOpwWarranty, renderOpwWarrantyPdf } from '@/lib/opw-warranty-pdf'
import { siteByNumber } from '@/lib/form-sites'
import { formsCopyFd } from '@/lib/forms-copy'
import { sendDocumentEmail } from '@/lib/email'

const TABLE = 'opw_warranty_forms'
const BASE = '/forms/opw-warranty'
const str = (v: FormDataEntryValue | null, max = 200) => { const s = (v as string | null)?.trim().slice(0, max); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const isDay = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
const LOCKED = 'This registration is finished. Reopen it to make changes.'
/** What a new registration carries over from the last one: the Contractor block and the distributor. */
const CARRY = 'contractor_name, contractor_address, contractor_city, contractor_email, contractor_fax, contractor_phone, cert_expiration, distributor'

/** Signed-in person with Forms access. Techs only touch registrations they started; the construction office roles see all. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No access to Forms')
  let row: OpwWarrantyRow | null = null
  if (id) {
    row = await loadOpwWarranty(admin, id, p.company_id)
    if (!row) throw new Error('Registration not found')
    if (!canReadConstruction(p) && row.created_by !== p.id) throw new Error('That registration belongs to someone else')
  }
  return { admin, p, row }
}
const touch = (id?: string) => { revalidatePath(BASE); if (id) revalidatePath(`${BASE}/${id}`) }

/**
 * New registration, started on a site number. The Contractor block and the distributor come from this person's last
 * registration, else the company's last one, else the office address; the answers always start blank.
 */
export async function createWarranty(formData: FormData): Promise<void> {
  const { admin, p } = await me()
  const site = str(formData.get('site_number'), 40)
  const hit = await siteByNumber(admin, p.company_id, site)
  const last = () => admin.from(TABLE).select(CARRY).eq('company_id', p.company_id).order('created_at', { ascending: false }).limit(1)
  const { data: mine } = await last().eq('created_by', p.id).maybeSingle()
  const { data: anyone } = mine ? { data: mine } : await last().maybeSingle()
  const from = (mine ?? anyone) as Partial<OpwWarrantyRow> | null
  const { data, error } = await admin.from(TABLE).insert({
    company_id: p.company_id, created_by: p.id,
    site_number: hit?.site_number ?? site, store_name: hit?.site_name ?? null, site_address: hit?.address ?? null,
    install_date: today(), sign_date: today(), distributor: from?.distributor ?? null,
    contractor_name: from?.contractor_name ?? RPS_CONTRACTOR.name, contractor_address: from?.contractor_address ?? RPS_CONTRACTOR.address,
    contractor_city: from?.contractor_city ?? RPS_CONTRACTOR.city, contractor_phone: from?.contractor_phone ?? RPS_CONTRACTOR.phone,
    contractor_email: from?.contractor_email ?? p.email, contractor_fax: from?.contractor_fax ?? null, cert_expiration: from?.cert_expiration ?? null,
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the registration')
  touch()
  redirect(`${BASE}/${data.id}`)
}

export type SubmitResult = { ok: boolean; saved?: boolean; missing?: string[]; error?: string }

/** Save the whole sheet. The Finish button posts the same form with intent=finish: it saves, then checks nothing needed is left out. */
export async function submitWarranty(id: string, _prev: SubmitResult | null, formData: FormData): Promise<SubmitResult> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { ok: false, error: LOCKED }
    let answers: unknown = {}
    try { answers = JSON.parse(String(formData.get('answers') ?? '{}')) } catch { /* keep none */ }
    const lists = Object.fromEntries(CHECK_LISTS.map(c => [c.key, cleanChecks(c.key, formData.getAll(c.key))])) as Pick<OpwWarrantyRow, 'pipe_sizes' | 'pipe_types' | 'fittings' | 'fuels'>
    const installed = str(formData.get('install_date'), 10), signed = str(formData.get('sign_date'), 10)
    const patch = {
      site_number: str(formData.get('site_number'), 40), store_name: str(formData.get('store_name')), site_address: str(formData.get('site_address'), 300),
      install_date: isDay(installed) ? installed! : row!.install_date, distributor: str(formData.get('distributor')),
      contractor_name: str(formData.get('contractor_name')), contractor_address: str(formData.get('contractor_address')), contractor_city: str(formData.get('contractor_city')),
      contractor_email: str(formData.get('contractor_email')), contractor_fax: str(formData.get('contractor_fax'), 40), contractor_phone: str(formData.get('contractor_phone'), 40),
      cert_expiration: str(formData.get('cert_expiration'), 40),
      answers: cleanAnswers(answers), tfa_count: cleanTfa(formData.get('tfa_count')),
      ...lists, pipe_date_code: str(formData.get('pipe_date_code'), 60), fuel_other: lists.fuels.includes('other') ? str(formData.get('fuel_other'), 40) : null,
      sign_date: isDay(signed) ? signed : row!.sign_date,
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
      if (copy) await emailWarranty(id, null, copy).catch(() => null)
    }
    touch(id)
    return { ok: true, saved: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The contractor signs on the phone screen; the PNG (data URL) prints on the sheet's signature line. */
export async function saveSignature(id: string, dataUrl: string | null): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error(LOCKED)
  if (dataUrl && (!dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > 400_000)) throw new Error('Signature image is not valid')
  await admin.from(TABLE).update({ signature: dataUrl, signed_at: dataUrl ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export type EmailResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Email the PDF to the addresses typed in the box. Nothing is sent unless someone types an address and presses the button. */
export async function emailWarranty(id: string, _prev: EmailResult | null, formData: FormData): Promise<EmailResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    if (r.status === 'draft') return { ok: false, error: 'Finish the registration before emailing it.' }
    const to = (str(formData.get('send_to'), 600) ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    const pdf = await renderOpwWarrantyPdf(r)
    const store = storeLine(r) || 'the site'
    const body = [
      `Attached is the OPW FlexWorks warranty registration for ${store}${r.site_address ? `, ${r.site_address}` : ''}, installed ${fmtDate(r.install_date)} by ${r.contractor_name ?? RPS_CONTRACTOR.name}.`,
      '',
      `Sections filled in: ${sectionsUsed(r).join('; ')}.`,
      ...(r.pipe_date_code ? [`Pipe date code: ${r.pipe_date_code}`] : []),
      '', `${OPW.name} asks for this form within ${OPW.days} days of the installation being finished: fax ${OPW.fax} or email ${OPW.email}.`,
    ].join('\n')
    const sent = await sendDocumentEmail({ to, subject: `${store} OPW Warranty Registration`.replace(/\s+/g, ' '), body, attachment: { filename: opwWarrantyFileName(r), content: pdf }, replyTo: p.email })
    if (!sent.ok) return { ok: false, error: sent.error }
    await admin.from(TABLE).update({ emailed_to: to.join(', '), emailed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function reopenWarranty(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from(TABLE).update({ status: 'draft', completed_at: null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

/** Only an unfinished registration can be thrown away. */
export async function deleteWarranty(id: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('Reopen a finished registration before deleting it')
  await admin.from(TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect(BASE)
}
