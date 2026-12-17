'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { roleMayVisit } from '@/lib/role-access'
import {
  CSI_COLS, CSI_MAX_BATCH, canDeleteCsi, canWriteCsi, CSI_MAX_PHOTOS, CSI_PATH, CSI_PHOTO_BUCKET, STATUS_DATE_COL, batchRows, isCsiStatus, isCsiType, isDay,
  parseSerialLines, rowSites, statusMeta, todayET, type CsiItem, type CsiPhoto,
} from '@/lib/customer-supplied'
import { SITE_COLS } from '@/lib/form-sites'
import { siteHits, type SiteHit } from '@/lib/site-survey'

export type CsiResult = { error?: string; ok?: string; ids?: string[] } | null

type Admin = ReturnType<typeof createAdminClient>
type Me = { admin: Admin; id: string; company_id: string; role: string; name: string; canDelete: boolean }

/** Logging and moving: everyone who can move stock (INVENTORY_WRITE_ROLES, techs included). Deleting: the office. */
async function me(): Promise<Me> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Sign in again.')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p?.company_id) throw new Error('No profile.')
  if (!canWriteCsi(p.role) || !roleMayVisit(p.role, CSI_PATH)) throw new Error('You can look at this list but not change it.')
  return { admin, id: p.id, company_id: p.company_id, role: p.role, name: p.full_name || (p.email ?? '').split('@')[0] || 'Someone', canDelete: canDeleteCsi(p.role) }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
const str = (v: FormDataEntryValue | null, max = 200) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''
  return s || null
}
const text = (v: FormDataEntryValue | null, max = 2000) => {
  const s = typeof v === 'string' ? v.trim().slice(0, max) : ''
  return s || null
}
const day = (v: FormDataEntryValue | null) => (isDay(v) ? v : null)
const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null)

function refresh(jobIds: (string | null | undefined)[] = [], ids: string[] = []) {
  revalidatePath(CSI_PATH)
  revalidatePath('/inventory')
  for (const id of ids) revalidatePath(`${CSI_PATH}/${id}`)
  for (const j of new Set(jobIds.filter(Boolean))) revalidatePath(`/construction/jobs/${j}`)
}

async function log(m: Me, itemIds: string[], action: string, detail: string | null) {
  if (!itemIds.length) return
  await m.admin.from('customer_supplied_events').insert(itemIds.map(item_id => ({ company_id: m.company_id, item_id, action, detail, by_id: m.id, by_name: m.name })))
}

/**
 * The job and site a form names. A job picked fills the site number (and brand) when none was typed; a site number is kept
 * as typed and tied to con_sites when that site is on file.
 */
async function placeFor(m: Me, jobRaw: unknown, siteRaw: string | null) {
  let jobId = uuid(jobRaw)
  let site = siteRaw?.toUpperCase().replace(/\s+/g, ' ') ?? null
  let brand: string | null = null
  if (jobId) {
    const { data: job } = await m.admin.from('con_jobs').select('id, site_number, gas_brand, site_id').eq('id', jobId).eq('company_id', m.company_id).maybeSingle()
    if (!job) jobId = null
    else {
      if (!site && job.site_number) site = job.site_number.toUpperCase()
      brand = job.gas_brand ?? null
    }
  }
  let siteId: string | null = null
  if (site) {
    const { data } = await m.admin.from('con_sites').select('id, store_brand').eq('company_id', m.company_id).ilike('site_number', site.replace(/[%_\\]/g, '\\$&')).limit(1)
    if (data?.[0]) { siteId = data[0].id; brand = brand ?? data[0].store_brand ?? null }
  }
  return { jobId, site, siteId, brand }
}

/** Site # type-ahead on these forms: anyone who can open the list (the Forms search is closed to people without Forms). */
export async function findCsiSites(q: string): Promise<SiteHit[]> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const admin = createAdminClient()
    const { data: p } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
    if (!p?.company_id || !roleMayVisit(p.role, CSI_PATH)) return []
    const t = String(q ?? '').replace(/[^A-Za-z0-9 .#&'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (t.length < 2) return []
    const like = `%${t.replace(/[%_]/g, '')}%`
    const base = () => admin.from('con_sites').select(SITE_COLS).eq('company_id', p.company_id)
    const [byNumber, byPlace] = await Promise.all([
      base().ilike('site_number', like).limit(30),
      /^[\d-]+$/.test(t) && t.length < 4 ? Promise.resolve({ data: [] }) : base().or(`address.ilike.${JSON.stringify(like)},city.ilike.${JSON.stringify(like)},store_brand.ilike.${JSON.stringify(like)}`).limit(30),
    ])
    return siteHits([...(byNumber.data ?? []), ...(byPlace.data ?? [])], t).slice(0, 10)
  } catch { return [] }
}

/**
 * "Log a delivery": one row per dispenser / serial number (lib/customer-supplied.ts `batchRows`), each tied to its own store
 * (`rowSites`: the line's Store box, the store pasted beside its serial, else the delivery's Site #). The job picked goes
 * only on the lines for the job's own store; a store's other lines still show on its jobs through the site number.
 */
export async function logDelivery(_prev: CsiResult, fd: FormData): Promise<CsiResult> {
  try {
    const m = await me()
    const type = fd.get('item_type')
    if (!isCsiType(type)) return { error: 'Pick what it is.' }
    const status = fd.get('status')
    if (!isCsiStatus(status) || status === 'installed' || status === 'returned') return { error: 'Pick where it is now.' }
    const lines = parseSerialLines(typeof fd.get('serials') === 'string' ? (fd.get('serials') as string) : '')
    const serials = lines.map(l => l.serial)
    const qtyRaw = Number(fd.get('quantity') || 0)
    const quantity = Math.max(serials.length, Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.floor(qtyRaw) : 1)
    if (quantity > CSI_MAX_BATCH) return { error: `Log at most ${CSI_MAX_BATCH} at a time.` }
    const rows = batchRows(type, quantity, serials)

    const place = await placeFor(m, fd.get('con_job_id'), str(fd.get('site_number'), 30))
    const boxes = fd.getAll('row_site').map(v => (typeof v === 'string' ? v : null))
    const sites = rowSites(rows.length, lines, boxes, place.site)
    if (status === 'at_site' && sites.some(s => !s)) {
      return { error: rows.length > 1 ? 'Which store was each one delivered to? Give every line a store, or type one Site # for all.' : 'Which site was it delivered to? Type the site number or pick the job.' }
    }
    // Each other store is looked up once (con_sites id + brand); the job stays with its own store's lines.
    const places = new Map<string, Awaited<ReturnType<typeof placeFor>>>()
    if (place.site) places.set(place.site, place)
    for (const s of new Set(sites.filter((x): x is string => !!x))) if (!places.has(s)) places.set(s, await placeFor(m, null, s))

    const date = day(fd.get('date')) ?? (status === 'expected' ? null : todayET())
    const by = str(fd.get('by'), 80) ?? (status === 'expected' ? null : m.name)
    const condition = fd.get('condition') === 'damaged' ? 'damaged' : 'good'
    const damage = condition === 'damaged' ? text(fd.get('damage_notes'), 1000) : null
    if (condition === 'damaged' && !damage) return { error: 'Say what is damaged.' }

    // Serials already on file are flagged so the same dispenser is not logged twice.
    if (serials.length) {
      const { data: dup } = await m.admin.from('customer_supplied_items').select('serial_number, site_number').eq('company_id', m.company_id)
        .in('serial_number', serials).limit(5)
      if (dup?.length && fd.get('allow_dup') !== '1') {
        return { error: `Already logged: ${dup.map(d => `${d.serial_number}${d.site_number ? ` (${d.site_number})` : ''}`).join(', ')}. Open that one instead, or tick "Log it again anyway".` }
      }
    }

    const batch = rows.length > 1 ? randomUUID() : null
    const customer = str(fd.get('customer'), 60)
    const base = {
      company_id: m.company_id, batch_id: batch, item_type: type,
      description: str(fd.get('description'), 120), manufacturer: str(fd.get('manufacturer'), 60), model: str(fd.get('model'), 80),
      status, shipped_by: str(fd.get('shipped_by'), 80), reference: str(fd.get('reference'), 80),
      storage_location: status === 'at_rps' ? str(fd.get('storage_location'), 80) : null,
      condition, damage_notes: damage, notes: text(fd.get('notes')),
      created_by: m.id, created_by_name: m.name,
      [STATUS_DATE_COL[status].date]: date,
      ...(STATUS_DATE_COL[status].by ? { [STATUS_DATE_COL[status].by!]: by } : {}),
      // Delivered straight to the site = it was received that day too.
      ...(status === 'at_site' ? { received_date: date, received_by: by } : {}),
    }
    const insert = rows.map((r, i) => {
      const site = sites[i]
      const at = site ? places.get(site) : undefined
      return {
        ...base, serial_number: r.serial, quantity: r.quantity,
        customer: customer ?? at?.brand ?? place.brand,
        site_number: site, site_id: at?.siteId ?? null,
        con_job_id: site === place.site ? place.jobId : null,
      }
    })
    const { data, error } = await m.admin.from('customer_supplied_items').insert(insert).select('id, site_number')
    if (error) return { error: error.message }
    const ids = (data ?? []).map(d => d.id as string)
    // History line per store, so each item says which store it was logged for.
    const bySite = new Map<string, string[]>()
    for (const d of data ?? []) { const k = (d.site_number as string | null) ?? ''; bySite.set(k, [...(bySite.get(k) ?? []), d.id as string]) }
    for (const [site, group] of bySite) await log(m, group, 'logged', `${statusMeta(status).label}${site ? ` · ${site}` : ''}${base.reference ? ` · ${base.reference}` : ''}`)
    refresh([place.jobId], ids)
    const stores = [...bySite.keys()].filter(Boolean).length
    return { ok: `Logged ${ids.length} ${ids.length === 1 ? 'item' : 'items'}${stores > 1 ? ` for ${stores} stores` : ''}.`, ids }
  } catch (e) { return { error: msg(e) } }
}

/** Edit one item (every field). */
export async function updateItem(id: string, _prev: CsiResult, fd: FormData): Promise<CsiResult> {
  try {
    const m = await me()
    const { data: cur } = await m.admin.from('customer_supplied_items').select(CSI_COLS).eq('id', id).eq('company_id', m.company_id).maybeSingle()
    if (!cur) return { error: 'Not found.' }
    const old = cur as unknown as CsiItem
    const type = fd.get('item_type')
    const status = fd.get('status')
    if (!isCsiType(type)) return { error: 'Pick what it is.' }
    if (!isCsiStatus(status)) return { error: 'Pick where it is now.' }
    const qty = Math.floor(Number(fd.get('quantity') || 1))
    if (!Number.isFinite(qty) || qty < 1 || qty > 999) return { error: 'Quantity must be 1 or more.' }
    const place = await placeFor(m, fd.get('con_job_id'), str(fd.get('site_number'), 30))
    if (status === 'at_site' && !place.site) return { error: 'Which site is it at? Type the site number or pick the job.' }
    const condition = fd.get('condition') === 'damaged' ? 'damaged' : 'good'
    const row = {
      item_type: type, status, quantity: qty,
      description: str(fd.get('description'), 120), manufacturer: str(fd.get('manufacturer'), 60), model: str(fd.get('model'), 80),
      serial_number: str(fd.get('serial_number'), 60), customer: str(fd.get('customer'), 60) ?? place.brand,
      site_number: place.site, site_id: place.siteId, con_job_id: place.jobId,
      shipped_by: str(fd.get('shipped_by'), 80), reference: str(fd.get('reference'), 80),
      expected_date: day(fd.get('expected_date')), received_date: day(fd.get('received_date')), received_by: str(fd.get('received_by'), 80),
      storage_location: str(fd.get('storage_location'), 80), condition, damage_notes: condition === 'damaged' ? text(fd.get('damage_notes'), 1000) : null,
      delivered_date: day(fd.get('delivered_date')), delivered_by: str(fd.get('delivered_by'), 80),
      installed_date: day(fd.get('installed_date')), returned_date: day(fd.get('returned_date')), notes: text(fd.get('notes')),
    }
    // Moving it on fills that step's date when none was typed.
    const col = STATUS_DATE_COL[status].date as keyof typeof row
    if (status !== old.status && !row[col] && status !== 'expected') (row as Record<string, unknown>)[col] = todayET()
    const { error } = await m.admin.from('customer_supplied_items').update(row).eq('id', id).eq('company_id', m.company_id)
    if (error) return { error: error.message }
    const changed = (Object.keys(row) as (keyof typeof row)[]).filter(k => String(row[k] ?? '') !== String((old as unknown as Record<string, unknown>)[k] ?? ''))
    if (changed.length) await log(m, [id], status !== old.status ? 'status' : 'edited',
      status !== old.status ? `${statusMeta(old.status).label} → ${statusMeta(status).label}` : `Changed ${changed.map(c => c.replace(/_/g, ' ')).join(', ')}`)
    refresh([old.con_job_id, place.jobId], [id])
    return { ok: 'Saved.' }
  } catch (e) { return { error: msg(e) } }
}

/**
 * Move several at once (ticked rows on the list, or one item's quick buttons): taken to a site, installed, back at
 * RPS, returned. Fills that step's date and who, and the site / job when one is given.
 */
export async function moveItems(_prev: CsiResult, fd: FormData): Promise<CsiResult> {
  try {
    const m = await me()
    const ids = [...new Set(fd.getAll('ids').map(String).filter(v => !!uuid(v)))].slice(0, 200)
    if (!ids.length) return { error: 'Tick at least one.' }
    const status = fd.get('status')
    if (!isCsiStatus(status)) return { error: 'Pick where they are now.' }
    const { data: cur } = await m.admin.from('customer_supplied_items').select('id, status, con_job_id, site_number').eq('company_id', m.company_id).in('id', ids)
    const found = cur ?? []
    if (!found.length) return { error: 'Not found.' }
    const date = day(fd.get('date')) ?? todayET()
    const by = str(fd.get('by'), 80) ?? (STATUS_DATE_COL[status].by ? m.name : null)
    const typedSite = str(fd.get('site_number'), 30)
    const jobRaw = fd.get('con_job_id')
    const placeGiven = !!typedSite || !!uuid(jobRaw)
    const place = placeGiven ? await placeFor(m, jobRaw, typedSite) : null
    if (status === 'at_site' && !place?.site && found.some(f => !f.site_number)) return { error: 'Which site? Type the site number or pick the job.' }
    const row: Record<string, unknown> = { status, [STATUS_DATE_COL[status].date]: date }
    if (STATUS_DATE_COL[status].by) row[STATUS_DATE_COL[status].by!] = by
    if (place) { row.site_number = place.site; row.site_id = place.siteId; row.con_job_id = place.jobId }
    if (status === 'at_rps') { const where = str(fd.get('storage_location'), 80); if (where) row.storage_location = where }
    const { error } = await m.admin.from('customer_supplied_items').update(row).eq('company_id', m.company_id).in('id', found.map(f => f.id))
    if (error) return { error: error.message }
    const note = text(fd.get('note'), 300)
    await log(m, found.map(f => f.id), 'status', `${statusMeta(status).label}${place?.site ? ` · ${place.site}` : ''}${by ? ` · ${by}` : ''}${note ? ` · ${note}` : ''}`)
    refresh([...found.map(f => f.con_job_id), place?.jobId], found.map(f => f.id))
    return { ok: `${found.length} marked ${statusMeta(status).label}.` }
  } catch (e) { return { error: msg(e) } }
}

/** Photos of the item, its serial plate, the packing slip or BOL, any damage. Shrunk in the browser, re-saved as JPEG here. */
export async function addPhotos(id: string, fd: FormData): Promise<CsiResult & { photos?: CsiPhoto[] }> {
  try {
    const m = await me()
    const { data: row } = await m.admin.from('customer_supplied_items').select('id, photos').eq('id', id).eq('company_id', m.company_id).maybeSingle()
    if (!row) return { error: 'Not found.' }
    const files = fd.getAll('photos').filter((f): f is File => typeof f === 'object' && !!f && (f as File).size > 0)
    const photos: CsiPhoto[] = [...((row.photos as CsiPhoto[] | null) ?? [])]
    if (photos.length + files.length > CSI_MAX_PHOTOS) return { error: `An item holds up to ${CSI_MAX_PHOTOS} photos.` }
    const sharp = (await import('sharp')).default
    for (const f of files) {
      if (f.size > 15_000_000) return { error: `${f.name} is too large.` }
      let buf: Buffer
      try { buf = await sharp(Buffer.from(await f.arrayBuffer())).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer() }
      catch { return { error: `${f.name} is not a photo this page can read.` } }
      const path = `${m.company_id}/customer-supplied/${id}/${Date.now()}-${randomUUID().slice(0, 8)}.jpg`
      const { error } = await m.admin.storage.from(CSI_PHOTO_BUCKET).upload(path, buf, { contentType: 'image/jpeg' })
      if (error) return { error: `Upload failed: ${error.message}` }
      photos.push({ id: randomUUID(), path, name: f.name.slice(0, 80), at: new Date().toISOString(), by: m.name })
    }
    const { error } = await m.admin.from('customer_supplied_items').update({ photos }).eq('id', id).eq('company_id', m.company_id)
    if (error) return { error: error.message }
    await log(m, [id], 'photo', `${files.length} photo${files.length === 1 ? '' : 's'} added`)
    refresh([], [id])
    return { ok: 'Added.', photos }
  } catch (e) { return { error: msg(e) } }
}

export async function removePhoto(id: string, photoId: string): Promise<CsiResult> {
  try {
    const m = await me()
    const { data: row } = await m.admin.from('customer_supplied_items').select('id, photos').eq('id', id).eq('company_id', m.company_id).maybeSingle()
    if (!row) return { error: 'Not found.' }
    const list = (row.photos as CsiPhoto[] | null) ?? []
    const gone = list.find(p => p.id === photoId)
    if (!gone) return { ok: 'Removed.' }
    await m.admin.from('customer_supplied_items').update({ photos: list.filter(p => p.id !== photoId) }).eq('id', id).eq('company_id', m.company_id)
    await m.admin.storage.from(CSI_PHOTO_BUCKET).remove([gone.path])
    await log(m, [id], 'photo', 'Photo removed')
    refresh([], [id])
    return { ok: 'Removed.' }
  } catch (e) { return { error: msg(e) } }
}

/** Delete a row logged by mistake (office only; there is no Undo, so the page asks first). */
export async function deleteItem(id: string): Promise<CsiResult> {
  try {
    const m = await me()
    if (!m.canDelete) return { error: 'Ask the office to delete it.' }
    const { data: row } = await m.admin.from('customer_supplied_items').select('id, photos, con_job_id').eq('id', id).eq('company_id', m.company_id).maybeSingle()
    if (!row) return { ok: 'Deleted.' }
    const { error } = await m.admin.from('customer_supplied_items').delete().eq('id', id).eq('company_id', m.company_id)
    if (error) return { error: error.message }
    const paths = ((row.photos as CsiPhoto[] | null) ?? []).map(p => p.path)
    if (paths.length) await m.admin.storage.from(CSI_PHOTO_BUCKET).remove(paths)
    refresh([row.con_job_id as string | null])
    return { ok: 'Deleted.' }
  } catch (e) { return { error: msg(e) } }
}

