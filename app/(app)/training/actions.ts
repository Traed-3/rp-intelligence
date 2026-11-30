'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type TrainingRecord, trainingVideosFor, nextFurthest, isWatchedThrough, trainingStatement } from '@/lib/training'

const TABLE = 'training_records'

/** The signed-in person and the video, if this person may open it. */
async function me(slug: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p) throw new Error('No profile')
  const video = trainingVideosFor(p.role).find(v => v.slug === slug)
  if (!video) throw new Error('Training video not found')
  return { admin, p, video }
}
type Admin = ReturnType<typeof createAdminClient>
const load = async (admin: Admin, profileId: string, slug: string, version: number) =>
  (await admin.from(TABLE).select('*').eq('profile_id', profileId).eq('slug', slug).eq('version', version).maybeSingle()).data as TrainingRecord | null

export type ProgressResult = { ok: boolean; furthest: number; watched: boolean; error?: string }

/** The player calls this every few seconds while the video plays, and when it pauses or ends. */
export async function saveTrainingProgress(slug: string, seconds: number): Promise<ProgressResult> {
  try {
    const { admin, p, video } = await me(slug)
    const now = new Date()
    let row = await load(admin, p.id, slug, video.version)
    if (!row) {
      await admin.from(TABLE).upsert({ company_id: p.company_id, profile_id: p.id, person_name: p.full_name ?? p.email, slug, version: video.version }, { onConflict: 'profile_id,slug,version', ignoreDuplicates: true })
      row = await load(admin, p.id, slug, video.version)
      if (!row) return { ok: false, furthest: 0, watched: false, error: 'Could not save your place' }
      row = { ...row, updated_at: '' }   // brand new: only the starting slack counts
    }
    if (row.watched_at) return { ok: true, furthest: Number(row.furthest_seconds), watched: true }
    const prev = row.updated_at ? { furthest: Number(row.furthest_seconds), atMs: new Date(row.updated_at).getTime() } : null
    const furthest = nextFurthest(prev, Number(seconds), now.getTime(), video.video.seconds)
    const watched = isWatchedThrough(furthest, video.video.seconds)
    const { error } = await admin.from(TABLE).update({ furthest_seconds: furthest, watched_at: watched ? now.toISOString() : null, updated_at: now.toISOString() }).eq('id', row.id)
    if (error) return { ok: false, furthest: Number(row.furthest_seconds), watched: false, error: error.message }
    if (watched) { revalidatePath('/training'); revalidatePath(`/training/${slug}`) }
    return { ok: true, furthest, watched }
  } catch (e) {
    return { ok: false, furthest: 0, watched: false, error: e instanceof Error ? e.message : 'Could not save your place' }
  }
}

/** Sign for a video. Only after it has been watched to the end; a signed record is never changed. */
export async function signTraining(slug: string, dataUrl: string): Promise<{ error?: string }> {
  try {
    const { admin, p, video } = await me(slug)
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 400_000) return { error: 'That signature did not come through. Clear it and sign again.' }
    const row = await load(admin, p.id, slug, video.version)
    if (!row?.watched_at) return { error: 'Watch the whole video first. The signature opens when it ends.' }
    if (row.signed_at) return {}
    const now = new Date().toISOString()
    const { error } = await admin.from(TABLE).update({ signature: dataUrl, signed_name: p.full_name ?? p.email, person_name: p.full_name ?? p.email, statement: trainingStatement(video), signed_at: now, updated_at: now }).eq('id', row.id).is('signed_at', null)
    if (error) return { error: error.message }
    revalidatePath('/training'); revalidatePath(`/training/${slug}`); revalidatePath('/training/records')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not save the signature' }
  }
}
