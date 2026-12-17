'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { roleMayVisit } from '@/lib/role-access'
import { canEditLog, isTracked } from '@/lib/equipment-log'
import { loadBoardAssets } from '@/lib/equipment-log-data'

/**
 * Trailer & Equipment Log changes. Anyone who can open the page checks a trailer or machine out or back in for
 * themselves (Trae, 12/17/26: "a manual way to check out trailers ... we are going to eventually stop the emails").
 * The office (LOG_EDIT_ROLES) may do it for someone else, fix a row the email reader could not read, or set one aside.
 */
async function me() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!profile?.company_id || !roleMayVisit(profile.role, '/assets/trailers')) return null
  return { admin, profile: profile as { id: string; company_id: string; role: string | null; full_name: string | null; email: string | null } }
}

const UUID = /^[0-9a-f-]{36}$/i
const text = (v: FormDataEntryValue | null, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '') || null

function refresh(...assetIds: (string | null | undefined)[]) {
  revalidatePath('/assets/trailers')
  revalidatePath('/time/board')
  revalidatePath('/construction/crew')
  for (const id of new Set(assetIds.filter(Boolean))) revalidatePath(`/assets/trailers/${id}`)
}

/** Check out or check in: one row per trailer / machine ticked. */
export async function logMove(formData: FormData) {
  const ctx = await me()
  if (!ctx) redirect('/assets/trailers')
  const { admin, profile } = ctx
  const kind = formData.get('kind') === 'in' ? 'in' : 'out'
  const assets = await loadBoardAssets(admin, profile.company_id)
  const byId = new Map(assets.map(a => [a.id, a]))
  const units = [...new Set(formData.getAll('unit').map(String))].filter(id => UUID.test(id) && isTracked(byId.get(id)))
  if (!units.length) redirect('/assets/trailers/check?error=unit')
  const truckId = String(formData.get('truck') ?? '')
  const truck = UUID.test(truckId) && byId.has(truckId) && !isTracked(byId.get(truckId)) ? truckId : null
  const site = text(formData.get('site'), 40)
  const note = text(formData.get('note'), 300)

  // For someone else: office roles only, and only a person of this company.
  let person = { id: profile.id, name: profile.full_name, email: profile.email }
  const forId = String(formData.get('person') ?? '')
  if (forId && forId !== profile.id && canEditLog(profile.role) && UUID.test(forId)) {
    const { data: p } = await admin.from('profiles').select('id, full_name, email').eq('id', forId).eq('company_id', profile.company_id).maybeSingle()
    if (p) person = { id: p.id, name: p.full_name, email: p.email }
  }
  const now = new Date().toISOString()
  const { error } = await admin.from('equipment_moves').insert(units.map(id => ({
    company_id: profile.company_id, asset_id: id, unit_text: byId.get(id)!.unit_number, kind, site, with_asset_id: kind === 'out' ? truck : null,
    person_id: person.id, person_name: person.name, person_email: person.email?.toLowerCase() ?? null,
    happened_at: now, source: person.id === profile.id ? 'app' : 'office', note, set_by: profile.id, set_at: now,
  })))
  if (error) redirect('/assets/trailers/check?error=save')
  refresh(...units, truck)
  const done = units.map(id => byId.get(id)!.unit_number).join(',')
  redirect(`/assets/trailers?done=${kind}&units=${encodeURIComponent(done)}`)
}

async function office() {
  const ctx = await me()
  return ctx && canEditLog(ctx.profile.role) ? ctx : null
}

/** "Back in": the office marks a unit that is out as back at the shop. */
export async function markIn(assetId: string) {
  const ctx = await office()
  if (!ctx || !UUID.test(assetId)) return
  const { admin, profile } = ctx
  const { data: a } = await admin.from('assets').select('id, unit_number').eq('id', assetId).eq('company_id', profile.company_id).maybeSingle()
  if (!a) return
  const now = new Date().toISOString()
  await admin.from('equipment_moves').insert({
    company_id: profile.company_id, asset_id: a.id, unit_text: a.unit_number, kind: 'in', happened_at: now, source: 'office',
    person_id: profile.id, person_name: profile.full_name, person_email: profile.email?.toLowerCase() ?? null,
    note: 'Marked back in by the office', set_by: profile.id, set_at: now,
  })
  refresh(a.id)
}

/** Fix a row the reader could not place: the unit it is about (and out / in / PTI / note). */
export async function fixMove(moveId: string, formData: FormData) {
  const ctx = await office()
  if (!ctx || !UUID.test(moveId)) return
  const { admin, profile } = ctx
  const assetId = String(formData.get('asset_id') ?? '')
  const kindIn = String(formData.get('kind') ?? '')
  const { data: row } = await admin.from('equipment_moves').select('id, asset_id').eq('id', moveId).eq('company_id', profile.company_id).maybeSingle()
  if (!row) return
  const { data: a } = UUID.test(assetId)
    ? await admin.from('assets').select('id, unit_number').eq('id', assetId).eq('company_id', profile.company_id).maybeSingle()
    : { data: null }
  if (!a) return
  const kind = ['out', 'in', 'pti', 'note'].includes(kindIn) ? kindIn : undefined
  await admin.from('equipment_moves').update({
    asset_id: a.id, unit_text: a.unit_number, review: null, set_by: profile.id, set_at: new Date().toISOString(), ...(kind ? { kind } : {}),
  }).eq('id', row.id)
  refresh(row.asset_id, a.id)
}

/** Set a row aside (wrong, a test, a duplicate): it stops counting. Undo with restoreMove. */
export async function dismissMove(moveId: string) {
  const ctx = await office()
  if (!ctx || !UUID.test(moveId)) return
  const { admin, profile } = ctx
  const { data: row } = await admin.from('equipment_moves').select('id, asset_id').eq('id', moveId).eq('company_id', profile.company_id).maybeSingle()
  if (!row) return
  await admin.from('equipment_moves').update({ dismissed_at: new Date().toISOString(), set_by: profile.id, set_at: new Date().toISOString() }).eq('id', row.id)
  refresh(row.asset_id)
}

export async function restoreMove(moveId: string) {
  const ctx = await office()
  if (!ctx || !UUID.test(moveId)) return
  const { admin, profile } = ctx
  const { data: row } = await admin.from('equipment_moves').select('id, asset_id').eq('id', moveId).eq('company_id', profile.company_id).maybeSingle()
  if (!row) return
  await admin.from('equipment_moves').update({ dismissed_at: null, set_by: profile.id, set_at: new Date().toISOString() }).eq('id', row.id)
  refresh(row.asset_id)
}
