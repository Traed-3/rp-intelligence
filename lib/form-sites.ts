import type { SupabaseClient } from '@supabase/supabase-js'
import { type SiteHit, siteHits } from '@/lib/site-survey'

/** Server-side site lookups shared by the field forms (not a server action: callers pass their own admin client). */
export const SITE_COLS = 'site_number, store_brand, address, city, state, zip, customer_id'

/** The one site with exactly this number (brand + address), for filling a new form's header. */
export async function siteByNumber(admin: SupabaseClient, companyId: string, site: string | null): Promise<SiteHit | null> {
  if (!site) return null
  const { data } = await admin.from('con_sites').select(SITE_COLS).eq('company_id', companyId).ilike('site_number', site.replace(/[%_\\]/g, '\\$&')).limit(5)
  return siteHits(data ?? [], site).find(h => h.site_number.toLowerCase() === site.toLowerCase()) ?? null
}
