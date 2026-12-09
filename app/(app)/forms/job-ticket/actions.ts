'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { type CrewLine, type JobTicketRow, MAX_CREW, loadJobTicket, missingForSubmit, seesAllJobTickets, canSignAsManager, fmtDate, crewHours, jobTicketFileName } from '@/lib/job-tickets'
import { renderJobTicketPdf } from '@/lib/job-ticket-pdf'
import { formsCopyFd } from '@/lib/forms-copy'
import { sendDocumentEmail } from '@/lib/email'

const TABLE = 'job_tickets'
const str = (v: FormDataEntryValue | null) => { const s = (v as string | null)?.trim(); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const isSig = (v: string) => v.startsWith('data:image/png;base64,') && v.length <= 400_000

/** Signed-in person with Forms access (or a manager). Techs only touch their own tickets; managers see all. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !(canEditFieldSurveys(p) || canSignAsManager(p))) throw new Error('No access to Forms')
  let row: JobTicketRow | null = null
  if (id) {
    row = await loadJobTicket(admin, id, p.company_id)
    if (!row) throw new Error('Ticket not found')
    if (!seesAllJobTickets(p) && row.created_by !== p.id) throw new Error('That ticket belongs to someone else')
  }
  return { admin, p, row }
}
const touch = (id?: string) => { revalidatePath('/forms/job-ticket'); if (id) revalidatePath(`/forms/job-ticket/${id}`) }
const now = () => new Date().toISOString()

export async function createJobTicket(): Promise<void> {
  const { admin, p } = await me()
  const { data, error } = await admin.from(TABLE).insert({
    company_id: p.company_id, ticket_date: today(), tech_name: p.full_name, created_by: p.id,
    crew: p.full_name ? [{ name: p.full_name, hours: null }] : [],
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the ticket')
  touch()
  redirect(`/forms/job-ticket/${data.id}`)
}

export type SaveResult = { ok: boolean; missing?: string[]; error?: string; submitted?: boolean }

/** Save the ticket. The "Send for manager signature" button posts the same form with intent=submit. */
export async function saveJobTicket(id: string, _prev: SaveResult | null, formData: FormData): Promise<SaveResult> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { ok: false, error: 'This ticket was sent for signature. Reopen it to make changes.' }
    const crew: CrewLine[] = []
    for (let i = 0; i < MAX_CREW; i++) {
      const name = str(formData.get(`crew_name_${i}`))
      const h = Number(str(formData.get(`crew_hours_${i}`)))
      if (name) crew.push({ name: name.slice(0, 80), hours: Number.isFinite(h) && h > 0 && h <= 24 ? Math.round(h * 4) / 4 : null })
    }
    const pickKind = str(formData.get('pick_kind'))
    const pickId = str(formData.get('pick_id'))
    let jobLabel = str(formData.get('job_label'))
    let customer = str(formData.get('customer'))
    let location = str(formData.get('location'))
    let woNumber = str(formData.get('work_order_number'))
    let validJob: string | null = null
    let validWo: string | null = null
    // Only ids that really belong to this company are kept; the typed fields win over what the record says.
    if (pickId && pickKind === 'job') {
      const { data: j } = await admin.from('con_jobs').select('id, job_number, site_number, gas_brand, facility_address, work_order_number').eq('id', pickId).eq('company_id', p.company_id).maybeSingle()
      if (j) {
        validJob = j.id
        jobLabel = jobLabel ?? (j.job_number || j.site_number || null)
        customer = customer ?? (j.gas_brand ?? null)
        location = location ?? (j.facility_address ?? null)
        woNumber = woNumber ?? (j.work_order_number ?? null)
      }
    } else if (pickId && pickKind === 'wo') {
      const { data: w } = await admin.from('svc_work_orders').select('id, portal_wo_number, site_number, client_name, site_address, site_city').eq('id', pickId).eq('company_id', p.company_id).maybeSingle()
      if (w) {
        validWo = w.id
        jobLabel = jobLabel ?? (w.site_number ?? null)
        customer = customer ?? (w.client_name ?? null)
        location = location ?? ([w.site_address, w.site_city].filter(Boolean).join(', ') || null)
        woNumber = woNumber ?? (w.portal_wo_number ?? null)
      }
    }
    const patch = {
      ticket_date: str(formData.get('ticket_date')) ?? row!.ticket_date,
      job_id: validJob, work_order_id: validWo, work_order_number: woNumber, job_label: jobLabel, customer, location,
      work_performed: str(formData.get('work_performed')), crew,
      materials: str(formData.get('materials')), notes: str(formData.get('notes')),
      tech_name: str(formData.get('tech_name')), updated_at: now(),
    }
    const { error } = await admin.from(TABLE).update(patch).eq('id', id).eq('company_id', p.company_id)
    if (error) return { ok: false, error: error.message }
    if (formData.get('intent') === 'submit') {
      const missing = missingForSubmit({ ...row!, ...patch })
      if (missing.length) { touch(id); return { ok: false, missing } }
      const { error: e2 } = await admin.from(TABLE).update({ status: 'submitted', submitted_at: now() }).eq('id', id).eq('company_id', p.company_id)
      if (e2) return { ok: false, error: e2.message }
      touch(id)
      return { ok: true, submitted: true }
    }
    touch(id)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The tech signs on the phone screen while the ticket is a draft. null clears it to re-sign. */
export async function saveTechSignature(id: string, dataUrl: string | null): Promise<{ error?: string }> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { error: 'This ticket was sent for signature. Reopen it to re-sign.' }
    if (dataUrl && !isSig(dataUrl)) return { error: 'Signature image is not valid' }
    await admin.from(TABLE).update({ tech_signature: dataUrl, tech_signed_at: dataUrl ? now() : null, updated_at: now() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return {}
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

/**
 * The manager signs once the tech has sent the ticket. A manager signed in on their own phone signs as themself;
 * on the tech's phone the manager types their name and title.
 */
export async function saveManagerSignature(id: string, dataUrl: string, name?: string, title?: string): Promise<{ error?: string }> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'submitted') return { error: row!.status === 'signed' ? 'The manager already signed this ticket.' : 'The tech has to sign and send the ticket first.' }
    if (!isSig(dataUrl)) return { error: 'Signature image is not valid' }
    const asSelf = canSignAsManager(p) && row!.created_by !== p.id
    const managerName = asSelf ? (p.full_name ?? name ?? null) : (name?.trim() || null)
    if (!managerName) return { error: 'Enter the manager’s name.' }
    await admin.from(TABLE).update({
      manager_signature: dataUrl, manager_signed_at: now(), manager_name: managerName.slice(0, 80),
      manager_title: title?.trim().slice(0, 80) || (asSelf ? 'Manager' : null),
      manager_profile_id: asSelf ? p.id : null, status: 'signed', updated_at: now(),
    }).eq('id', id).eq('company_id', p.company_id)
    // Signed = finished: a copy of the PDF goes to the Construction Department mailbox. It never blocks signing.
    const copy = formsCopyFd()
    if (copy) await emailJobTicket(id, null, copy).catch(() => null)
    touch(id)
    return {}
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

/** Back to draft so it can be changed. Clears the manager's signature, since what they signed may change. */
export async function reopenJobTicket(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from(TABLE).update({
    status: 'draft', submitted_at: null, manager_signature: null, manager_signed_at: null, manager_name: null, manager_title: null, manager_profile_id: null, updated_at: now(),
  }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export type EmailResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Email the PDF to the addresses typed in the box. Nothing is sent unless someone types an address and presses the button. */
export async function emailJobTicket(id: string, _prev: EmailResult | null, formData: FormData): Promise<EmailResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    const to = (str(formData.get('send_to')) ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    const pdf = await renderJobTicketPdf(r)
    const hours = crewHours(r)
    const subject = `Job Ticket - ${r.job_label ?? 'Job'}${r.work_order_number ? ` - ${r.work_order_number}` : ''} - ${fmtDate(r.ticket_date)}${r.status === 'signed' ? '' : ' - NOT SIGNED BY MANAGER'}`
    const body = [
      `Attached is the job ticket for ${r.job_label ?? 'the job'}${r.customer ? ` (${r.customer})` : ''}, ${fmtDate(r.ticket_date)}.`,
      `Tech: ${r.tech_name ?? '-'}${hours ? ` · ${hours} man-hours` : ''}.`,
      r.status === 'signed' ? `Signed by ${r.manager_name}${r.manager_title ? `, ${r.manager_title}` : ''}.` : 'The manager has not signed yet.',
    ].join('\n')
    const sent = await sendDocumentEmail({ to, subject, body, attachment: { filename: jobTicketFileName(r), content: pdf }, replyTo: p.email })
    if (!sent.ok) return { ok: false, error: sent.error }
    await admin.from(TABLE).update({ emailed_to: to.join(', '), emailed_at: now() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Only a draft can be thrown away. */
export async function deleteJobTicket(id: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('Reopen the ticket before deleting it')
  await admin.from(TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect('/forms/job-ticket')
}
