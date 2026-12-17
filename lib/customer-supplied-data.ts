import type { SupabaseClient } from '@supabase/supabase-js'
import { CSI_COLS, type CsiItem } from '@/lib/customer-supplied'
import { jobChoices, type JobChoice } from '@/lib/job-choice'

/** Server-side reads for the customer-supplied pages (callers pass their own admin client, already scoped to a person). */

export type CsiJob = { id: string; site_number: string | null; job_number: string | null; work_order_number: string | null; stage: string; scope_of_work: string | null }

export async function loadCsiItems(admin: SupabaseClient, companyId: string, filter: { jobId?: string; siteNumber?: string; batchId?: string } = {}): Promise<CsiItem[]> {
  const out: CsiItem[] = []
  for (let from = 0; from < 20_000; from += 1000) {
    let q = admin.from('customer_supplied_items').select(CSI_COLS).eq('company_id', companyId)
    if (filter.jobId) q = q.eq('con_job_id', filter.jobId)
    if (filter.siteNumber) q = q.ilike('site_number', filter.siteNumber.replace(/[%_\\]/g, '\\$&'))
    if (filter.batchId) q = q.eq('batch_id', filter.batchId)
    const { data } = await q.order('created_at', { ascending: false }).order('serial_number', { ascending: true }).range(from, from + 999)
    for (const r of data ?? []) out.push({ ...(r as unknown as CsiItem), photos: Array.isArray(r.photos) ? r.photos : [] })
    if (!data || data.length < 1000) break
  }
  return out
}

export async function loadCsiJobs(admin: SupabaseClient, companyId: string, ids: (string | null)[]): Promise<Map<string, CsiJob>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))]
  const map = new Map<string, CsiJob>()
  for (let i = 0; i < want.length; i += 200) {
    const { data } = await admin.from('con_jobs').select('id, site_number, job_number, work_order_number, stage, scope_of_work')
      .eq('company_id', companyId).in('id', want.slice(i, i + 200))
    for (const j of data ?? []) map.set(j.id, j as CsiJob)
  }
  return map
}

/** Open construction jobs for the job picker (finished ones are found by typing the site number instead). */
export async function openJobChoices(admin: SupabaseClient, companyId: string, keepId?: string | null): Promise<JobChoice[]> {
  const { data } = await admin.from('con_jobs').select('id, site_number, job_number, work_order_number, gas_brand, stage, scope_of_work')
    .eq('company_id', companyId).neq('stage', 'complete').order('site_number').limit(1000)
  const rows = data ?? []
  if (keepId && !rows.some(r => r.id === keepId)) {
    const { data: one } = await admin.from('con_jobs').select('id, site_number, job_number, work_order_number, gas_brand, stage, scope_of_work')
      .eq('company_id', companyId).eq('id', keepId).maybeSingle()
    if (one) rows.unshift(one)
  }
  return jobChoices(rows)
}

/** Names for the "Received by" / "Delivered by" boxes and places things have been kept, for the type-ahead lists. */
export async function csiSuggestions(admin: SupabaseClient, companyId: string) {
  const [{ data: people }, { data: locs }, { data: used }] = await Promise.all([
    admin.from('profiles').select('full_name').eq('company_id', companyId).eq('is_active', true).not('full_name', 'is', null).order('full_name').limit(300),
    admin.from('stock_locations').select('name, kind').eq('company_id', companyId).eq('active', true).neq('kind', 'truck').limit(100),
    admin.from('customer_supplied_items').select('storage_location, shipped_by').eq('company_id', companyId).order('created_at', { ascending: false }).limit(500),
  ])
  const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.map(x => (x ?? '').trim()).filter(Boolean))]
  return {
    people: uniq((people ?? []).map(p => p.full_name as string)),
    places: uniq([...(used ?? []).map(u => u.storage_location as string | null), ...(locs ?? []).map(l => l.name as string)]).slice(0, 40),
    shippers: uniq(['M&M', 'Gilbarco', 'Wayne', ...(used ?? []).map(u => u.shipped_by as string | null)]).slice(0, 30),
  }
}
