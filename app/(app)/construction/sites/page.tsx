import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { SiteLookup, type LookupSite } from '@/components/construction/site-lookup'
import { CHART_SITE_TABLE, siteKey } from '@/lib/tank-charts'

/**
 * Site Lookup — one box to find any site by number, street, city or brand.
 * Pulls every site the app knows about into one list: con_sites (the site
 * records, with addresses), con_permit_sites (store phone) and every site
 * number that has ever had a job, so a number with no site record still shows.
 * Last comes con_directory_sites — every open store in the service area from the
 * 7-Eleven store directory — so a store we have never worked at can still be found.
 */
export default async function SiteLookupPage() {
  const { company_id } = await requireConstruction()
  const admin = createAdminClient()

  const [{ data: sites }, { data: permitSites }, { data: customers }] = await Promise.all([
    admin.from('con_sites').select('id, customer_id, site_number, store_brand, address, city, state, zip, alt_number').eq('company_id', company_id).order('site_number').order('id').range(0, 999),
    admin.from('con_permit_sites').select('site_number, brand, address, city, state, zip, store_phone').eq('company_id', company_id).range(0, 999),
    admin.from('con_customers').select('id, name').eq('company_id', company_id),
  ])

  // con_jobs is past Supabase's 1000-rows-per-request cap — read it a page at a time.
  type JobRow = { site_number: string | null; stage: string | null; gas_brand: string | null; date_received: string | null }
  const jobs: JobRow[] = []
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await admin.from('con_jobs').select('site_number, stage, gas_brand, date_received')
      .eq('company_id', company_id).not('site_number', 'is', null).order('id').range(from, from + 999)
    if (!data?.length) break
    jobs.push(...(data as JobRow[]))
    if (data.length < 1000) break
  }

  // con_sites can pass the 1000-row cap too — read the rest a page at a time.
  const allSites = [...(sites ?? [])]
  for (let from = 1000; allSites.length === from && from < 20000; from += 1000) {
    const { data } = await admin.from('con_sites').select('id, customer_id, site_number, store_brand, address, city, state, zip, alt_number')
      .eq('company_id', company_id).order('site_number').order('id').range(from, from + 999)
    if (!data?.length) break
    allSites.push(...data)
  }

  // Store directory (reference list). The table may not exist on an older database — then it is just empty.
  type DirRow = { site_number: string; brand: string | null; alt_number: string | null; owner: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null }
  const directory: DirRow[] = []
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await admin.from('con_directory_sites').select('site_number, brand, alt_number, owner, address, city, state, zip, phone')
      .eq('company_id', company_id).order('site_number').range(from, from + 999)
    if (!data?.length) break
    directory.push(...(data as DirRow[]))
    if (data.length < 1000) break
  }

  const custName = new Map((customers ?? []).map(c => [c.id, c.name as string]))
  const key = (s: string) => s.trim().toUpperCase()
  // A Speedway written with both numbers ("2869 / 45968", "2868/45967 Speedway") is the
  // 7-Eleven store 45968 — file it under that number and keep the Speedway number as an alias.
  const canon = (raw: string) => {
    const sn = raw.trim()
    const m = sn.match(/^(\d{3,4})\s*\/\s*(\d{5})(?:\s+speedway)?$/i)
    return m ? { sn: m[2], alt: `Speedway ${m[1]}` } : { sn, alt: null as string | null }
  }
  const byKey = new Map<string, LookupSite>()
  // A site's other number(s) (con_sites.alt_number: "11009", or "11009, 2869"). A job or permit filed under one
  // counts toward the site, and the number is listed and searchable on its row (Trae, 12/8/26).
  const aliasOf = new Map<string, string>()
  for (const s of allSites) {
    if (!s.site_number || !s.alt_number) continue
    for (const a of String(s.alt_number).split(/[,;/]/)) if (a.trim()) aliasOf.set(key(a), key(canon(s.site_number).sn))
  }
  const real = (k: string) => aliasOf.get(k) ?? k

  for (const s of allSites) {
    if (!s.site_number) continue
    const c = canon(s.site_number)
    const k = key(c.sn)
    const prev = byKey.get(k)
    // the same number can be on file twice — keep the one that has an address
    if (prev && (prev.address || !s.address)) { prev.alt ??= c.alt; continue }
    byKey.set(k, {
      alt: [c.alt ?? prev?.alt, s.alt_number ? `also ${String(s.alt_number).trim()}` : null].filter(Boolean).join(' · ') || null,
      site_number: c.sn, brand: s.store_brand, address: s.address, city: s.city, state: s.state, zip: s.zip,
      phone: null, customer: s.customer_id ? custName.get(s.customer_id) ?? null : null,
      edit_href: s.customer_id ? `/construction/customers/${s.customer_id}/sites/${s.id}` : null,
      jobs: 0, open_jobs: 0, last_job: null,
    })
  }
  const blank = (site_number: string): LookupSite => ({
    site_number, brand: null, address: null, city: null, state: null, zip: null, phone: null, customer: null, edit_href: null, jobs: 0, open_jobs: 0, last_job: null,
  })
  for (const p of permitSites ?? []) {
    if (!p.site_number) continue
    const k = real(key(p.site_number))
    const row = byKey.get(k) ?? blank(p.site_number.trim())
    row.brand ??= p.brand; row.address ??= p.address; row.city ??= p.city; row.state ??= p.state; row.zip ??= p.zip
    row.phone = p.store_phone ?? row.phone
    byKey.set(k, row)
  }
  for (const j of jobs) {
    const c = canon(j.site_number ?? '')
    const sn = c.sn
    if (!sn) continue
    const k = real(key(sn))
    const row = byKey.get(k) ?? blank(sn)
    row.alt ??= c.alt
    row.brand ??= j.gas_brand
    row.jobs += 1
    if (j.stage !== 'complete') row.open_jobs += 1
    if (j.date_received && (!row.last_job || j.date_received > row.last_job)) row.last_job = j.date_received
    byKey.set(k, row)
  }

  // Store directory last: fills in what is missing on a site we already have, and adds the
  // stores we have never worked at. A site on file under a combined number
  // ("2868/45967 Speedway") already covers its directory store, so that one is not added twice.
  const onFile = new Set<string>()
  for (const k of byKey.keys()) for (const m of k.match(/\d{5}/g) ?? []) onFile.add(m)
  for (const d of directory) {
    const sn = (d.site_number ?? '').trim()
    if (!sn) continue
    const k = key(sn)
    let row = byKey.get(k)
    if (!row) {
      if (onFile.has(sn) || aliasOf.has(k)) continue
      row = blank(sn)
      row.customer = d.owner
      byKey.set(k, row)
    }
    row.brand ??= d.brand; row.address ??= d.address; row.city ??= d.city; row.state ??= d.state; row.zip ??= d.zip
    row.phone ??= d.phone
    row.alt ??= d.alt_number
  }

  // Tank charts tied to each site (one per chart, however many tanks it is linked for).
  const { data: chartLinks } = await admin.from(CHART_SITE_TABLE).select('tank_chart_id, site_key').eq('company_id', company_id).limit(5000)
  const chartsOf = new Map<string, Set<string>>()
  for (const l of chartLinks ?? []) if (l.site_key) chartsOf.set(l.site_key, (chartsOf.get(l.site_key) ?? new Set()).add(l.tank_chart_id))
  for (const r of byKey.values()) r.charts = chartsOf.get(siteKey(r.site_number) ?? '')?.size ?? 0

  // Sites 7-Eleven's Titan has a record for (the site file shows it).
  const { data: titanSites } = await admin.from('con_site_titan').select('site_key').eq('company_id', company_id).limit(5000)
  const inTitan = new Set((titanSites ?? []).map(t => t.site_key as string))
  for (const r of byKey.values()) r.titan = inTitan.has(siteKey(r.site_number) ?? '')

  const rows = [...byKey.values()].sort((a, b) => a.site_number.localeCompare(b.site_number, undefined, { numeric: true }))

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="rp-title">
            Site Lookup
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">{rows.length} sites · type a site number, street, city or brand</p>
        </div>
        <Link href="/construction" className="text-sm text-gray-500 hover:text-gray-700">← Construction</Link>
      </div>
      <SiteLookup sites={rows} />
    </div>
  )
}
