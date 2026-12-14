/**
 * Vendors by Area (Trae, 12/11/26: "instead of having 3 different tabs in vendors lets make one that says concrete,
 * disposal, vactruck by area and then have a dropdown or just selection of what your looking for").
 * One lookup page (/construction/vendors/lookup?type=...) for three kinds of vendor. Rules only; no database here.
 *
 * "Near" is judged two ways, the same for every type: how far the vendor's plant / yard / landfill is (con_vendors.lat/lng),
 * and how close we have used them before (con_vendor_usage rows that are not "RATE - " lines).
 */
import { milesBetween, type Place } from '@/lib/vendor-lookup'
import type { RateLine } from '@/lib/vendor-rates'

export const AREA_TYPES = ['concrete', 'disposal', 'vac-truck'] as const
export type AreaType = typeof AREA_TYPES[number]

export type AreaTypeInfo = {
  /** Button text */
  label: string
  /** con_vendors.category it shows */
  category: string
  /** A plant / yard or a past job this close counts as "in the area" */
  nearMi: number
  /** Under the title */
  blurb: string
  /** "every <noun> vendor on file" */
  noun: string
}

export const AREA_TYPE_INFO: Record<AreaType, AreaTypeInfo> = {
  concrete: { label: 'Concrete', category: 'concrete', nearMi: 30, noun: 'concrete', blurb: 'Ready mix, mobile mix and concrete subs: the closest plants, who we used nearby, and the last price.' },
  // Roll-off companies, concrete haul-away, landfills and recycling yards.
  disposal: { label: 'Disposal', category: 'disposal', nearMi: 40, noun: 'disposal', blurb: 'Roll-off dumpsters, haul-away, landfills and recycling yards: the closest ones and who we used nearby.' },
  // Vac trucks bill portal to portal and travel, so the "near" circle is wider and nobody is left off.
  'vac-truck': { label: 'Vac Truck', category: 'vac truck', nearMi: 60, noun: 'vac truck', blurb: 'Vac truck, hydrovac and frac tank: the closest yards, who we used nearby, and their hourly rates.' },
}

/** Whatever is in ?type= (or an old link's spelling) → one of the three. Nothing or nonsense = concrete. */
export function parseAreaType(raw: string | string[] | null | undefined): AreaType {
  const s = (Array.isArray(raw) ? raw[0] : raw ?? '').toLowerCase().replace(/[^a-z]/g, '')
  if (/^(vac|hydrovac|frac)/.test(s)) return 'vac-truck'
  if (/^(dispos|dump|rolloff|landfill|recycl|haul)/.test(s)) return 'disposal'
  return 'concrete'
}

export type AreaVendor = {
  id: string; name: string; category: string | null; subtype: string | null; contact_name: string | null
  phone: string | null; email: string | null; account_number: string | null; notes: string | null
  address: string | null; city: string | null; state: string | null; zip: string | null
  lat: number | null; lng: number | null; service_area: string | null
}
export type AreaUsage = {
  id: string; vendor_id: string; site_number: string | null; site_address: string | null; lat: number | null; lng: number | null
  used_on: string | null; summary: string | null; amount: number | null; unit_price: number | null; unit: string | null; source: string | null
}
export type AreaRanked = {
  v: AreaVendor
  /** Miles from the place to the vendor's plant / yard */
  plantMi: number | null
  /** Jobs we used them on, closest first (newest first when there is no place) */
  uses: (AreaUsage & { mi: number | null })[]
  /** Closest real job (not a quote) */
  nearUseMi: number | null
  /** The smaller of plantMi and nearUseMi; 9e9 when neither is known */
  score: number
}

export const isQuote = (u: { summary: string | null }) => /^quote/i.test(u.summary ?? '')

/** Closest first, by the nearer of their plant / yard and the closest past job with them. */
export function rankByArea(vendors: AreaVendor[], jobs: AreaUsage[], place: Place | null): AreaRanked[] {
  const byVendor = new Map<string, AreaUsage[]>()
  for (const u of jobs) byVendor.set(u.vendor_id, [...(byVendor.get(u.vendor_id) ?? []), u])
  return vendors.map(v => {
    const plantMi = place && v.lat != null && v.lng != null ? milesBetween(place, { lat: v.lat, lng: v.lng }) : null
    const uses = (byVendor.get(v.id) ?? []).map(u => ({ ...u, mi: place && u.lat != null && u.lng != null ? milesBetween(place, { lat: u.lat, lng: u.lng }) : null }))
    uses.sort((a, b) => place ? (a.mi ?? 9e9) - (b.mi ?? 9e9) || (b.used_on ?? '').localeCompare(a.used_on ?? '') : (b.used_on ?? '').localeCompare(a.used_on ?? ''))
    const real = uses.filter(u => !isQuote(u) && u.mi != null)
    const nearUseMi = real.length ? Math.min(...real.map(u => u.mi as number)) : null
    const score = Math.min(plantMi ?? 9e9, nearUseMi ?? 9e9)
    return { v, plantMi, uses, nearUseMi, score }
  }).sort((a, b) => a.score - b.score || a.v.name.localeCompare(b.v.name))
}

/** Concrete subs travel to the job; everyone else under concrete is a plant. */
export const isConcreteSub = (v: { subtype: string | null }) => /sub|finish/i.test(v.subtype ?? '')
/** Disposal vendors that come to the job (roll-off, haul-away) vs. a place we take it (landfill, recycling yard). */
export const isHauler = (v: { subtype: string | null }) => /roll|haul|dumpster|container/i.test(v.subtype ?? '')

/** "12 mi to <this>" on a vendor card. */
export function distanceLabel(type: AreaType, v: { subtype: string | null }): string {
  if (type === 'concrete') return isConcreteSub(v) ? 'their office' : 'the plant'
  if (type === 'disposal') {
    const s = v.subtype ?? ''
    if (/landfill/i.test(s)) return 'the landfill'
    if (/recycl/i.test(s)) return 'the recycling yard'
  }
  return 'their yard'
}

/** The rate lines a tech wants first on the card: the truck with its operator per hour, or the roll-off / disposal prices. */
const TRUCK_LINE = /vac|vactor|tanker|turbo|hydro/i
const DISPOSAL_LINE = /roll|dumpster|container|ton\b|haul|disposal|landfill/i
export function pickRates(type: AreaType, lines: RateLine[], max = 4): RateLine[] {
  const first = type === 'vac-truck'
    ? lines.filter(l => l.unit === 'hour' && TRUCK_LINE.test(l.what) && !/confined/i.test(l.group))
    : type === 'disposal'
      ? lines.filter(l => DISPOSAL_LINE.test(`${l.group} ${l.what}`))
      : []
  return (first.length ? first : lines).slice(0, max)
}

/** Near ones; when nothing is near, the closest few so the list is never empty. `fellBack` says which happened. */
export function nearOrClosest<R extends Pick<AreaRanked, 'score'>>(rows: R[], nearMi: number, fallback = 5): { rows: R[]; fellBack: boolean } {
  const near = rows.filter(r => r.score <= nearMi)
  if (near.length) return { rows: near, fellBack: false }
  return { rows: rows.filter(r => r.score < 9e9).slice(0, fallback), fellBack: true }
}

/**
 * Nothing on file close to the place for this type, so the page leads with "Search the web": concrete = no plant near
 * (subs travel, so they do not count), disposal = no hauler or no yard near, vac truck = nobody inside the near circle.
 */
export function nothingNear(type: AreaType, ranked: Pick<AreaRanked, 'score' | 'v'>[]): boolean {
  const { nearMi } = AREA_TYPE_INFO[type]
  const near = (rows: Pick<AreaRanked, 'score'>[]) => rows.some(r => r.score <= nearMi)
  if (type === 'concrete') return !near(ranked.filter(r => !isConcreteSub(r.v)))
  if (type === 'disposal') return !near(ranked.filter(r => isHauler(r.v))) || !near(ranked.filter(r => !isHauler(r.v)))
  return !near(ranked)
}

/** The link for a type button: keeps what was typed so a person can flip between the three. */
export function lookupHref(type: AreaType, q?: string) {
  const p = new URLSearchParams({ type })
  if (q) p.set('q', q)
  return `/construction/vendors/lookup?${p.toString()}`
}
