'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import { type JsaRow, type JsaCrew, MAX_CREW, sheetsFor, sheetsOf, cleanExtra, missingForFinish, requiredPpe, storeLine, fmtDate, jsaFileName } from '@/lib/jsa'
import { loadJsa, renderJsaPdf } from '@/lib/jsa-pdf'
import { siteByNumber } from '@/lib/form-sites'
import { formsCopyFd } from '@/lib/forms-copy'
import { sendDocumentEmail } from '@/lib/email'

const TABLE = 'jsa_forms'
const BASE = '/forms/jsa'
const str = (v: FormDataEntryValue | null, max = 200) => { const s = (v as string | null)?.trim().slice(0, max); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const LOCKED = 'This JSA is finished. Reopen it to make changes.'

/** Signed-in person with Forms access. Techs only touch JSAs they started; the construction office roles see all. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No access to Forms')
  let row: JsaRow | null = null
  if (id) {
    row = await loadJsa(admin, id, p.company_id)
    if (!row) throw new Error('JSA not found')
    if (!canReadConstruction(p) && row.created_by !== p.id) throw new Error('That JSA belongs to someone else')
  }
  return { admin, p, row }
}
const touch = (id?: string) => { revalidatePath(BASE); if (id) revalidatePath(`${BASE}/${id}`) }

/**
 * New JSA. From the list page it starts on a site number. "Same job, new day" on a JSA passes `copy_from`, which
 * carries the site, the sheets picked, the site-specific rows and the notes over; the date is today and nobody has signed.
 */
export async function createJsa(formData: FormData): Promise<void> {
  const { admin, p } = await me()
  const copyId = str(formData.get('copy_from'))
  const from = copyId ? await loadJsa(admin, copyId, p.company_id) : null
  if (from && !canReadConstruction(p) && from.created_by !== p.id) throw new Error('That JSA belongs to someone else')
  const site = from?.site_number ?? str(formData.get('site_number'), 40)
  const hit = from ? null : await siteByNumber(admin, p.company_id, site)
  const templates = from?.templates ?? []
  const { data, error } = await admin.from(TABLE).insert({
    company_id: p.company_id, created_by: p.id,
    site_number: hit?.site_number ?? site, store_name: from?.store_name ?? hit?.site_name ?? null, site_address: from?.site_address ?? hit?.address ?? null,
    jsa_date: today(), prepared_by: p.full_name, work_description: from?.work_description ?? null,
    templates, sheets: sheetsFor(templates), extra: from?.extra ?? [], notes: from?.notes ?? null,
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the JSA')
  touch()
  redirect(`${BASE}/${data.id}`)
}

export type SubmitResult = { ok: boolean; saved?: boolean; missing?: string[]; error?: string }

/** Save the whole sheet. The Finish button posts the same form with intent=finish: it saves, then checks nothing is left out. */
export async function submitJsa(id: string, _prev: SubmitResult | null, formData: FormData): Promise<SubmitResult> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { ok: false, error: LOCKED }
    const sheets = sheetsFor(formData.getAll('templates').map(String))
    let extra: unknown = []
    try { extra = JSON.parse(String(formData.get('extra') ?? '[]')) } catch { /* keep none */ }
    const patch = {
      site_number: str(formData.get('site_number'), 40), store_name: str(formData.get('store_name')), site_address: str(formData.get('site_address'), 300),
      jsa_date: str(formData.get('jsa_date')) ?? row!.jsa_date, prepared_by: str(formData.get('prepared_by')),
      work_description: str(formData.get('work_description'), 500), notes: str(formData.get('notes'), 2000),
      templates: sheets.map(s => s.ref), sheets, extra: cleanExtra(extra),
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
      if (copy) await emailJsa(id, null, copy).catch(() => null)
    }
    touch(id)
    return { ok: true, saved: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** One crew member signs on the phone screen: the name and the PNG (data URL) go on the sign-in list with the time. */
export async function addCrewSignature(id: string, name: string, dataUrl: string): Promise<{ error?: string }> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { error: LOCKED }
    const who = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!who) return { error: 'Type the name of the person signing.' }
    if (!dataUrl?.startsWith('data:image/png;base64,') || dataUrl.length > 400_000) return { error: 'Signature image is not valid' }
    if (row!.crew.length >= MAX_CREW) return { error: `The sign-in list holds ${MAX_CREW} people.` }
    if (row!.crew.some(c => c.name.toLowerCase() === who.toLowerCase())) return { error: `${who} already signed.` }
    const crew: JsaCrew[] = [...row!.crew, { name: who, signature: dataUrl, signed_at: new Date().toISOString() }]
    const { error } = await admin.from(TABLE).update({ crew, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    if (error) return { error: error.message }
    touch(id)
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/** Take one name off the sign-in list (signed on the wrong line, wrong person) while the JSA is still open. */
export async function removeCrewSignature(id: string, signedAt: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error(LOCKED)
  await admin.from(TABLE).update({ crew: row!.crew.filter(c => c.signed_at !== signedAt), updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export type EmailResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Email the PDF to the addresses typed in the box. Nothing is sent unless someone types an address and presses the button. */
export async function emailJsa(id: string, _prev: EmailResult | null, formData: FormData): Promise<EmailResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    if (r.status === 'draft') return { ok: false, error: 'Finish the JSA before emailing it.' }
    const to = (str(formData.get('send_to'), 600) ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    const pdf = await renderJsaPdf(r)
    const store = storeLine(r) || 'the site'
    const sheets = sheetsOf(r), ppe = requiredPpe(sheets, r.extra)
    const body = [
      `Attached is the Job Safety Analysis for ${store}, ${fmtDate(r.jsa_date)}, prepared by ${r.prepared_by ?? 'the crew'}.`,
      '',
      ...(sheets.length ? [`Work covered: ${sheets.map(s => s.title).join(', ')}`] : []),
      ...(r.work_description ? [`Description: ${r.work_description}`] : []),
      ...(ppe.length ? [`Required PPE: ${ppe.join(', ')}`] : []),
      `Signed by: ${r.crew.map(c => c.name).join(', ')}`,
      ...(r.notes ? ['', `Notes: ${r.notes}`] : []),
    ].join('\n')
    const sent = await sendDocumentEmail({ to, subject: `${store} JSA - ${fmtDate(r.jsa_date)}`.replace(/\s+/g, ' '), body, attachment: { filename: jsaFileName(r), content: pdf }, replyTo: p.email })
    if (!sent.ok) return { ok: false, error: sent.error }
    await admin.from(TABLE).update({ emailed_to: to.join(', '), emailed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function reopenJsa(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from(TABLE).update({ status: 'draft', completed_at: null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

/** Only an unfinished JSA can be thrown away. */
export async function deleteJsa(id: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('Reopen a finished JSA before deleting it')
  await admin.from(TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect(BASE)
}
