/**
 * Load the Titan facility profiles (pulled by ~/rps-titan/titan_profiles.py) into con_site_titan, and fill
 * blanks on con_sites (state facility ID, store phone, county) from them. Never overwrites a value already
 * on a site; a facility ID that differs from ours is only reported.
 *
 *   npx tsx --env-file=.env.local scripts/import-titan-sites.mts <profiles.json> [--apply]
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { cleanTitanRecord, stateFacilityId, sameFacilityId } from '../lib/site-titan'

const COMPANY = 'f3d06874-2e21-40f3-a7d0-a1d86bad02e7'
const [file] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const apply = process.argv.includes('--apply')
if (!file) throw new Error('usage: import-titan-sites.mts <profiles.json> [--apply]')

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
type Raw = { store: string; fac: number; tankInfo?: unknown; facilityinfo?: unknown; atg?: unknown; rd?: unknown; vr?: unknown }
const isErr = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v) && '_error' in (v as object)
const profiles = Object.values(JSON.parse(readFileSync(file, 'utf8')) as Record<string, Raw>)

const rows = []
for (const p of profiles) {
  if (isErr(p.facilityinfo)) continue
  const rec = cleanTitanRecord({ ...p, tankInfo: isErr(p.tankInfo) ? undefined : p.tankInfo, atg: isErr(p.atg) ? undefined : p.atg, rd: isErr(p.rd) ? undefined : p.rd })
  rows.push({
    company_id: COMPANY,
    site_number: rec.site_number,
    titan_facility_id: rec.titan_facility_id,
    state_facility_id: rec.state_facility_id,
    facility: rec.facility,
    tanks: rec.tanks,
    atg: rec.atg,
    release_detection: rec.release_detection,
    contacts: rec.contacts,
    raw: { tankInfo: p.tankInfo ?? null, facilityinfo: p.facilityinfo ?? null, atg: p.atg ?? null, rd: p.rd ?? null, vr: p.vr ?? null },
    pulled_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
}
console.log(`${rows.length} Titan facilities (${profiles.length - rows.length} without facility info)`)

// con_sites blanks
type Site = { id: string; site_number: string; state: string | null; state_facility_id: string | null; phone: string | null; county: string | null }
const sites: Site[] = []
for (let from = 0; ; from += 1000) {
  const { data, error } = await admin.from('con_sites').select('id, site_number, state, state_facility_id, phone, county').eq('company_id', COMPANY).order('id').range(from, from + 999)
  if (error) throw error
  sites.push(...(data as Site[]))
  if (!data || data.length < 1000) break
}
const key = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
const bySite = new Map<string, Site[]>()
for (const s of sites) if (s.site_number) bySite.set(key(s.site_number), [...(bySite.get(key(s.site_number)) ?? []), s])

const updates: { id: string; site: string; set: Partial<Site> }[] = []
const differ: string[] = []
for (const r of rows) {
  const f = r.facility
  for (const s of bySite.get(key(r.site_number)) ?? []) {
    if (s.state && f.state && s.state !== f.state) continue          // a different store under the same number
    const set: Partial<Site> = {}
    const fid = stateFacilityId(r.state_facility_id, s.state ?? f.state)
    if (fid && !s.state_facility_id) set.state_facility_id = fid
    else if (fid && s.state_facility_id && !sameFacilityId(fid, s.state_facility_id)) differ.push(`${r.site_number}: ours ${s.state_facility_id}, Titan ${r.state_facility_id}`)
    if (f.phone && !s.phone) set.phone = f.phone
    if (f.county && !s.county) set.county = f.county
    if (Object.keys(set).length) updates.push({ id: s.id, site: r.site_number, set })
  }
}
const n = (k: keyof Site) => updates.filter(u => k in u.set).length
console.log(`con_sites blanks to fill: facility ID ${n('state_facility_id')}, store phone ${n('phone')}, county ${n('county')} (${updates.length} site rows)`)
console.log(`facility IDs that differ (left as they are): ${differ.length}\n  ${differ.join('\n  ')}`)

if (!apply) { console.log('dry run: add --apply to write'); process.exit(0) }

for (let i = 0; i < rows.length; i += 50) {
  const { error } = await admin.from('con_site_titan').upsert(rows.slice(i, i + 50), { onConflict: 'company_id,titan_facility_id' })
  if (error) throw error
}
for (const u of updates) {
  const { error } = await admin.from('con_sites').update(u.set).eq('id', u.id).eq('company_id', COMPANY)
  if (error) throw error
}
console.log(`saved ${rows.length} Titan facilities, filled ${updates.length} site rows`)
