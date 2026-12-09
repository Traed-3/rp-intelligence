import type { createAdminClient } from '@/lib/supabase/admin'

/** What a job fills on a containment test: site number, facility name (the brand) and the site's address. */
export type JobSite = { site_id: string | null; site_number: string | null; facility_name: string | null; address: string | null; city: string | null; state: string | null; zip: string | null }
export type JobForSite = { id: string; site_id: string | null; site_number: string | null; gas_brand: string | null; facility_address: string | null }

type SiteRow = { id: string; site_number: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; store_brand: string | null }
type DirRow = { site_number: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; brand: string | null; gas_brand: string | null }
const key = (s: string | null | undefined) => (s ?? '').trim().toUpperCase()

/** "street, city, ST zip" on one line. */
export function fullAddress(s: { address: string | null; city: string | null; state: string | null; zip: string | null }): string {
  return [s.address, s.city, [s.state, s.zip].filter(Boolean).join(' ')].map(x => (x ?? '').trim()).filter(Boolean).join(', ')
}

/**
 * Site details for each job. Most jobs are not linked to a site row, so after the job's own link this matches the
 * site list by site number, then the store directory, and last falls back to the address typed on the job.
 */
export async function resolveJobSites(admin: ReturnType<typeof createAdminClient>, companyId: string, jobs: JobForSite[]): Promise<Map<string, JobSite>> {
  const out = new Map<string, JobSite>()
  if (!jobs.length) return out
  const ids = [...new Set(jobs.map(j => j.site_id).filter((x): x is string => !!x))]
  const nums = [...new Set(jobs.flatMap(j => j.site_number ? [j.site_number.trim(), key(j.site_number)] : []))]
  const cols = 'id, site_number, address, city, state, zip, store_brand'
  const [byId, byNum, dir] = await Promise.all([
    ids.length ? admin.from('con_sites').select(cols).eq('company_id', companyId).in('id', ids) : Promise.resolve({ data: [] }),
    nums.length ? admin.from('con_sites').select(cols).eq('company_id', companyId).in('site_number', nums) : Promise.resolve({ data: [] }),
    nums.length ? admin.from('con_directory_sites').select('site_number, address, city, state, zip, brand, gas_brand').eq('company_id', companyId).in('site_number', nums) : Promise.resolve({ data: [] }),
  ])
  const siteById = new Map(((byId.data ?? []) as SiteRow[]).map(s => [s.id, s]))
  const siteByNum = new Map<string, SiteRow>()
  for (const s of (byNum.data ?? []) as SiteRow[]) { const k = key(s.site_number); if (!siteByNum.has(k) || (s.address && !siteByNum.get(k)!.address)) siteByNum.set(k, s) }
  const dirByNum = new Map(((dir.data ?? []) as DirRow[]).map(d => [key(d.site_number), d]))
  for (const j of jobs) {
    const linked = j.site_id ? siteById.get(j.site_id) : undefined
    const site = linked?.address ? linked : (siteByNum.get(key(j.site_number)) ?? linked)
    const d = dirByNum.get(key(j.site_number))
    const src = site?.address ? site : d?.address ? d : null
    out.set(j.id, {
      site_id: site?.id ?? j.site_id ?? null,
      site_number: j.site_number,
      facility_name: j.gas_brand ?? site?.store_brand ?? d?.gas_brand ?? d?.brand ?? null,
      address: src?.address ?? j.facility_address?.replace(/\s+/g, ' ').trim() ?? null,
      city: src?.city ?? null, state: src?.state ?? null, zip: src?.zip ?? null,
    })
  }
  return out
}
