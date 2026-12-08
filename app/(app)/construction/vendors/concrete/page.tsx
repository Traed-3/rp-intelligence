import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConcreteLookup } from '@/lib/construction-guard'
import { resolvePlace, milesBetween, noMoney, type Place } from '@/lib/vendor-lookup'
import { Search, MapPin, Phone, Mail } from 'lucide-react'
import { VendorReps, type VendorRep } from '@/components/construction/vendor-reps'

/**
 * Concrete Vendor Lookup (Trae, 12/4/26): type a site number, an address or just a city and get the concrete
 * vendors for that area. "Area" is judged two ways: how far the vendor's plant is, and how close we have poured
 * with them before (con_vendor_usage, backfilled from old receipts and job folders).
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
type Ranked = { v: Vendor; reps: VendorRep[]; plantMi: number | null; uses: (Usage & { mi: number | null })[]; nearUseMi: number | null; score: number }

const NEAR_MI = 30        // a plant or a past pour this close counts as "in the area"
const USED_NEAR_MI = 25   // "we have used them near here"
const DUMP_MI = 40

const isSub = (v: Vendor) => /sub|finish/i.test(v.subtype ?? '')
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

function rank(vendors: Vendor[], usage: Usage[], reps: VendorRep[], place: Place | null): Ranked[] {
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
    return { v, reps: reps.filter(x => x.vendor_id === v.id), plantMi, uses, nearUseMi, score }
  }).sort((a, b) => a.score - b.score || a.v.name.localeCompare(b.v.name))
}

function VendorCard({ r, located, full }: { r: Ranked; located: boolean; full: boolean }) {
  const { v, reps, plantMi, uses, nearUseMi } = r
  const plant = plantLine(v)
  const usedNear = nearUseMi != null && nearUseMi <= USED_NEAR_MI
  const priced = [...uses].filter(u => u.unit_price != null).sort((a, b) => (b.used_on ?? '').localeCompare(a.used_on ?? ''))[0]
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
          {plantMi != null && <span className="font-semibold text-gray-900 tabular-nums">{mi(plantMi)} mi <span className="font-normal text-gray-500">to {isSub(v) ? 'their office' : 'the plant'}</span></span>}
          {full && <Link href={`/construction/vendors/${v.id}`} className="text-gray-500 hover:text-gray-700">Edit</Link>}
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

      {full && priced && (
        <p className="mt-2 text-sm text-gray-900">
          <span className="font-semibold">{isQuote(priced) ? 'Last quote' : 'Last price'}: {money(priced.unit_price!)}{priced.unit ? ` / ${priced.unit}` : ''}</span>
          <span className="text-gray-500"> · {[priced.site_number, fmtDate(priced.used_on)].filter(Boolean).join(' · ')}</span>
        </p>
      )}

      {shown.length > 0 && (
        <ul className="mt-2 border-t border-gray-100 pt-2 space-y-1 text-sm">
          {shown.map(u => (
            <li key={u.id} className="flex flex-wrap gap-x-2 gap-y-0.5">
              {u.site_number && (full
                ? <Link href={`/construction/jobs?view=table&q=${encodeURIComponent(u.site_number)}`} className="font-semibold text-blue-600 hover:text-blue-800 tabular-nums">{u.site_number}</Link>
                : <span className="font-semibold text-gray-900 tabular-nums">{u.site_number}</span>)}
              {u.used_on && <span className="text-gray-500 tabular-nums">{fmtDate(u.used_on)}</span>}
              {located && u.mi != null && <span className="text-gray-500 tabular-nums">{mi(u.mi)} mi away</span>}
              <span className="text-gray-700">{full ? u.summary : noMoney(u.summary)}</span>
              {full && u.amount != null && <span className="font-medium text-gray-900 tabular-nums">{money(u.amount)}</span>}
            </li>
          ))}
          {uses.length > shown.length && <li className="text-xs text-gray-400">and {uses.length - shown.length} more job{uses.length - shown.length === 1 ? '' : 's'}</li>}
        </ul>
      )}

      {full && v.notes && (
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

export default async function ConcreteLookupPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { company_id, fullAccess } = await requireConcreteLookup()
  const q = ((await searchParams).q ?? '').trim().slice(0, 120)
  const admin = createAdminClient()

  const [{ data: vendorRows }, { data: usageRows }, { data: repRows }, place] = await Promise.all([
    admin.from('con_vendors').select('id, name, category, subtype, contact_name, phone, email, account_number, notes, address, city, state, zip, lat, lng, service_area')
      .eq('company_id', company_id).eq('is_active', true).in('category', ['concrete', 'disposal']).order('name'),
    admin.from('con_vendor_usage').select('id, vendor_id, site_number, site_address, lat, lng, used_on, summary, amount, unit_price, unit, source').eq('company_id', company_id).limit(2000),
    admin.from('con_vendor_reps').select('id, vendor_id, name, title, territory, phone, email, note, sort').eq('company_id', company_id).order('sort').order('name').limit(2000),
    q ? resolvePlace(admin, company_id, q) : Promise.resolve(null),
  ])
  const vendors = (vendorRows ?? []) as Vendor[]
  const usage = (usageRows ?? []) as Usage[]
  const reps = (repRows ?? []) as VendorRep[]
  const concrete = vendors.filter(v => v.category === 'concrete')
  const located = !!place

  const ranked = rank(concrete, usage, reps, place)
  const suppliers = ranked.filter(r => !isSub(r.v))
  const subs = ranked.filter(r => isSub(r.v))

  // In the area = a plant or a past pour within NEAR_MI. Nothing that close: show the nearest five so the page is never empty.
  const near = suppliers.filter(r => r.score <= NEAR_MI)
  const shownSuppliers = !located ? suppliers : near.length ? near : suppliers.slice(0, 5)
  const dumps = located
    ? rank(vendors.filter(v => v.category === 'disposal'), usage, reps, place).filter(r => r.plantMi != null && r.plantMi <= DUMP_MI)
    : []

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="rp-title">Concrete Vendors</h1>
          <p className="text-sm text-gray-500 mt-0.5">Type a site number, an address or a city to see who we use for concrete there.</p>
        </div>
        <div className="flex items-center gap-3">
          {fullAccess
            ? <Link href="/construction/vendors" className="text-sm text-gray-500 hover:text-gray-700">← Vendors</Link>
            : <Link href="/mobile" className="text-sm text-gray-500 hover:text-gray-700">← Home</Link>}
        </div>
      </div>

      <form action="/construction/vendors/concrete" className="relative mb-4 flex gap-2">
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
          Could not place <span className="font-semibold">&ldquo;{q}&rdquo;</span> on the map. Try the site number, a street address with the city and state, or the city and state (Culpeper, VA). Every concrete vendor on file is listed below.
        </div>
      )}
      {place && (
        <p className="mb-5 text-sm text-gray-700 inline-flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
          Near <span className="font-semibold text-gray-900">{place.label}</span>
          <span className="text-gray-400">· miles are straight-line</span>
        </p>
      )}

      {located && !near.length && shownSuppliers.length > 0 && (
        <p className="text-sm text-gray-600 mb-3">No concrete supplier on file within {NEAR_MI} miles. These are the closest we have:</p>
      )}

      <Section
        title={located ? 'Ready mix & mobile mix near here' : 'Ready mix & mobile mix'}
        sub={located ? `Plant, or a past pour, within ${NEAR_MI} miles. Closest first.` : `${suppliers.length} suppliers on file`}
        rows={shownSuppliers} located={located} full={fullAccess}
      />
      <Section
        title="Concrete subs (form, pour & finish)"
        sub={located ? 'They travel to the job. Closest past job first.' : undefined}
        rows={subs} located={located} full={fullAccess}
      />
      <Section title="Concrete dump / recycling near here" sub={`Within ${DUMP_MI} miles`} rows={dumps} located={located} full={fullAccess} />

      {concrete.length === 0 && <p className="text-sm text-gray-500">No concrete vendors on file yet.{fullAccess ? <> Add one under Vendors with the category &ldquo;concrete&rdquo;.</> : null}</p>}
    </div>
  )
}
