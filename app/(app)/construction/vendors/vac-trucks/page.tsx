import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVendorAccess } from '@/lib/construction-guard'
import { resolvePlace, milesBetween, type Place } from '@/lib/vendor-lookup'
import { Search, MapPin, Phone, Mail } from 'lucide-react'
import { VendorReps, type VendorRep } from '@/components/construction/vendor-reps'
import { buildSheets, isRate, rateText, type RateLine, type RateRow } from '@/lib/vendor-rates'

/**
 * Vac Truck Vendor Lookup (Trae, 12/8/26: "basically the same thing we have for concrete vendor by area for vac trucks").
 * Type a site number, an address or a city: every vac truck / hydrovac / frac tank vendor, closest first, judged by how
 * far their yard is and how close we have used them before (con_vendor_usage rows that are not "RATE - " lines).
 * Vac trucks travel, so nobody is left off for being far away. The hourly rates come off the vendor's rate sheet.
 */

type Vendor = {
  id: string; name: string; category: string | null; subtype: string | null; contact_name: string | null
  phone: string | null; email: string | null; account_number: string | null; notes: string | null
  address: string | null; city: string | null; state: string | null; zip: string | null
  lat: number | null; lng: number | null; service_area: string | null
}
type Usage = {
  id: string; vendor_id: string; site_number: string | null; site_address: string | null; lat: number | null; lng: number | null
  used_on: string | null; summary: string | null; amount: number | null; unit_price: number | null; unit: string | null; source: string | null
}
type Ranked = { v: Vendor; reps: VendorRep[]; rates: RateLine[]; rateCount: number; plantMi: number | null; uses: (Usage & { mi: number | null })[]; nearUseMi: number | null; score: number }

const NEAR_MI = 60        // a yard or a past job this close counts as "in the area" (they bill portal to portal)
const USED_NEAR_MI = 25   // "we have used them near here"
/** The lines a tech wants first: the truck with its operator, per hour. */
const TRUCK_LINE = /vac|vactor|tanker|turbo|hydro/i

const isQuote = (u: Usage) => /^quote/i.test(u.summary ?? '')
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const mi = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n).toString())
function fmtDate(d: string | null) {
  if (!d) return null
  const [y, m, day] = d.slice(0, 10).split('-')
  return `${Number(m)}/${Number(day)}/${y.slice(2)}`
}
function plantLine(v: Vendor) {
  const cityLine = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [v.address, cityLine].filter(Boolean).join(', ')
}

function rank(vendors: Vendor[], usage: Usage[], reps: VendorRep[], sheets: ReturnType<typeof buildSheets>, place: Place | null): Ranked[] {
  const byVendor = new Map<string, Usage[]>()
  for (const u of usage) byVendor.set(u.vendor_id, [...(byVendor.get(u.vendor_id) ?? []), u])
  return vendors.map(v => {
    const plantMi = place && v.lat != null && v.lng != null ? milesBetween(place, { lat: v.lat, lng: v.lng }) : null
    const uses = (byVendor.get(v.id) ?? []).map(u => ({ ...u, mi: place && u.lat != null && u.lng != null ? milesBetween(place, { lat: u.lat, lng: u.lng }) : null }))
    // nearest first when we know where we are, otherwise newest first
    uses.sort((a, b) => place ? (a.mi ?? 9e9) - (b.mi ?? 9e9) || (b.used_on ?? '').localeCompare(a.used_on ?? '') : (b.used_on ?? '').localeCompare(a.used_on ?? ''))
    const real = uses.filter(u => !isQuote(u) && u.mi != null)
    const nearUseMi = real.length ? Math.min(...real.map(u => u.mi as number)) : null
    const score = Math.min(plantMi ?? 9e9, nearUseMi ?? 9e9)
    const all = sheets.get(v.id)?.lines ?? []
    const trucks = all.filter(l => l.unit === 'hour' && TRUCK_LINE.test(l.what) && !/confined/i.test(l.group))
    return { v, reps: reps.filter(x => x.vendor_id === v.id), rates: (trucks.length ? trucks : all).slice(0, 4), rateCount: all.length, plantMi, uses, nearUseMi, score }
  }).sort((a, b) => a.score - b.score || a.v.name.localeCompare(b.v.name))
}

function VendorCard({ r, located, full }: { r: Ranked; located: boolean; full: boolean }) {
  const { v, reps, rates, rateCount, plantMi, uses, nearUseMi } = r
  const plant = plantLine(v)
  const usedNear = nearUseMi != null && nearUseMi <= USED_NEAR_MI
  const shown = uses.slice(0, 4)
  return (
    <li className="rp-card px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
          <span className="text-lg font-bold text-gray-900">{v.name}</span>
          {v.subtype && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">{v.subtype}</span>}
          {usedNear && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">Used {mi(nearUseMi!)} mi from here</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {plantMi != null && <span className="font-semibold text-gray-900 tabular-nums">{mi(plantMi)} mi <span className="font-normal text-gray-500">to their yard</span></span>}
          <Link href={`/construction/vendors/${v.id}`} className="text-gray-500 hover:text-gray-700">{full ? 'Edit' : 'Details'}</Link>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {v.phone && (
          <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-900">
            <Phone className="w-4 h-4 shrink-0" />{v.phone}
          </a>
        )}
        {plant ? (
          <a href={`https://maps.apple.com/?q=${encodeURIComponent(plant)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700">
            <MapPin className="w-4 h-4 text-gray-400 shrink-0" />{plant}
          </a>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-gray-400"><MapPin className="w-4 h-4 shrink-0" />No address on file</span>
        )}
        {v.email && (
          <a href={`mailto:${v.email}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700"><Mail className="w-4 h-4 text-gray-400 shrink-0" />{v.email}</a>
        )}
      </div>

      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-sm text-gray-600">
        {v.contact_name && <span>{v.contact_name}</span>}
        {v.account_number && <span>RPS account <span className="font-medium text-gray-900">{v.account_number}</span></span>}
        {v.service_area && <span className="text-gray-500">Covers: {v.service_area}</span>}
      </div>

      <VendorReps reps={reps} />

      {rates.length > 0 && (
        <div className="mt-2 text-sm">
          <ul>
            {rates.map(l => (
              <li key={l.id} className="flex items-baseline justify-between gap-4 py-0.5">
                <span className="text-gray-800 min-w-0">{l.what}</span>
                <span className="font-semibold text-gray-900 tabular-nums whitespace-nowrap">{rateText(l)}</span>
              </li>
            ))}
          </ul>
          <Link href={`/construction/vendors/rates?q=${encodeURIComponent(v.name)}`} className="text-blue-600 hover:text-blue-800">Full rate sheet ({rateCount} lines) →</Link>
        </div>
      )}
      {rates.length === 0 && <p className="mt-2 text-sm text-gray-400">No rate sheet on file.</p>}

      {shown.length > 0 && (
        <ul className="mt-2 border-t border-gray-100 pt-2 space-y-1 text-sm">
          {shown.map(u => (
            <li key={u.id} className="flex flex-wrap gap-x-2 gap-y-0.5">
              {u.site_number && (full
                ? <Link href={`/construction/jobs?view=table&q=${encodeURIComponent(u.site_number)}`} className="font-semibold text-blue-600 hover:text-blue-800 tabular-nums">{u.site_number}</Link>
                : <span className="font-semibold text-gray-900 tabular-nums">{u.site_number}</span>)}
              {u.used_on && <span className="text-gray-500 tabular-nums">{fmtDate(u.used_on)}</span>}
              {located && u.mi != null && <span className="text-gray-500 tabular-nums">{mi(u.mi)} mi away</span>}
              <span className="text-gray-700">{u.summary}</span>
              {u.amount != null && <span className="font-medium text-gray-900 tabular-nums">{money(u.amount)}</span>}
            </li>
          ))}
          {uses.length > shown.length && <li className="text-xs text-gray-400">and {uses.length - shown.length} more job{uses.length - shown.length === 1 ? '' : 's'}</li>}
        </ul>
      )}

      {v.notes && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-gray-500 hover:text-gray-700">Notes</summary>
          <p className="mt-1 text-gray-700 whitespace-pre-line">{v.notes}</p>
        </details>
      )}
    </li>
  )
}

function Section({ title, sub, rows, located, full }: { title: string; sub?: string; rows: Ranked[]; located: boolean; full: boolean }) {
  if (!rows.length) return null
  return (
    <section className="mb-6">
      <h2 className="rp-card-title mb-0.5">{title}</h2>
      {sub && <p className="text-xs text-gray-500 mb-2">{sub}</p>}
      <ul className="space-y-2 mt-2">{rows.map(r => <VendorCard key={r.v.id} r={r} located={located} full={full} />)}</ul>
    </section>
  )
}

export default async function VacTruckLookupPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { company_id, fullAccess } = await requireVendorAccess()
  const q = ((await searchParams).q ?? '').trim().slice(0, 120)
  const admin = createAdminClient()

  const [{ data: vendorRows }, { data: usageRows }, { data: repRows }, place] = await Promise.all([
    admin.from('con_vendors').select('id, name, category, subtype, contact_name, phone, email, account_number, notes, address, city, state, zip, lat, lng, service_area')
      .eq('company_id', company_id).eq('is_active', true).eq('category', 'vac truck').order('name'),
    admin.from('con_vendor_usage').select('id, vendor_id, site_number, site_address, lat, lng, used_on, summary, amount, unit_price, unit, source').eq('company_id', company_id).limit(5000),
    admin.from('con_vendor_reps').select('id, vendor_id, name, title, territory, phone, email, note, sort').eq('company_id', company_id).order('sort').order('name').limit(2000),
    q ? resolvePlace(admin, company_id, q) : Promise.resolve(null),
  ])
  const vendors = (vendorRows ?? []) as Vendor[]
  const ids = new Set(vendors.map(v => v.id))
  const rows = ((usageRows ?? []) as Usage[]).filter(u => ids.has(u.vendor_id))
  const sheets = buildSheets(rows.filter(u => isRate(u.summary)) as RateRow[])
  const jobs = rows.filter(u => !isRate(u.summary))
  const reps = (repRows ?? []) as VendorRep[]
  const located = !!place

  const ranked = rank(vendors, jobs, reps, sheets, place)
  const near = ranked.filter(r => r.score <= NEAR_MI)
  const far = ranked.filter(r => r.score > NEAR_MI)

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="rp-title">Vac Truck Vendors</h1>
          <p className="text-sm text-gray-500 mt-0.5">Vac truck, hydrovac and frac tank. Type a site number, an address or a city to see who is closest and who we have used there.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/construction/vendors/rates" className="text-sm text-gray-500 hover:text-gray-700">Rate sheets</Link>
          <Link href="/construction/vendors" className="text-sm text-gray-500 hover:text-gray-700">← Vendors</Link>
        </div>
      </div>

      <form action="/construction/vendors/vac-trucks" className="relative mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            autoFocus={!q}
            type="search"
            name="q"
            defaultValue={q}
            placeholder="40043  ·  8005 Sudley Rd, Manassas VA  ·  Culpeper"
            className="w-full rounded-2xl border border-gray-300 bg-card pl-11 pr-4 py-3 text-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
          />
        </div>
        <button type="submit" className="rounded-2xl bg-primary text-primary-foreground px-5 text-base font-semibold">Find</button>
      </form>

      {q && !place && (
        <div className="rp-card px-4 py-3 mb-5 text-sm text-gray-700">
          Could not place <span className="font-semibold">&ldquo;{q}&rdquo;</span> on the map. Try the site number, a street address with the city and state, or the city and state (Culpeper, VA). Every vac truck vendor on file is listed below.
        </div>
      )}
      {place && (
        <p className="mb-5 text-sm text-gray-700 inline-flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
          Near <span className="font-semibold text-gray-900">{place.label}</span>
          <span className="text-gray-400">· miles are straight-line</span>
        </p>
      )}

      {located ? <>
        {!near.length && ranked.length > 0 && <p className="text-sm text-gray-600 mb-3">No vac truck vendor on file within {NEAR_MI} miles. They travel, so here is everyone, closest first:</p>}
        <Section title="Vac trucks near here" sub={`Their yard, or a past job with them, within ${NEAR_MI} miles. Closest first.`} rows={near} located full={fullAccess} />
        <Section title={near.length ? 'Farther away' : 'Vac truck vendors'} sub="Most bill travel time from their yard (portal to portal)." rows={far} located full={fullAccess} />
      </> : (
        <Section title="Vac truck, hydrovac & frac tank" sub={`${ranked.length} vendors on file`} rows={ranked} located={false} full={fullAccess} />
      )}

      {vendors.length === 0 && <p className="text-sm text-gray-500">No vac truck vendors on file yet. Add one under Vendors with the category &ldquo;vac truck&rdquo;.</p>}
    </div>
  )
}
