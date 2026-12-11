import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canReadConstruction, canWriteConstruction, canUseConcreteLookup, canSeeProjectPurchases, type ConProfile } from '@/lib/construction'
import { canUseFieldSurveys, canEditFieldSurveys, isSurveyOnly, surveyOwnOnly } from '@/lib/field-surveys'

/**
 * Server-side guard for construction pages. Returns the caller's profile plus a
 * `canWrite` flag, or redirects away if they may not see the module at all.
 */
export async function requireConstruction(): Promise<ConProfile & { canWrite: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('id, company_id, role')
    .eq('id', user.id)
    .single()

  if (!profile || !canReadConstruction(profile)) redirect('/dashboard')
  // Settings → Users can block a module per person (jcook and cmartinelli for Construction, 10/1/26); honor it here, not just in the sidebar.
  const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
  if (block) redirect('/dashboard')

  return { ...(profile as ConProfile), canWrite: canWriteConstruction(profile) }
}

/**
 * Guard for the Field Survey screens. Wider than requireConstruction(): construction techs and the locked-down
 * field_surveyor role may use surveys without having the Construction module. `ownOnly` = the locked-down role only
 * sees surveys it created.
 */
export async function requireFieldSurveys(): Promise<ConProfile & { canWrite: boolean; surveyOnly: boolean; ownOnly: boolean; fullAccess: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canUseFieldSurveys(profile)) redirect('/dashboard')
  // Forms is its own section: a Construction module block (Settings -> Users) does not take it away.
  return { ...(profile as ConProfile), canWrite: canEditFieldSurveys(profile), surveyOnly: isSurveyOnly(profile.role), ownOnly: surveyOwnOnly(profile.role), fullAccess: canReadConstruction(profile) }
}

/**
 * Guard for the Vendors pages (list, a vendor's page, the Vendors by Area lookup, rate sheets). Wider than requireConstruction():
 * construction techs may open them too (Trae 12/8/26: "I dont see any reason why vendors should be locked"), with
 * vendor prices and receipts showing. Only the construction write roles can change a vendor. `fullAccess` = a
 * construction role, which also gets the links into jobs (job totals stay hidden from techs).
 */
export async function requireVendorAccess(): Promise<ConProfile & { fullAccess: boolean; canWrite: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canUseConcreteLookup(profile)) redirect('/dashboard')
  const fullAccess = canReadConstruction(profile)
  if (fullAccess) {
    // A per-person Construction block (Settings → Users) still applies to the office roles.
    const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
    if (block) redirect('/dashboard')
  }
  return { ...(profile as ConProfile), fullAccess, canWrite: canWriteConstruction(profile) }
}

/**
 * Purchased & Received (/construction/received): the construction roles and the construction techs, read-only.
 * `fullAccess` = a construction role, which also gets the links into the job, the expense and the paperwork.
 */
export async function requireProjectPurchases(): Promise<ConProfile & { fullAccess: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canSeeProjectPurchases(profile)) redirect('/dashboard')
  const fullAccess = canReadConstruction(profile)
  if (fullAccess) {
    const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
    if (block) redirect('/dashboard')
  }
  return { ...(profile as ConProfile), fullAccess }
}
