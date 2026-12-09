'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import {
  type DroptubeRow, type DroptubeBrand, type DroptubePhoto, CHECKS, OPW_FIELDS, PHOTO_SLOTS, MAX_PER_SLOT, DROPTUBE_BUCKET,
  missingForFinish, droptubeWarnings, ullageGallons, photosIn, storeLine, brandLabel, showIn, showGal, fmtDate, droptubeFileName,
} from '@/lib/droptube'
import { loadDroptube, renderDroptubePdf } from '@/lib/droptube-pdf'
import { siteByNumber } from '@/lib/form-sites'
import { syncInstallChartLink } from '@/lib/tank-chart-sites'
import { formsCopyFd } from '@/lib/forms-copy'
import { sendDocumentEmail } from '@/lib/email'

const TABLE = 'droptube_installs'
const BASE = '/forms/droptube'
const str = (v: FormDataEntryValue | null, max = 200) => { const s = (v as string | null)?.trim().slice(0, max); return s || null }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const isBrand = (v: unknown): v is DroptubeBrand => v === 'opw' || v === 'defender' || v === 'other'

/** Signed-in person with Forms access. Techs only touch installations they started; the construction office roles see all. */
async function me(id?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No access to Forms')
  let row: DroptubeRow | null = null
  if (id) {
    row = await loadDroptube(admin, id, p.company_id)
    if (!row) throw new Error('Installation not found')
    if (!canReadConstruction(p) && row.created_by !== p.id) throw new Error('That installation belongs to someone else')
  }
  return { admin, p, row }
}
const touch = (id?: string) => { revalidatePath(BASE); if (id) revalidatePath(`${BASE}/${id}`) }

/** New installation (one per tank). "Add another tank" passes `copy_from`, which carries the store and the brand over. */
export async function createInstall(formData: FormData): Promise<void> {
  const { admin, p } = await me()
  const copyId = str(formData.get('copy_from'))
  const from = copyId ? await loadDroptube(admin, copyId, p.company_id) : null
  if (from && !canReadConstruction(p) && from.created_by !== p.id) throw new Error('That installation belongs to someone else')
  const site = from?.site_number ?? str(formData.get('site_number'), 40)
  const hit = from ? null : await siteByNumber(admin, p.company_id, site)
  const { data, error } = await admin.from(TABLE).insert({
    company_id: p.company_id, created_by: p.id,
    site_number: hit?.site_number ?? site, store_name: from?.store_name ?? hit?.site_name ?? null, site_address: from?.site_address ?? hit?.address ?? null,
    brand: from?.brand ?? null, model: from?.model ?? null, installed_by: from?.installed_by ?? p.full_name, install_date: today(),
  }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the installation')
  touch()
  redirect(`${BASE}/${data.id}`)
}

export type SubmitResult = { ok: boolean; saved?: boolean; missing?: string[]; error?: string }

/** Save the whole form. The Finish button posts the same form with intent=finish: it saves, then checks nothing is left out. */
export async function submitInstall(id: string, _prev: SubmitResult | null, formData: FormData): Promise<SubmitResult> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { ok: false, error: 'This installation is finished. Reopen it to make changes.' }
    const brand = formData.get('brand')
    const total = str(formData.get('total_gallons'), 30)
    const opw: Record<string, string> = {}
    for (const f of OPW_FIELDS) { const v = str(formData.get(`opw_${f.key}`), 30); if (v) opw[f.key] = v }
    // The tank chart B was read from, when the tech used one from the library (it has to be one of this company's).
    const chartId = str(formData.get('tank_chart_id'), 40)
    const chart = chartId && /^[0-9a-f-]{36}$/i.test(chartId) ? (await admin.from('tank_charts').select('id').eq('id', chartId).eq('company_id', p.company_id).maybeSingle()).data : null
    const patch = {
      tank_chart_id: chart?.id ?? null,
      site_number: str(formData.get('site_number'), 40), store_name: str(formData.get('store_name')), site_address: str(formData.get('site_address'), 300),
      tank_label: str(formData.get('tank_label')), brand: isBrand(brand) ? brand : null, model: str(formData.get('model')),
      install_date: str(formData.get('install_date')) ?? row!.install_date, installed_by: str(formData.get('installed_by')),
      dim_a: str(formData.get('dim_a'), 30), total_gallons: total,
      // The 93% figure is worked out from the total unless the tech typed their own.
      ullage_gallons: str(formData.get('ullage_gallons'), 30) ?? (ullageGallons(total) || null),
      dim_b: str(formData.get('dim_b'), 30),
      checks: Object.fromEntries(CHECKS.map(c => [c.key, formData.get(`check_${c.key}`) === 'on'])),
      opw, notes: str(formData.get('notes'), 2000), updated_at: new Date().toISOString(),
    }
    const { error } = await admin.from(TABLE).update(patch).eq('id', id).eq('company_id', p.company_id)
    if (error) return { ok: false, error: error.message }
    // The chart used here is now one of this site's charts (for this tank), so the next droptube at the site is offered it first.
    await syncInstallChartLink(admin, { companyId: p.company_id, installId: id, chartId: patch.tank_chart_id, site: patch.site_number, tankLabel: patch.tank_label, by: p.id })
    if (formData.get('intent') === 'finish') {
      const missing = missingForFinish({ ...row!, ...patch })
      if (missing.length) { touch(id); return { ok: false, saved: true, missing } }
      const { error: e2 } = await admin.from(TABLE).update({ status: 'complete', completed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
      if (e2) return { ok: false, error: e2.message }
      // A copy of the finished PDF goes to the Construction Department mailbox. It never blocks finishing.
      const copy = formsCopyFd()
      if (copy) await emailInstall(id, null, copy).catch(() => null)
    }
    touch(id)
    return { ok: true, saved: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** A photo for one of the required shots. The browser shrinks it first; here it becomes a plain JPEG with the location data stripped. */
export async function addPhoto(id: string, formData: FormData): Promise<{ error?: string }> {
  try {
    const { admin, p, row } = await me(id)
    if (row!.status !== 'draft') return { error: 'This installation is finished. Reopen it to add photos.' }
    const slot = String(formData.get('slot') ?? '')
    if (!PHOTO_SLOTS.some(s => s.key === slot)) return { error: 'Unknown photo' }
    const f = formData.get('photo')
    if (!(typeof f === 'object' && f && (f as File).size > 0)) return { error: 'No photo received' }
    const file = f as File
    if (photosIn(row!, slot).length >= MAX_PER_SLOT) return { error: `Up to ${MAX_PER_SLOT} photos for each one. Delete one first.` }
    if (file.size > 12_000_000) return { error: `${file.name} is too large` }
    const sharp = (await import('sharp')).default
    let buf: Buffer
    try { buf = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer() }
    catch { return { error: `${file.name} is not a photo this form can read` } }
    const path = `${p.company_id}/droptube-installs/${id}/${slot}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
    const up = await admin.storage.from(DROPTUBE_BUCKET).upload(path, buf, { contentType: 'image/jpeg' })
    if (up.error) return { error: `Upload failed: ${up.error.message}` }
    // Read the list again right before writing: two photos can be uploading at once.
    const fresh = await loadDroptube(admin, id, p.company_id)
    const photos: DroptubePhoto[] = [...(fresh?.photos ?? []), { slot, path }]
    const { error } = await admin.from(TABLE).update({ photos, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    if (error) return { error: error.message }
    touch(id)
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

export async function deletePhoto(id: string, path: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('This installation is finished. Reopen it to change photos.')
  const photos = (row!.photos ?? []).filter(ph => ph.path !== path)
  if (photos.length === (row!.photos ?? []).length) return   // not one of this form's photos
  await admin.storage.from(DROPTUBE_BUCKET).remove([path])
  await admin.from(TABLE).update({ photos, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

export type EmailResult = { ok: boolean; sentTo?: string[]; error?: string }

/** Email the PDF (results + photos) to the addresses typed in the box. Nothing is sent unless someone types one and presses the button. */
export async function emailInstall(id: string, _prev: EmailResult | null, formData: FormData): Promise<EmailResult> {
  try {
    const { admin, p, row } = await me(id)
    const r = row!
    if (r.status === 'draft') return { ok: false, error: 'Finish the installation before emailing it.' }
    const to = (str(formData.get('send_to'), 600) ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 10)
    if (!to.length) return { ok: false, error: 'Type at least one email address' }
    const pdf = await renderDroptubePdf(admin, r)
    const store = storeLine(r) || 'the site'
    const warn = droptubeWarnings(r)
    const body = [
      `Attached is the droptube installation for ${store}, ${r.tank_label ?? 'tank'} (${[brandLabel(r.brand), r.model].filter(Boolean).join(' ') || 'droptube'}), installed ${fmtDate(r.install_date)} by ${r.installed_by ?? 'the crew'}.`,
      '',
      `A  Bottom of tank to sealing surface: ${showIn(r.dim_a)}`,
      `Max gallons of tank: ${showGal(r.total_gallons)}`,
      `93% ullage, gallons: ${showGal(r.ullage_gallons)}`,
      `B  93% ullage, inches: ${showIn(r.dim_b)}`,
      '', `The PDF has the ${(r.photos ?? []).length} photos.`,
      ...(warn.length ? ['', ...warn.map(w => `Check: ${w}`)] : []),
      ...(r.notes ? ['', `Notes: ${r.notes}`] : []),
    ].join('\n')
    const sent = await sendDocumentEmail({ to, subject: `${store} Droptube Installation - ${r.tank_label ?? 'tank'}`.replace(/\s+/g, ' '), body, attachment: { filename: droptubeFileName(r), content: pdf }, replyTo: p.email })
    if (!sent.ok) return { ok: false, error: sent.error }
    await admin.from(TABLE).update({ emailed_to: to.join(', '), emailed_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    touch(id)
    return { ok: true, sentTo: to }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function reopenInstall(id: string): Promise<void> {
  const { admin, p } = await me(id)
  await admin.from(TABLE).update({ status: 'draft', completed_at: null, updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
  touch(id)
}

/** Only an unfinished installation can be thrown away (its photos go with it). */
export async function deleteInstall(id: string): Promise<void> {
  const { admin, p, row } = await me(id)
  if (row!.status !== 'draft') throw new Error('Reopen a finished installation before deleting it')
  const paths = (row!.photos ?? []).map(ph => ph.path)
  if (paths.length) await admin.storage.from(DROPTUBE_BUCKET).remove(paths)
  // A thrown-away draft takes back the chart-to-site link it made.
  await syncInstallChartLink(admin, { companyId: p.company_id, installId: id, chartId: null, site: null, tankLabel: null, by: p.id })
  await admin.from(TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  touch()
  redirect(BASE)
}
