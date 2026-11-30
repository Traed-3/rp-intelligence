'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canUseFieldSurveys } from '@/lib/field-surveys'
import { type SiteHit, siteHits } from '@/lib/site-survey'
import { SITE_COLS } from '@/lib/form-sites'


/**
 * Site search for any form's Site # box (components/forms/site-picker.tsx): Construction's site list by store number,
 * street, city or brand. Anyone with Forms access may search; an error or no access is just "no matches".
 */
export async function findFormSites(q: string): Promise<SiteHit[]> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const admin = createAdminClient()
    const { data: p } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
    if (!p || !canUseFieldSurveys(p)) return []
    // Letters, digits, spaces, dash, dot, #, & only: the text goes into a filter string.
    const text = String(q ?? '').replace(/[^A-Za-z0-9 .#&'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (text.length < 2) return []
    const like = `%${text.replace(/[%_]/g, '')}%`
    const base = () => admin.from('con_sites').select(SITE_COLS).eq('company_id', p.company_id)
    const [byNumber, byPlace] = await Promise.all([
      base().ilike('site_number', like).limit(30),
      /^[\d-]+$/.test(text) && text.length < 4 ? Promise.resolve({ data: [] }) : base().or(`address.ilike.${JSON.stringify(like)},city.ilike.${JSON.stringify(like)},store_brand.ilike.${JSON.stringify(like)}`).limit(30),
    ])
    return siteHits([...(byNumber.data ?? []), ...(byPlace.data ?? [])], text).slice(0, 10)
  } catch { return [] }
}
