/**
 * Vendors by Area → "Search the web" (Trae, 12/14/26: "I need to be able to look around the internet if we are in a
 * weird area"). When nothing on file is close to a site, Claude searches the web for concrete plants, disposal yards or
 * vac truck outfits near it and hands back names, addresses, phones and contact people; each one can be saved to
 * con_vendors in one click. Rules only here (prompt, tool schema, clean-up, matching); the call lives in
 * lib/vendor-web-search-server.ts.
 */
import { AREA_TYPE_INFO, type AreaType } from '@/lib/vendor-area'
import type { Place } from '@/lib/vendor-lookup'

export type WebContact = { name: string; title: string; phone: string; email: string }
export type WebVendor = {
  name: string
  /** One of WEB_SUBTYPES[type], '' when unclear */
  subtype: string
  address: string; city: string; state: string; zip: string
  phone: string; email: string; website: string
  contacts: WebContact[]
  /** What they do, in a few words (fleet, hours, delivery radius) */
  services: string
  /** Where the details came from (site name or URL) */
  source: string
}
/** A vendor already in con_vendors with the same name. samePlace = same city too (or no city to compare). */
export type OnFile = { id: string; name: string; samePlace: boolean }
export type WebVendorHit = WebVendor & { miles: number | null; lat: number | null; lng: number | null; onFile: OnFile | null }
export type WebSearchResult = { place: string; vendors: WebVendorHit[]; note: string; searches: number }

/** The con_vendors.subtype values each type uses on the lookup page (cards, hauler / landfill split). */
export const WEB_SUBTYPES: Record<AreaType, readonly string[]> = {
  concrete: ['Ready mix', 'Volumetric (mixed on site)', 'Concrete sub (place & finish)'],
  disposal: ['Roll-off dumpsters', 'Concrete haul-away', 'Concrete recycling', 'Landfill'],
  'vac-truck': ['Vac truck', 'Hydrovac', 'Vac truck / disposal', 'Vac truck / tank cleaning / disposal', 'Frac tank rental'],
}

/** How far out to look, in miles (a bit past the "near" circle, since this only runs when nothing on file is close). */
export const WEB_RADIUS_MI: Record<AreaType, number> = { concrete: 50, disposal: 50, 'vac-truck': 100 }
export const WEB_MAX_VENDORS = 12

const WHAT: Record<AreaType, string> = {
  concrete: 'ready-mix concrete plants, volumetric (mobile mix) concrete trucks, and concrete subcontractors who form, pour and finish slabs',
  disposal: 'roll-off dumpster companies, concrete and debris haul-away, concrete / C&D recycling yards, and landfills that take concrete and construction debris',
  'vac-truck': 'vacuum truck services, hydro-excavation (hydrovac), petroleum tank cleaning and liquid waste pump-out / disposal, and frac tank rental',
}

export const WEB_SEARCH_SYSTEM = `You find local suppliers for Rappahannock Petroleum, a construction company that builds and repairs gas station fuel systems (tanks, piping, dispensers, canopies) in Virginia, Maryland and West Virginia. A project manager needs someone close to a job site and has nobody on file nearby.

Search the web for real businesses near the site. For each one, find:
- the plant / yard / landfill street address (where the trucks or the site actually are, not a far-off head office or a PO box),
- the main phone (local plant or dispatch line over a national 800 number when both are listed),
- an email if one is published,
- the people to ask for by name: sales rep, dispatcher, plant manager or owner, with their own phone or email when listed,
- the website.

Rules:
- Only report what you found in search results. Never guess a phone number, email, address or person. Leave a field as an empty string when you did not find it.
- Only open, operating businesses. Skip directories, lead-generation sites and brokers that do not run their own trucks or plant.
- Prefer the closest ones. Skip anything well outside the search radius unless nothing closer exists.
- Phone numbers as (540) 555-1234. States as two-letter codes.
- When you are done searching, call record_vendors exactly once with everything you found, closest first. An empty list is fine when nothing turns up.`

/** The ask for one search. `skip` = vendors of this kind already on file near here, so the search spends its time on new ones. */
export function webSearchPrompt(type: AreaType, place: Place, skip: string[]): string {
  const radius = WEB_RADIUS_MI[type]
  const lines = [
    `Job site: ${place.label} (latitude ${place.lat.toFixed(4)}, longitude ${place.lng.toFixed(4)}).`,
    `Find ${WHAT[type]} within about ${radius} miles of the site. Up to ${WEB_MAX_VENDORS} businesses.`,
    `Type each one as: ${WEB_SUBTYPES[type].join(' / ')}.`,
  ]
  if (skip.length) lines.push(`Already on file, so leave these out: ${skip.slice(0, 60).join('; ')}.`)
  return lines.join('\n')
}

const STR = { type: 'string' } as const
/** Every field is required (an empty string when unknown) so strict tool use can hold the shape exactly. */
export function recordVendorsTool(type: AreaType) {
  return {
    name: 'record_vendors',
    description: 'Record the businesses found near the job site, closest first. Call once, after searching.',
    strict: true,
    input_schema: {
      type: 'object' as const,
      additionalProperties: false,
      required: ['vendors', 'note'],
      properties: {
        vendors: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'subtype', 'address', 'city', 'state', 'zip', 'phone', 'email', 'website', 'contacts', 'services', 'source'],
            properties: {
              name: { type: 'string', description: 'Business name as the business writes it' },
              subtype: { type: 'string', enum: [...WEB_SUBTYPES[type], ''] },
              address: { type: 'string', description: 'Street address of the plant / yard, no city' },
              city: STR, state: { type: 'string', description: 'Two-letter state code' }, zip: STR,
              phone: STR, email: STR, website: STR,
              contacts: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['name', 'title', 'phone', 'email'],
                  properties: { name: STR, title: STR, phone: STR, email: STR },
                },
              },
              services: { type: 'string', description: 'A few words: what they offer, delivery area, fleet, hours' },
              source: { type: 'string', description: 'Where these details came from (site name or URL)' },
            },
          },
        },
        note: { type: 'string', description: 'One short sentence for the project manager, e.g. that the area has few options. Empty when nothing to add.' },
      },
    },
  }
}

// ── Clean-up of what comes back ─────────────────────────────────

const US_STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
}

const s = (v: unknown, max = 200) => (typeof v === 'string' ? v.normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, max) : '')

export function cleanState(v: unknown): string {
  const t = s(v, 40)
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase()
  return US_STATES[t.toLowerCase().replace(/\./g, '')] ?? ''
}

/** (540) 555-1234 for a US number; '' for anything that is not a phone number. Extensions are kept. */
export function cleanPhone(v: unknown): string {
  const t = s(v, 40)
  const [main, ext] = t.split(/\s*(?:ext\.?|x|#)\s*(?=\d)/i)
  let d = (main ?? '').replace(/\D/g, '')
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1)
  if (d.length !== 10) return ''
  const out = `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  const x = (ext ?? '').replace(/\D/g, '')
  return x ? `${out} x${x}` : out
}

export function cleanEmail(v: unknown): string {
  const t = s(v, 120).replace(/^mailto:/i, '').toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(t) ? t : ''
}

export function cleanWebsite(v: unknown): string {
  const t = s(v, 200)
  if (!t) return ''
  const url = /^https?:\/\//i.test(t) ? t : /^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(t) ? `https://${t}` : ''
  try { return url ? new URL(url).toString().replace(/\/$/, '') : '' } catch { return '' }
}

/** "Chaney Enterprises, Inc." and "chaney enterprises" match; used to spot vendors already on file. */
export function normalizeName(v: string | null | undefined): string {
  return (v ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ').filter(w => w && !['inc', 'llc', 'co', 'corp', 'corporation', 'company', 'ltd', 'the', 'lp', 'llp'].includes(w)).join(' ')
}

/** What Claude handed to record_vendors, made safe to show and save: bad phones / emails dropped, states coded, duplicates merged. */
export function cleanWebVendors(input: unknown, type: AreaType): { vendors: WebVendor[]; note: string } {
  const o = (input && typeof input === 'object' ? input : {}) as { vendors?: unknown; note?: unknown }
  const list = Array.isArray(o.vendors) ? o.vendors : []
  const subtypes = WEB_SUBTYPES[type]
  const seen = new Set<string>()
  const vendors: WebVendor[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const name = s(r.name, 120)
    if (name.length < 2) continue
    const city = s(r.city, 80)
    const key = `${normalizeName(name)}|${city.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    const contacts = (Array.isArray(r.contacts) ? r.contacts : [])
      .map(c => (c && typeof c === 'object' ? c as Record<string, unknown> : {}))
      .map(c => ({ name: s(c.name, 80), title: s(c.title, 80), phone: cleanPhone(c.phone), email: cleanEmail(c.email) }))
      .filter(c => c.name.length >= 2 && normalizeName(c.name) !== normalizeName(name))
      .slice(0, 4)
    const subtype = s(r.subtype, 60)
    vendors.push({
      name,
      subtype: subtypes.includes(subtype) ? subtype : '',
      address: s(r.address, 120),
      city,
      state: cleanState(r.state),
      zip: (s(r.zip, 10).match(/^\d{5}/)?.[0]) ?? '',
      phone: cleanPhone(r.phone),
      email: cleanEmail(r.email),
      website: cleanWebsite(r.website),
      contacts,
      services: s(r.services, 240),
      source: s(r.source, 200),
    })
    if (vendors.length >= WEB_MAX_VENDORS) break
  }
  return { vendors, note: s(o.note, 300) }
}

/** The vendor on file this web result already is (same name), if any. Same name in another city = another plant of theirs. */
export function findOnFile(v: Pick<WebVendor, 'name' | 'city'>, onFile: { id: string; name: string; city: string | null }[]): OnFile | null {
  const n = normalizeName(v.name)
  if (!n) return null
  const sameName = (m: string) => {
    if (!m) return false
    if (m === n) return true
    const [short, long] = m.length < n.length ? [m, n] : [n, m]
    return short.length >= 8 && long.startsWith(`${short} `)
  }
  const hits = onFile.filter(f => sameName(normalizeName(f.name)))
  if (!hits.length) return null
  const city = v.city.toLowerCase()
  const here = hits.find(f => !city || !f.city || f.city.toLowerCase() === city)
  return here ? { id: here.id, name: here.name, samePlace: true } : { id: hits[0].id, name: hits[0].name, samePlace: false }
}

/** Closest first; ones we could not place on the map go last, in the order Claude gave them. */
export function sortHits(hits: WebVendorHit[]): WebVendorHit[] {
  return hits.map((h, i) => ({ h, i })).sort((a, b) => (a.h.miles ?? 9e9) - (b.h.miles ?? 9e9) || a.i - b.i).map(x => x.h)
}

/** Note on a vendor saved from the web: when, near what, and where to look again. Kept short (one or two lines). */
export function webVendorNote(v: WebVendor, placeLabel: string, today = new Date()): string {
  const d = `${today.getMonth() + 1}/${today.getDate()}/${String(today.getFullYear()).slice(2)}`
  return [
    `Found by web search ${d} near ${placeLabel}.`,
    v.services || null,
    v.website ? `Website: ${v.website}` : null,
  ].filter(Boolean).join('\n')
}

/** Only what the vendor is, without the miles / map spot / on-file flags worked out for the page (what Save sends). */
export function vendorOf(h: WebVendorHit): WebVendor {
  const { name, subtype, address, city, state, zip, phone, email, website, contacts, services, source } = h
  return { name, subtype, address, city, state, zip, phone, email, website, contacts, services, source }
}

/** The con_vendors.category a type saves under. */
export const categoryOf = (type: AreaType) => AREA_TYPE_INFO[type].category
