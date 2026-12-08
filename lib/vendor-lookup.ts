/**
 * Concrete Vendor Lookup (server only): turn whatever was typed (a site number, a street address, or just a city)
 * into a point on the map, then measure how far each vendor's plant and each past pour is from it.
 *
 * Address lookup is free and needs no key: US Census geocoder for street addresses, OpenStreetMap for towns.
 * Distances are straight-line miles, so a truck's drive is a bit longer.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type LatLng = { lat: number; lng: number }

export type Place = LatLng & {
  /** What we matched, in words: "40043 · 8005 Sudley Rd, Manassas, VA" or "Culpeper, VA". */
  label: string
  kind: 'site' | 'address' | 'city'
  site_number?: string
}

export function milesBetween(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

// RPS works VA / MD / DC / WV / PA / DE — lean town-name matches toward home so "Winchester" is not Massachusetts.
const HOME_BOX = '-83.7,41.0,-74.6,36.4'

async function census(q: string): Promise<LatLng | null> {
  try {
    const r = await fetch(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(10_000) })
    const j = await r.json() as { result?: { addressMatches?: { coordinates?: { x: number; y: number } }[] } }
    const c = j.result?.addressMatches?.[0]?.coordinates
    if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) return { lat: c.y, lng: c.x }
  } catch { /* fall through */ }
  return null
}

async function osm(q: string, homeOnly: boolean): Promise<(LatLng & { name: string }) | null> {
  try {
    const box = `&viewbox=${HOME_BOX}${homeOnly ? '&bounded=1' : ''}`
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&addressdetails=1${box}&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'rp-intelligence-vendor-lookup/1.0' }, signal: AbortSignal.timeout(10_000),
    })
    const j = await r.json() as { lat: string; lon: string; display_name?: string; address?: Record<string, string> }[]
    const hit = j[0]
    if (!hit) return null
    const a = hit.address ?? {}
    const town = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality ?? a.county
    const st = a['ISO3166-2-lvl4']?.replace('US-', '') ?? a.state
    const street = [a.house_number, a.road].filter(Boolean).join(' ')
    const name = [street || null, town, st].filter(Boolean).join(', ') || (hit.display_name ?? q)
    return { lat: Number(hit.lat), lng: Number(hit.lon), name }
  } catch { return null }
}

/** A street address or a town name → a point. */
export async function geocodePlace(q: string): Promise<(LatLng & { name: string }) | null> {
  const text = q.trim()
  if (text.length < 3) return null
  if (/^\d+\s+\S/.test(text)) {
    const c = await census(text)
    if (c) return { ...c, name: text }
  }
  return (await osm(text, true)) ?? (await osm(text, false))
}

type SiteRow = { id?: string; site_number: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; lat?: number | null; lng?: number | null }

const clean = (s: string | null | undefined) => (s ?? '').normalize('NFKC').trim()
function siteAddress(s: SiteRow): string {
  const cityLine = [clean(s.city), [clean(s.state), clean(s.zip).slice(0, 5)].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [clean(s.address), cityLine].filter(Boolean).join(', ')
}

const BRANDS = /^(7-?eleven|7-?11|sei|sunoco|wawa|sheetz|global|shell|exxon|citgo|liberty|bp|mobil)\s+/i

/** One spelling for a site number: "SU -1800 (80015635)" = SU1800, "0662" = 662, "su 408" = SU408. */
function siteKey(n: string): string {
  return n.toUpperCase().replace(/\(.*?\)/g, '').replace(/[^A-Z0-9]/g, '').replace(/^SUNOCO/, 'SU').replace(/^([A-Z]*)0+(?=\d)/, '$1')
}

async function findSite(admin: SupabaseClient, companyId: string, typed: string): Promise<SiteRow | null> {
  const brand = BRANDS.exec(typed)?.[1] ?? null
  const token = typed.replace(BRANDS, '').trim()
  const digits = token.replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length < 2) return null
  const want = siteKey(token)
  const wants = new Set([want, /^SU/.test(want) ? want : `SU${want}`])
  if (/^su/i.test(brand ?? '')) { wants.clear(); wants.add(`SU${want.replace(/^SU/, '')}`) }
  const [{ data: sites }, { data: permitSites }] = await Promise.all([
    admin.from('con_sites').select('id, site_number, store_brand, address, city, state, zip, lat, lng').eq('company_id', companyId).ilike('site_number', `%${digits}%`).limit(200),
    admin.from('con_permit_sites').select('site_number, brand, address, city, state, zip').eq('company_id', companyId).ilike('site_number', `%${digits}%`).limit(200),
  ])
  const all = [...(sites ?? []).map(s => ({ ...s, brand: s.store_brand as string | null })), ...(permitSites ?? []).map(s => ({ ...s, brand: s.brand as string | null }))] as (SiteRow & { brand: string | null })[]
  const brandOk = (s: { brand: string | null }) => !brand || /^su/i.test(brand) || new RegExp(brand.replace(/[^a-z0-9]/gi, '.?').slice(0, 5), 'i').test(s.brand ?? '')
  // the same number can be on file twice; prefer the typed spelling, then a row that has an address
  const rank = (s: SiteRow) => (siteKey(clean(s.site_number)) === want ? 0 : 2) + (s.address && s.city ? 0 : 1)
  return all.filter(s => wants.has(siteKey(clean(s.site_number))) && brandOk(s) && (s.address || s.city)).sort((a, b) => rank(a) - rank(b))[0] ?? null
}

/**
 * Work out where the typed text is. Tries, in order: a site number on file (alone, or at the front of
 * "40043 8005 Sudley Rd"), a street address, then a town — using the state our own sites are in for that town.
 */
export async function resolvePlace(admin: SupabaseClient, companyId: string, raw: string): Promise<Place | null> {
  const q = raw.normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!q) return null

  // 1. a site number — the whole box, or the first word or two of it
  const words = q.split(' ')
  const tokens = [q, words[0], words.slice(0, 2).join(' ')].filter((t, i, a) => /\d/.test(t) && t.length <= 18 && a.indexOf(t) === i)
  for (const token of tokens) {
    if (/^\d+$/.test(token) && words.length > 1 && token === words[0] && /^[A-Za-z]/.test(words[1] ?? '') && token.length < 5) continue // "280 Garrisonville Rd" is a street number, not a site
    const site = await findSite(admin, companyId, token)
    if (!site) continue
    const addr = siteAddress(site)
    const label = `${clean(site.site_number)} · ${addr}`
    if (site.lat != null && site.lng != null) return { lat: site.lat, lng: site.lng, label, kind: 'site', site_number: clean(site.site_number) }
    const hit = (await geocodePlace(addr)) ?? (await geocodePlace([clean(site.city), clean(site.state)].filter(Boolean).join(', ')))
    if (!hit) continue
    if (site.id) await admin.from('con_sites').update({ lat: hit.lat, lng: hit.lng }).eq('id', site.id).eq('company_id', companyId)
    return { lat: hit.lat, lng: hit.lng, label, kind: 'site', site_number: clean(site.site_number) }
  }

  // 2. a street address
  if (/^\d+\s+\S/.test(q)) {
    const hit = await geocodePlace(q)
    if (hit) return { lat: hit.lat, lng: hit.lng, label: hit.name, kind: 'address' }
  }

  // 3. a town. If we have sites there, use their state ("Berryville" → "Berryville, VA").
  const hasState = /,\s*[A-Za-z]{2}\b|\b(VA|MD|WV|DC|PA|DE|NC)\b/i.test(q)
  if (!hasState && !/\d/.test(q)) {
    const { data: inTown } = await admin.from('con_sites').select('state').eq('company_id', companyId).ilike('city', q).not('state', 'is', null).limit(200)
    const tally = new Map<string, number>()
    for (const r of inTown ?? []) { const st = clean(r.state).toUpperCase(); if (st) tally.set(st, (tally.get(st) ?? 0) + 1) }
    const st = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (st) {
      const hit = await geocodePlace(`${q}, ${st}`)
      if (hit) return { lat: hit.lat, lng: hit.lng, label: hit.name, kind: 'city' }
    }
  }
  const hit = await geocodePlace(q)
  return hit ? { lat: hit.lat, lng: hit.lng, label: hit.name, kind: /^\d/.test(q) ? 'address' : 'city' } : null
}

/** Called when a vendor is saved: where is its yard / plant? Null when there is nothing to look up. */
export async function geocodeVendor(v: { address: string | null; city: string | null; state: string | null; zip: string | null }): Promise<LatLng | null> {
  if (!v.city && !v.zip) return null
  const street = v.address && !/^p\.?\s*o\.?\s*box/i.test(v.address) ? v.address : null
  const cityLine = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const hit = (street ? await geocodePlace(`${street}, ${cityLine}`) : null) ?? (await geocodePlace(cityLine))
  return hit ? { lat: hit.lat, lng: hit.lng } : null
}

/** Techs see the lookup without dollar figures: drop "$183.55/CY", "$1,240" and the like from a job line. */
// Fails closed: if anything that still looks like money is left after the "$123" figures come out ("$ 175", "USD",
// "175 dollars", "per yard", "1.2k"), the whole line is hidden rather than risk showing a price.
const MONEYISH = /\$|\busd\b|dollar|\bbucks?\b|\bper\s+(?:yd|yard|cy|load|ton|hour|hr)\b|\b\d+(?:\.\d+)?\s*k\b|\bprice|\bcost/i
export const noMoney = (t: string | null) => {
  const out = (t ?? '').replace(/\s*\+?\$\d+(?:,\d{3})*(?:\.\d+)?(?:\s*\/\s*[A-Za-z]{1,4})?/g, '').replace(/\(\s+/g, '(').replace(/\s{2,}/g, ' ').trim()
  return MONEYISH.test(out) ? '' : out
}
