import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildNav, flatNav } from '@/lib/nav-items'
import { roleMayVisit, isLockedRole } from '@/lib/role-access'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { hasRpmail } from '@/lib/rpmail/has'
import type { WrittenGuide } from '@/lib/help-guides/types'

// Technical Help shows a written guide only to someone who can open the pages it describes. The test is the person's
// own menu, built exactly as the side menu builds it (role, blocked modules, DQF access), so the two cannot disagree.
export async function helpViewer() {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user) return { role: undefined as string | undefined, menu: new Set<string>() }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).maybeSingle()
  if (!profile) return { role: undefined as string | undefined, menu: new Set<string>() }
  const [{ data: blocks }, complianceGranted, rpmail] = await Promise.all([
    admin.from('profile_module_blocks').select('module').eq('profile_id', profile.id),
    hasComplianceGrant(admin, profile.company_id, profile.id),
    hasRpmail(admin, profile.id),
  ])
  const { sidebar } = buildNav({ role: profile.role, userId: profile.id, blockedModules: (blocks ?? []).map(b => b.module), complianceGranted, hasRpmail: !!rpmail })
  // A split line (Crew Board / Dispatch) counts both of its pages.
  return { role: profile.role as string | undefined, menu: new Set(flatNav(sidebar).flatMap(i => [i.href, ...(i.parts ?? []).map(p => p.href)])) }
}

export type HelpViewer = Awaited<ReturnType<typeof helpViewer>>

export const maySeeGuide = (who: HelpViewer, g: WrittenGuide) =>
  !!who.role && !(g.officeOnly && isLockedRole(who.role)) && ((g.needs.nav ?? []).some(h => who.menu.has(h)) || (!!g.needs.path && roleMayVisit(who.role, g.needs.path)))
