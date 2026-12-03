'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parsePrefs, TEXT_SIZES } from '@/lib/ui-prefs'

/** Saves the signed-in person's own layout choices. It can only ever touch their own row. */
export async function savePrefs(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  let raw: unknown = {}
  try { raw = JSON.parse(String(formData.get('prefs') ?? '{}')) } catch { raw = {} }
  const admin = createAdminClient()
  // The clock-out reminder is set on the Time Clock page, not here: a layout save or reset must not wipe it.
  const { data: now } = await admin.from('profiles').select('ui_prefs').eq('id', user.id).maybeSingle()
  // The phone text size is set on the phone home screen, and is kept the same way.
  const { clock_reminder: keep, textSize } = parsePrefs(now?.ui_prefs)
  const prefs = { ...(formData.get('reset') ? {} : parsePrefs({ ...(raw as object), clock_reminder: undefined, textSize: undefined })), ...(keep ? { clock_reminder: keep } : {}), ...(textSize ? { textSize } : {}) }

  await admin.from('profiles').update({ ui_prefs: prefs }).eq('id', user.id)
  revalidatePath('/', 'layout')
}

/** Saves the signed-in person's phone text size. Nothing else in their choices is touched. */
export async function saveTextSize(size: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !TEXT_SIZES.some(t => t.key === size)) return

  const admin = createAdminClient()
  const { data: now } = await admin.from('profiles').select('ui_prefs').eq('id', user.id).maybeSingle()
  const prefs = parsePrefs({ ...((now?.ui_prefs ?? {}) as object), textSize: size })
  await admin.from('profiles').update({ ui_prefs: prefs }).eq('id', user.id)
  revalidatePath('/', 'layout')
}
