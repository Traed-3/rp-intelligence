import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildNav } from '@/lib/nav-items'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { hasRpmail } from '@/lib/rpmail/has'
import { loadUiPrefs, type UiPrefs } from '@/lib/ui-prefs'
import { shortcutTargets, shortcutsFor, type ShortcutPlace, type ShortcutTarget } from '@/lib/shortcuts'

/**
 * A person's shortcuts on one place, limited to pages still in their own menu (built exactly as the side menu builds it).
 * Pass `prefs` when the page already loaded them. Nothing is looked up when they have none there.
 */
export async function loadShortcuts(admin: SupabaseClient, profile: { id: string; company_id: string; role: string }, place: ShortcutPlace, prefs?: UiPrefs): Promise<ShortcutTarget[]> {
  const p = prefs ?? await loadUiPrefs(admin, profile.id)
  if (!p.shortcuts?.[place]?.length) return []
  const [{ data: blocks }, complianceGranted, rpmail] = await Promise.all([
    admin.from('profile_module_blocks').select('module').eq('profile_id', profile.id),
    hasComplianceGrant(admin, profile.company_id, profile.id),
    hasRpmail(admin, profile.id),
  ])
  const { sidebar, surveyOnly } = buildNav({ role: profile.role, userId: profile.id, blockedModules: (blocks ?? []).map(b => b.module), complianceGranted, hasRpmail: !!rpmail })
  return surveyOnly ? [] : shortcutsFor(p.shortcuts, place, shortcutTargets(sidebar))
}
