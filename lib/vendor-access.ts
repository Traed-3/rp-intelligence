import type { SupabaseClient } from '@supabase/supabase-js'
import { canReadConstruction, canUseConcreteLookup, canWriteConstruction, type ConProfile } from '@/lib/construction'

export type VendorAccess = { profile: ConProfile; fullAccess: boolean; canWrite: boolean }

/**
 * The ONE access rule for the Vendors pages, the "Search the web" route and "Save to vendors" (security review 12/14/26:
 * the save had skipped the module block). Null = no access: not a construction role or construction tech, or a construction
 * role whose Construction module is blocked for them (Settings → Users, a profile_module_blocks row). Techs have no
 * Construction module to block; they read the lookup and never write. `canWrite` = may add or change a vendor.
 */
export async function vendorAccessFor(admin: SupabaseClient, userId: string): Promise<VendorAccess | null> {
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', userId).single()
  if (!profile || !canUseConcreteLookup(profile)) return null
  const fullAccess = canReadConstruction(profile)
  if (fullAccess) {
    const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', userId).eq('module', 'construction').maybeSingle()
    if (block) return null
  }
  return { profile: profile as ConProfile, fullAccess, canWrite: canWriteConstruction(profile) }
}
