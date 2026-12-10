/**
 * The state's UST facility ID for a site (VA DEQ tank facility ID, MDE facility ID, WVDEP facility ID), so the hydro
 * test form fills it in. It lives on con_sites.state_facility_id (with the county); about 700 VA / MD / WV sites were
 * loaded 2026-12-10 from VA DEQ's daily tank registry and EPA's UST Finder. A site without one is looked up live by
 * its street address the first time a test starts there, and the answer is kept on the site.
 */
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>
export type Facility = { id: string; name: string; address: string; city: string; zip: string | null; county: string | null; open: number }
export type SiteAddress = { id?: string | null; address: string | null; city: string | null; zip?: string | null; state: string | null }

const VA_DEQ = 'https://gisdata.deq.virginia.gov/arcgis/rest/services/public/EDMA/MapServer/102/query'
const EPA_UST = 'https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/UST_Finder_Feature_Layer_2/FeatureServer/0/query'
const EPA_STATE: Record<string, string> = { MD: 'Maryland', WV: 'West Virginia' }
export const FACILITY_ID_STATES = ['VA', 'MD', 'WV'] as const

const TYPES: Record<string, string> = {
  street: 'st', st: 'st', road: 'rd', rd: 'rd', avenue: 'ave', ave: 'ave', av: 'ave', boulevard: 'blvd', blvd: 'blvd', drive: 'dr', dr: 'dr',
  lane: 'ln', ln: 'ln', court: 'ct', ct: 'ct', parkway: 'pkwy', pkwy: 'pkwy', turnpike: 'tpke', tpke: 'tpke', pike: 'pike', pk: 'pike',
  place: 'pl', pl: 'pl', circle: 'cir', cir: 'cir', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', tr: 'trl', plaza: 'plz', plz: 'plz',
  highway: 'hwy', hwy: 'hwy', route: 'rt', rte: 'rt', rt: 'rt', way: 'way', wy: 'way', square: 'sq', sq: 'sq', center: 'ctr', ctr: 'ctr',
}
const DIRS: Record<string, string> = { north: 'n', south: 's', east: 'e', west: 'w', n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' }
const NAMES: Record<string, string> = { saint: 'st', mount: 'mt', fort: 'ft' }   // in a street name: "Saint Germaine" = "St Germain"
const TYPE_SET = new Set(Object.values(TYPES)), DIR_SET = new Set(Object.values(DIRS))

/** House number and street words, the street type and directions dropped: "12080 Glade Drive" → { num: '12080', words: ['glade'] }. */
export function streetKey(address: string | null | undefined): { num: string; words: string[] } | null {
  let a = (address ?? '').normalize('NFKC').toLowerCase()
  a = a.replace(/\(.*$/, ' ').split(/\b(?:suite|ste|unit|bldg|p\.?\s?o\.? box)\b|#/)[0].replace(/\s(?:&|@|and)\s.*$/, '')
  a = a.replace(/\bjeff(?:erson)? davis (?:hwy|highway)\b/, 'richmond hwy')   // US 1 in Northern VA, renamed 2019–2022
  const toks = a.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  const m = toks[0]?.match(/^(\d+)[a-z]?$/)
  if (!m) return null
  const words: string[] = []
  for (const raw of toks.slice(1)) {
    if (!words.length && (NAMES[raw] || raw === 'st' || raw === 'mt' || raw === 'ft')) { words.push(NAMES[raw] ?? raw); continue }
    const t = DIRS[raw] ?? TYPES[raw] ?? raw
    if (DIR_SET.has(t)) continue
    if (TYPE_SET.has(t) && words.length && t !== 'rt' && t !== 'hwy') break   // the street type ends the name; anything after is noise
    words.push(t)
  }
  return words.length ? { num: m[1], words } : null
}

/** Dice similarity of letter pairs, 0–1: forgives a typo ("Williamsburd" / "Williamsburg"). */
function similar(a: string, b: string): number {
  if (a === b) return 1
  const pairs = (s: string) => { const out: string[] = []; for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out }
  const x = pairs(a), y = pairs(b)
  if (!x.length || !y.length) return 0
  let hit = 0; const left = [...y]
  for (const p of x) { const i = left.indexOf(p); if (i >= 0) { hit++; left.splice(i, 1) } }
  return (2 * hit) / (x.length + y.length)
}
const cityKey = (c: string | null | undefined) => (c ?? '').normalize('NFKC').toLowerCase().split(',')[0].replace(/[^a-z]/g, '')
function sameCity(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = cityKey(a), y = cityKey(b)
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x) || similar(x, y) >= 0.8)
}

/**
 * The one registered facility at this street address, or null. Same house number, the same street (a typo is
 * forgiven), and the same city or ZIP: a street name repeats across a state, so a match in another town is never taken.
 * Where an old closed facility and a new one share the address, the one with tanks in use wins.
 */
export function pickFacility(cands: Facility[], site: SiteAddress): Facility | null {
  const key = streetKey(site.address)
  if (!key) return null
  const zip = (site.zip ?? '').slice(0, 5)
  const hits = cands.filter(f => {
    const k = streetKey(f.address)
    if (!k || k.num !== key.num) return false
    if (k.words[0] !== key.words[0] && similar(k.words.join(' '), key.words.join(' ')) < 0.75) return false
    return sameCity(site.city, f.city) || (!!zip && zip === (f.zip ?? '').slice(0, 5))
  })
  const ids = (list: Facility[]) => new Set(list.map(f => f.id))
  if (ids(hits).size === 1) return hits[0]
  const open = hits.filter(f => f.open > 0)
  return ids(open).size === 1 ? open[0] : null
}

async function arcgis(url: string, params: Record<string, string>): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${url}?${new URLSearchParams({ ...params, returnGeometry: 'false', f: 'json' })}`, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
  if (!res.ok) return []
  const body = await res.json() as { features?: { attributes: Record<string, unknown> }[] }
  return (body.features ?? []).map(f => f.attributes)
}
const s = (v: unknown) => (v == null ? '' : String(v).trim())

/** Look the site up in the state's registry: VA DEQ's own daily list for Virginia, EPA's UST Finder for MD and WV. */
export async function lookupStateFacility(site: SiteAddress): Promise<Facility | null> {
  const st = (site.state ?? '').toUpperCase()
  const key = streetKey(site.address)
  if (!key || !(FACILITY_ID_STATES as readonly string[]).includes(st)) return null   // key.num is digits only: safe in the where clause
  let cands: Facility[]
  if (st === 'VA') {
    const rows = await arcgis(VA_DEQ, { where: `REGISTERED_ADDRESS1 LIKE '${key.num} %'`, outFields: 'TANK_FAC_ID,TANK_FAC_NAME,REGISTERED_ADDRESS1,REGISTERED_CITY,REGISTERED_ZIP_CODE,COUNTY,NUMBER_ACTIVE_UST', resultRecordCount: '200' })
    cands = rows.map(r => ({ id: s(r.TANK_FAC_ID), name: s(r.TANK_FAC_NAME), address: s(r.REGISTERED_ADDRESS1), city: s(r.REGISTERED_CITY), zip: s(r.REGISTERED_ZIP_CODE) || null, county: s(r.COUNTY) || null, open: Number(r.NUMBER_ACTIVE_UST) || 0 }))
  } else {
    const rows = await arcgis(EPA_UST, { where: `State='${EPA_STATE[st]}' AND Address LIKE '${key.num} %'`, outFields: 'Facility_ID,Name,Address,City,County,Zip_Code,Open_USTs', resultRecordCount: '200' })
    cands = rows.map(r => ({ id: s(r.Facility_ID).replace(/^[A-Z]{2}/, ''), name: s(r.Name), address: s(r.Address), city: s(r.City), zip: s(r.Zip_Code) || null, county: s(r.County) || null, open: Number(r.Open_USTs) || 0 }))
  }
  return pickFacility(cands.filter(f => f.id), site)
}

/**
 * Facility ID, county and facility contact for a new test: the site's own (con_sites), else a live registry lookup of the
 * facility ID by address. `save` keeps a looked-up ID on the site so the next test has it without asking again; `lookup:
 * false` skips the registry (the test already has an ID). The contact phone is the CONTACT'S phone, never the store's
 * (Trae, 12/10/26: "its for the facility contact").
 */
export type SiteFacility = { facility_id: string | null; county: string | null; contact: string | null; contact_phone: string | null }
export async function siteFacility(admin: Admin, companyId: string, site: SiteAddress, opts: { save?: boolean; lookup?: boolean } = {}): Promise<SiteFacility> {
  let county: string | null = null, contact: string | null = null, contact_phone: string | null = null
  if (site.id) {
    const { data } = await admin.from('con_sites').select('state_facility_id, county, facility_contact, facility_contact_phone').eq('id', site.id).eq('company_id', companyId).maybeSingle()
    const row = data as { state_facility_id: string | null; county: string | null; facility_contact?: string | null; facility_contact_phone?: string | null } | null
    county = row?.county ?? null
    contact = row?.facility_contact ?? null
    contact_phone = row?.facility_contact_phone ?? null
    if (row?.state_facility_id) return { facility_id: row.state_facility_id, county, contact, contact_phone }
  }
  const f = opts.lookup === false ? null : await lookupStateFacility(site).catch(() => null)
  if (!f) return { facility_id: null, county, contact, contact_phone }
  if (opts.save && site.id) {
    await admin.from('con_sites').update({ state_facility_id: f.id, ...(county ? {} : { county: f.county }) }).eq('id', site.id).eq('company_id', companyId).is('state_facility_id', null)
  }
  return { facility_id: f.id, county: county ?? f.county, contact, contact_phone }
}

/**
 * The contact boxes of a new test. A site with a facility contact on file decides (Trae set them per customer: Sunoco = John
 * Muro, 7-Eleven = David Arnette), with that contact's phone; a site without one keeps what the earlier test there said.
 */
export function contactFor(prior: { facility_contact?: string | null; contact_phone?: string | null }, site: Pick<SiteFacility, 'contact' | 'contact_phone'>): { facility_contact: string | null; contact_phone: string | null } {
  if (site.contact) return { facility_contact: site.contact, contact_phone: site.contact_phone ?? (prior.facility_contact === site.contact ? prior.contact_phone ?? null : null) }
  return { facility_contact: prior.facility_contact ?? null, contact_phone: prior.contact_phone ?? null }
}

/** A facility ID / facility contact / contact phone typed on a report goes onto the site only where the site had none. Never overwrites. */
export async function rememberSiteFacility(admin: Admin, companyId: string, siteId: string | null, facilityId: string | null, contactPhone: string | null = null, contact: string | null = null): Promise<void> {
  if (!siteId) return
  if (contact) await admin.from('con_sites').update({ facility_contact: contact }).eq('id', siteId).eq('company_id', companyId).is('facility_contact', null)
  if (facilityId) await admin.from('con_sites').update({ state_facility_id: facilityId }).eq('id', siteId).eq('company_id', companyId).is('state_facility_id', null)
  if (contactPhone) await admin.from('con_sites').update({ facility_contact_phone: contactPhone }).eq('id', siteId).eq('company_id', companyId).is('facility_contact_phone', null)
}
