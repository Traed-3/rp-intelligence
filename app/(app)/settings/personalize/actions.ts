'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parsePrefs, TEXT_SIZES } from '@/lib/ui-prefs'
import { foldMinutes } from '@/lib/auto-fold'
import { buildNav } from '@/lib/nav-items'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { hasRpmail } from '@/lib/rpmail/has'
import { DASH_SHORTCUT, dashShortcutKey, isShortcutPlace, MAX_SHORTCUTS, placeLabel, setShortcut, shortcutTargets } from '@/lib/shortcuts'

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
  // The phone text size is set on the phone home screen, and the menu fold time in its own box on Personalize: both kept the same way.
  // So are the shortcuts (made by right-clicking the menu) and the auto-hide switch: a layout save or reset keeps them too.
  const { clock_reminder: keep, textSize, navFold, shortcuts, navAutoHide, navLayout } = parsePrefs(now?.ui_prefs)
  const fresh = formData.get('reset') ? {} : parsePrefs({ ...(raw as object), clock_reminder: undefined, textSize: undefined, navFold: undefined, shortcuts: undefined, navAutoHide: undefined, navLayout: undefined })
  // The Dashboard order the editor sends has only the department squares; the shortcut squares keep their places after them.
  const dashKeep = (now?.ui_prefs as { dashboard?: { order?: unknown } } | null)?.dashboard?.order
  const scOrder = Array.isArray(dashKeep) ? dashKeep.filter((k): k is string => typeof k === 'string' && k.startsWith(DASH_SHORTCUT)) : []
  if (scOrder.length && fresh.dashboard) fresh.dashboard = { ...fresh.dashboard, order: [...(fresh.dashboard.order ?? []), ...scOrder.filter(k => !fresh.dashboard?.order?.includes(k))] }
  const prefs = { ...fresh, ...(keep ? { clock_reminder: keep } : {}), ...(textSize ? { textSize } : {}), ...(navFold ? { navFold } : {}), ...(shortcuts ? { shortcuts } : {}), ...(navAutoHide ? { navAutoHide } : {}),
    // The drag-and-drop menu arrangement stays on a save; Back to standard puts the menu back as it was. When the arrows
    // here changed the menu order, that order wins: the dragged order is dropped and the sections the person chose stay.
    ...(navLayout && !formData.get('reset') ? { navLayout: !(raw as { navMoved?: unknown }).navMoved ? navLayout : { groups: navLayout.groups } } : {}) }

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

/** Saves how long an opened list in the main menu stays open before it folds back up (0 = never). Nothing else is touched. */
export async function saveNavFold(minutes: number) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const m = foldMinutes(minutes)
  const admin = createAdminClient()
  const { data: now } = await admin.from('profiles').select('ui_prefs').eq('id', user.id).maybeSingle()
  const prefs = parsePrefs({ ...((now?.ui_prefs ?? {}) as object), navFold: m || undefined })
  await admin.from('profiles').update({ ui_prefs: prefs }).eq('id', user.id)
  revalidatePath('/', 'layout')
}

/** Turns the main menu's auto-hide on or off (Trae, 12/11/26). Nothing else in their choices is touched. */
export async function saveNavAutoHide(on: boolean) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const admin = createAdminClient()
  const { data: now } = await admin.from('profiles').select('ui_prefs').eq('id', user.id).maybeSingle()
  const prefs = parsePrefs({ ...((now?.ui_prefs ?? {}) as object), navAutoHide: on === true || undefined })
  await admin.from('profiles').update({ ui_prefs: prefs }).eq('id', user.id)
  revalidatePath('/', 'layout')
}

export type ShortcutResult = { ok: boolean; message: string }

/**
 * Puts a page on the Menu bar, My Plate or the Dashboard, or takes it off (Trae, 12/11/26: right-click a menu entry ->
 * Create shortcut on). Only a page in the person's OWN menu can be added, so a shortcut never opens anything new; taking
 * one off always works. Only their own row is touched.
 */
export async function saveShortcut(place: string, href: string, on: boolean): Promise<ShortcutResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !isShortcutPlace(place) || typeof href !== 'string') return { ok: false, message: 'That shortcut could not be saved.' }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role, ui_prefs').eq('id', user.id).maybeSingle()
  if (!profile) return { ok: false, message: 'That shortcut could not be saved.' }
  const prefs = parsePrefs(profile.ui_prefs)
  let label = href
  if (on) {
    const [{ data: blocks }, complianceGranted, rpmail] = await Promise.all([
      admin.from('profile_module_blocks').select('module').eq('profile_id', user.id),
      hasComplianceGrant(admin, profile.company_id, user.id),
      hasRpmail(admin, user.id),
    ])
    const { sidebar, surveyOnly } = buildNav({ role: profile.role, userId: user.id, blockedModules: (blocks ?? []).map(b => b.module), complianceGranted, hasRpmail: !!rpmail })
    const target = surveyOnly ? undefined : shortcutTargets(sidebar).find(t => t.href === href)
    if (!target) return { ok: false, message: 'Only a page in your own menu can be a shortcut.' }
    label = target.label
    if (!(prefs.shortcuts?.[place] ?? []).includes(href) && (prefs.shortcuts?.[place]?.length ?? 0) >= MAX_SHORTCUTS)
      return { ok: false, message: `${placeLabel(place)} already has ${MAX_SHORTCUTS} shortcuts. Take one off first.` }
  }
  const next = { ...prefs, shortcuts: setShortcut(prefs.shortcuts, place, href, on) }
  // A Dashboard square that is taken off also leaves the person's Dashboard order.
  if (!on && place === 'dashboard' && next.dashboard?.order) next.dashboard = { ...next.dashboard, order: next.dashboard.order.filter(k => k !== dashShortcutKey(href)) }
  const { error } = await admin.from('profiles').update({ ui_prefs: parsePrefs(next) }).eq('id', user.id)
  if (error) return { ok: false, message: 'That shortcut could not be saved. Try again.' }
  revalidatePath('/', 'layout')
  return { ok: true, message: on ? `${label} is on ${placeLabel(place) === 'My Plate' ? 'My Plate' : `the ${placeLabel(place)}`}.` : `Taken off ${placeLabel(place) === 'My Plate' ? 'My Plate' : `the ${placeLabel(place)}`}.` }
}

/**
 * Saves the left menu as the person dragged it (Trae, 12/16/26): the order of every entry, the section each one sits in,
 * and what they hid. It only changes what they see; the menu itself still comes from buildNav. Only their own row.
 */
export async function saveNavLayout(layout: unknown, hidden: unknown): Promise<ShortcutResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, message: 'The menu could not be saved.' }
  const admin = createAdminClient()
  const { data: now } = await admin.from('profiles').select('ui_prefs').eq('id', user.id).maybeSingle()
  const prefs = parsePrefs(now?.ui_prefs)
  const hide = Array.isArray(hidden) ? hidden.filter((k): k is string => typeof k === 'string' && k !== '/settings') : prefs.nav?.hidden ?? []
  const next = parsePrefs({ ...prefs, navLayout: layout, nav: { order: prefs.nav?.order ?? [], hidden: hide } })
  const { error } = await admin.from('profiles').update({ ui_prefs: next }).eq('id', user.id)
  if (error) return { ok: false, message: 'The menu could not be saved. Try again.' }
  revalidatePath('/', 'layout')
  return { ok: true, message: 'Menu saved.' }
}
