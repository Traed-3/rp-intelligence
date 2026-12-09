'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canPostDailyUpdate, canWriteConstruction, DAILY_UPDATE_ACTIVE_STAGES } from '@/lib/construction'
import {
  DAILY_UPDATE_HEADER, MAX_ATTACH_BYTES, MAX_UPDATE_PHOTOS, MAX_UPDATE_SENDS,
  attachmentName, missingForSave, outsideAddresses, parseRecipients, updateBody, updateSubject, type UpdateTech,
} from '@/lib/daily-project-update'
import { sendUpdateEmail } from '@/lib/email'

const BUCKET = 'construction-docs'
const str = (v: FormDataEntryValue | null) => { const s = (v as string | null)?.trim(); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
/** The same spelling lib/job-email-feed.ts uses to tell a re-sent update from a new one. */
const subjectKey = (s: string) => s.replace(/^\s*(?:(?:re|fwd?)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim().toLowerCase()
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map(w => w[0]!.toUpperCase()).join('').slice(0, 4) || null

type Refs = {
  form?: string; about?: string | null; work?: string; still_to_do?: string | null; return_needed?: boolean
  subject?: string; subject_key?: string; emailed_to?: string; emailed_at?: string; email_error?: string | null; email_tries?: number
}
type UpdateRow = {
  id: string; company_id: string; job_id: string; update_number: string | null; work_date: string; work_description: string
  notes: string | null; submitted_by: string | null; source: string; source_refs: Refs | null; updated_at: string
}

/** Signed-in person who may post a daily update; with an id, the update must be one they may touch. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !canPostDailyUpdate(p)) throw new Error('Daily updates are for the construction crews. Ask the office to turn it on for you.')
  let row: UpdateRow | null = null
  if (id) {
    const { data } = await admin.from('con_daily_updates')
      .select('id, company_id, job_id, update_number, work_date, work_description, notes, submitted_by, source, source_refs, updated_at')
      .eq('id', id).eq('company_id', p.company_id).maybeSingle()
    row = data as UpdateRow | null
    if (!row) throw new Error('That update was not found')
    if (!canWriteConstruction(p) && row.submitted_by !== p.id) throw new Error('That update belongs to someone else')
  }
  return { admin, p, row }
}

export type SaveResult = { id?: string; number?: string | null; error?: string }

/** Step 1: the update itself goes on the job. Photos and the email follow, one small request each. */
export async function saveProjectUpdate(formData: FormData): Promise<SaveResult> {
  try {
    const { admin, p } = await me()
    const jobId = str(formData.get('job_id'))
    const work = str(formData.get('work')) ?? ''
    const about = str(formData.get('about'))
    const stillToDo = str(formData.get('still_to_do'))
    const returnNeeded = formData.get('return_needed') === 'yes'
    const names = formData.getAll('tech_name').map(v => String(v ?? '').trim())
    const hours = formData.getAll('tech_hours').map(v => Number(String(v ?? '').trim()))
    const techs: UpdateTech[] = names.map((name, i) => ({ name, hours: Number.isFinite(hours[i]) && hours[i]! > 0 ? Math.min(hours[i]!, 24) : 0 })).filter(t => t.name).slice(0, 20)

    const missing = missingForSave({ jobId, work, techCount: techs.length, returnNeeded, stillToDo })
    if (missing.length) return { error: `${missing.join('. ')}.` }

    // The job has to be the company's; a tech may only post to a job a crew could be on today (the list the form offers).
    const { data: job } = await admin.from('con_jobs').select('id, stage').eq('id', jobId!).eq('company_id', p.company_id).maybeSingle()
    if (!job) return { error: 'That job was not found.' }
    if (!canWriteConstruction(p) && !DAILY_UPDATE_ACTIVE_STAGES.includes(job.stage ?? '')) return { error: 'That job is not active. Ask the office to schedule it.' }

    const workDate = /^\d{4}-\d{2}-\d{2}$/.test(str(formData.get('work_date')) ?? '') ? str(formData.get('work_date'))! : today()
    // The job's Daily Updates tab shows one block of text, so the return trip rides in it.
    const tail = returnNeeded ? `\n\nRETURN TRIP NEEDED: ${stillToDo}` : stillToDo ? `\n\nStill to do: ${stillToDo}` : ''
    const refs: Refs = { form: 'daily_project_update', about, work: work.slice(0, 4000), still_to_do: stillToDo, return_needed: returnNeeded }
    const { data: du, error } = await admin.from('con_daily_updates').insert({
      company_id: p.company_id, job_id: job.id, work_date: workDate,
      work_description: `${work}${tail}`.slice(0, 6000),
      notes: str(formData.get('notes')), submitted_by: p.id, source: 'manual', source_refs: refs,
    }).select('id, update_number').single()
    if (error || !du) return { error: error?.message ?? 'Could not save the update' }

    if (techs.length) {
      const { error: tErr } = await admin.from('con_daily_update_techs').insert(
        techs.map(t => ({ company_id: p.company_id, daily_update_id: du.id, tech_name: t.name, initials: initialsOf(t.name), hours: t.hours })),
      )
      if (tErr) return { id: du.id, number: du.update_number, error: `The update saved, but the crew hours did not: ${tErr.message}` }
    }
    revalidatePath(`/construction/jobs/${job.id}`)
    revalidatePath('/forms/daily-update')
    return { id: du.id, number: du.update_number }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/** Step 2, once per file: a job photo (the browser shrinks it first) or the day's ticket, filed on the job against this update. */
export async function addUpdateFile(id: string, formData: FormData): Promise<{ error?: string }> {
  try {
    const { admin, p, row } = await me(id)
    const f = formData.get('file')
    const kind = formData.get('kind') === 'ticket' ? 'ticket' : 'photo'
    if (!(f instanceof File) || !f.size) return { error: 'No file came through' }
    if (f.size > 12_000_000) return { error: `${f.name} is too large` }
    const { count } = await admin.from('con_documents').select('id', { count: 'exact', head: true }).eq('daily_update_id', id).eq('company_id', p.company_id)
    if ((count ?? 0) >= MAX_UPDATE_PHOTOS + 1) return { error: `An update holds up to ${MAX_UPDATE_PHOTOS} photos` }

    let buf: Buffer = Buffer.from(await f.arrayBuffer())
    let ext = 'jpg'
    let type = 'image/jpeg'
    if (kind === 'ticket' && buf.subarray(0, 5).toString('latin1') === '%PDF-') { ext = 'pdf'; type = 'application/pdf' }
    else {
      // Plain JPEG, turned the right way up, location data stripped.
      const sharp = (await import('sharp')).default
      try { buf = await sharp(buf).rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer() }
      catch { return { error: `${f.name} is not a picture this form can read` } }
    }
    const path = `${p.company_id}/${row!.job_id}/daily/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${kind}.${ext}`
    const { error: upErr } = await admin.storage.from(BUCKET).upload(path, buf, { contentType: type })
    if (upErr) return { error: `Upload failed: ${upErr.message}` }
    const name = f.name.slice(-80) || `${kind}.${ext}`
    const { data: doc, error: dErr } = await admin.from('con_documents').insert({
      company_id: p.company_id, job_id: row!.job_id, daily_update_id: id, file_name: name, original_filename: name, storage_path: path,
      category: kind === 'ticket' ? 'daily_updates' : 'photos', doc_type: kind === 'ticket' ? 'daily_ticket' : 'photo',
      uploaded_by: p.id, review_status: 'filed',
    }).select('id').single()
    if (dErr) return { error: dErr.message }
    if (kind === 'ticket') await admin.from('con_daily_updates').update({ ticket_storage_path: path, ticket_document_id: doc?.id ?? null }).eq('id', id).eq('company_id', p.company_id)
    revalidatePath(`/construction/jobs/${row!.job_id}`)
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

export type SendResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Step 3: email the update, photos attached, to the addresses in the box at the end of the form. */
export async function emailProjectUpdate(id: string, sendTo: string): Promise<SendResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    const { to, bad } = parseRecipients(sendTo)
    if (bad.length) return { ok: false, error: `Not an email address: ${bad.join(', ')}` }
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    // Company mail only, and a handful of sends per update: this form is not a way to mail anyone from the company's address.
    const { data: staff } = await admin.from('profiles').select('email').eq('company_id', p.company_id).eq('is_active', true)
    const outside = outsideAddresses(to, (staff ?? []).map(x => x.email ?? ''))
    if (outside.length) return { ok: false, error: `Updates only go to company email. Take off: ${outside.join(', ')}` }
    const tries = (r.source_refs?.email_tries ?? 0) + 1
    if (tries > MAX_UPDATE_SENDS) return { ok: false, error: 'This update has been emailed as many times as the form allows. Ask the office to forward it.' }
    // Counted before sending, and only if nobody else counted the same try, so two presses cannot both go out past the limit.
    const { data: claimed } = await admin.from('con_daily_updates').update({ source_refs: { ...(r.source_refs ?? {}), email_tries: tries } })
      .eq('id', id).eq('company_id', p.company_id).eq('updated_at', r.updated_at).select('id')
    if (!claimed?.length) return { ok: false, error: 'This update is already being emailed. Give it a moment.' }

    const [{ data: job }, { data: techRows }, { data: docs }] = await Promise.all([
      admin.from('con_jobs').select('site_number, job_number, scope_of_work').eq('id', r.job_id).eq('company_id', p.company_id).maybeSingle(),
      admin.from('con_daily_update_techs').select('tech_name, hours').eq('daily_update_id', id).eq('company_id', p.company_id).order('created_at'),
      admin.from('con_documents').select('storage_path, doc_type, created_at').eq('daily_update_id', id).eq('company_id', p.company_id).order('created_at'),
    ])
    const refs: Refs = { ...(r.source_refs ?? {}), email_tries: tries }
    const files = (docs ?? []) as { storage_path: string; doc_type: string | null }[]
    const attachments: { filename: string; content: Buffer }[] = []
    let bytes = 0, n = 0, leftOff = 0, photoCount = 0, hasTicket = false
    for (const d of files) {
      const isTicket = d.doc_type === 'daily_ticket'
      if (!isTicket) photoCount++
      const { data: blob } = await admin.storage.from(BUCKET).download(d.storage_path)
      if (!blob) { if (!isTicket) leftOff++; continue }
      const content = Buffer.from(await blob.arrayBuffer())
      if (bytes + content.length > MAX_ATTACH_BYTES) { if (!isTicket) leftOff++; continue }
      bytes += content.length
      if (isTicket) hasTicket = true
      const ext = d.storage_path.split('.').pop() ?? 'jpg'
      attachments.push({ filename: attachmentName(job?.site_number ?? null, r.work_date, isTicket ? 'ticket' : 'photo', isTicket ? 0 : ++n, ext), content })
    }

    const subject = updateSubject(job?.site_number ?? null, job?.job_number ?? null, refs.about ?? null)
    const body = updateBody({
      siteNumber: job?.site_number ?? null, jobNumber: job?.job_number ?? null, scope: job?.scope_of_work ?? null,
      about: refs.about ?? null, workDate: r.work_date, work: refs.work ?? r.work_description,
      stillToDo: refs.still_to_do ?? null, returnNeeded: !!refs.return_needed,
      techs: ((techRows ?? []) as { tech_name: string; hours: number | null }[]).map(t => ({ name: t.tech_name, hours: Number(t.hours) || 0 })),
      notes: r.notes, sentBy: p.full_name, updateNumber: r.update_number, photoCount, hasTicket, leftOff,
    })
    const sent = await sendUpdateEmail({ to, subject, body, attachments, replyTo: p.email, headers: { [DAILY_UPDATE_HEADER]: r.update_number ?? id } })
    const stamp: Refs = sent.ok
      ? { ...refs, subject, subject_key: subjectKey(subject), emailed_to: to.join(', '), emailed_at: new Date().toISOString(), email_error: null }
      : { ...refs, subject, subject_key: subjectKey(subject), email_error: sent.error.slice(0, 300) }
    await admin.from('con_daily_updates').update({ source_refs: stamp }).eq('id', id).eq('company_id', p.company_id)
    revalidatePath('/forms/daily-update')
    if (!sent.ok) return { ok: false, error: sent.error }
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
