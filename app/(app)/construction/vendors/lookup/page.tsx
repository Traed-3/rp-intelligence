import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVendorAccess } from '@/lib/construction-guard'
import { resolvePlace } from '@/lib/vendor-lookup'
import { buildSheets, isRate, type RateRow } from '@/lib/vendor-rates'
import {
  AREA_TYPES, AREA_TYPE_INFO, parseAreaType, rankByArea, distanceLabel, pickRates, nearOrClosest, lookupHref,
  isConcreteSub, isHauler, nothingNear, type AreaType, type AreaVendor, type AreaUsage, type AreaRanked,
} from '@/lib/vendor-area'
import { VendorAreaSection, type AreaCardRow } from '@/components/construction/vendor-area-card'
import { VendorWebSearch } from '@/components/construction/vendor-web-search'
import type { VendorRep } from '@/components/construction/vendor-reps'
import { Search, MapPin, Boxes, Trash2, Truck } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Concrete · Disposal · Vac Truck by Area (Trae, 12/11/26): ONE lookup in place of the separate concrete and vac truck
 * pages. Pick what you need at the top, type a site number, an address or a city, and get those vendors closest first,
 * judged by how far their plant / yard is and how close we have used them before. The old addresses
 * (/construction/vendors/concrete, /vac-trucks) send people here with the type picked (next.config.ts).
 */

const ICONS: Record<AreaType, typeof Boxes> = { concrete: Boxes, disposal: Trash2, 'vac-truck': Truck }
const DUMP_MI = 40   // on the concrete list: concrete dump / recycling this close

const COLUMNS = 'id, name, category, subtype, contact_name, phone, email, account_number, notes, address, city, state, zip, lat, lng, service_area'

export default async function VendorAreaLookupPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const { company_id, fullAccess, canWrite } = await requireVendorAccess()
  const sp = await searchParams
  const type = parseAreaType(sp.type)
  const info = AREA_TYPE_INFO[type]
  const q = (sp.q ?? '').trim().slice(0, 120)
  const admin = createAdminClient()

  // Every vendor of the three kinds (a few dozen), so the buttons can show counts and Concrete can list dumps nearby.
  const { data: vendorRows } = await admin.from('con_vendors').select(COLUMNS)
    .eq('company_id', company_id).eq('is_active', true)
    .in('category', AREA_TYPES.map(t => AREA_TYPE_INFO[t].category)).order('name')
  const all = (vendorRows ?? []) as AreaVendor[]
  const ofType = (t: AreaType) => all.filter(v => v.category === AREA_TYPE_INFO[t].category)
  const vendors = ofType(type)
  // Concrete also lists the concrete dumps / recycling yards nearby (as it always has).
  const extra = type === 'concrete' ? ofType('disposal') : []
  const ids = [...vendors, ...extra].map(v => v.id)

  const [{ data: usageRows }, { data: repRows }, place] = await Promise.all([
    ids.length
      ? admin.from('con_vendor_usage').select('id, vendor_id, site_number, site_address, lat, lng, used_on, summary, amount, unit_price, unit, source')
        .eq('company_id', company_id).in('vendor_id', ids).limit(5000)
      : Promise.resolve({ data: [] }),
    ids.length
      ? admin.from('con_vendor_reps').select('id, vendor_id, name, title, territory, phone, email, note, sort')
        .eq('company_id', company_id).in('vendor_id', ids).order('sort').order('name').limit(2000)
      : Promise.resolve({ data: [] }),
    q ? resolvePlace(admin, company_id, q) : Promise.resolve(null),
  ])
  const usage = (usageRows ?? []) as AreaUsage[]
  const sheets = buildSheets(usage.filter(u => isRate(u.summary)) as RateRow[])
  const jobs = usage.filter(u => !isRate(u.summary))
  const reps = (repRows ?? []) as VendorRep[]
  const located = !!place

  const card = (t: AreaType) => (r: AreaRanked): AreaCardRow => {
    const lines = sheets.get(r.v.id)?.lines ?? []
    return {
      ...r,
      reps: reps.filter(x => x.vendor_id === r.v.id),
      distanceTo: distanceLabel(t, r.v),
      rates: pickRates(t, lines),
      rateCount: lines.length,
      lastPrice: t === 'concrete',
      expectRates: t === 'vac-truck',
    }
  }
  const ranked = rankByArea(vendors, jobs, place).map(card(type))
  // Nothing on file close by: the web search leads, right under the place. Otherwise it waits at the foot of the lists.
  const thin = located && nothingNear(type, ranked)
  const webSearch = located && <VendorWebSearch type={type} q={q} noun={info.noun} canSave={canWrite} prominent={thin} />

  const Icon = ICONS[type]
  const typeButtons = (
    <div role="group" aria-label="What are you looking for?" className="mb-4 grid grid-cols-3 gap-2">
      {AREA_TYPES.map(t => {
        const I = ICONS[t]
        const on = t === type
        return (
          <Link
            key={t}
            href={lookupHref(t, q)}
            aria-current={on ? 'page' : undefined}
            className={cn(
              // Phone: icon over the word so all three fit in a row. Wider: icon, word and count side by side.
              'flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-2xl border px-2 sm:px-3 py-2 sm:py-2.5 text-sm sm:text-base font-semibold',
              on ? 'bg-primary text-primary-foreground border-transparent' : 'bg-card text-gray-700 border-gray-300 hover:border-gray-400',
            )}
          >
            <I className="w-5 h-5 shrink-0" />
            <span className="whitespace-nowrap">{AREA_TYPE_INFO[t].label}</span>
            <span className={cn('hidden sm:inline text-xs font-medium tabular-nums', on ? 'opacity-80' : 'text-gray-400')}>{ofType(t).length}</span>
          </Link>
        )
      })}
    </div>
  )

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="rp-title">Concrete · Disposal · Vac Truck by Area</h1>
          <p className="text-sm text-gray-500 mt-0.5">Pick what you need, then type a site number, an address or a city.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/construction/vendors/rates" className="text-sm text-gray-500 hover:text-gray-700">Rate sheets</Link>
          <Link href="/construction/vendors" className="text-sm text-gray-500 hover:text-gray-700">← Vendors</Link>
        </div>
      </div>

      {typeButtons}

      <form action="/construction/vendors/lookup" className="relative mb-2 flex gap-2">
        <input type="hidden" name="type" value={type} />
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            autoFocus={!q}
            type="search"
            name="q"
            defaultValue={q}
            aria-label={`Find ${info.noun} vendors near`}
            placeholder="40043  ·  8005 Sudley Rd, Manassas VA  ·  Culpeper"
            className="w-full rounded-2xl border border-gray-300 bg-card pl-11 pr-4 py-3 text-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
          />
        </div>
        <button type="submit" className="rounded-2xl bg-primary text-primary-foreground px-5 text-base font-semibold">Find</button>
      </form>
      <p className="mb-4 text-sm text-gray-500 inline-flex items-center gap-1.5"><Icon className="w-4 h-4 text-gold shrink-0" />{info.blurb}</p>

      {q && !place && (
        <div className="rp-card px-4 py-3 mb-5 text-sm text-gray-700">
          Could not place <span className="font-semibold">&ldquo;{q}&rdquo;</span> on the map. Try the site number, a street address with the city and state, or the city and state (Culpeper, VA). Every {info.noun} vendor on file is listed below.
        </div>
      )}
      {place && (
        <p className="mb-5 text-sm text-gray-700 flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
          <span>Near <span className="font-semibold text-gray-900">{place.label}</span> <span className="text-gray-400">· miles are straight-line</span></span>
        </p>
      )}
      {thin && webSearch}

      {type === 'concrete' && <ConcreteLists ranked={ranked} disposal={located ? rankByArea(extra, jobs, place).map(card('disposal')).filter(r => r.plantMi != null && r.plantMi <= DUMP_MI) : []} located={located} full={fullAccess} q={q} />}
      {type === 'disposal' && <DisposalLists ranked={ranked} located={located} full={fullAccess} />}
      {type === 'vac-truck' && <VacTruckLists ranked={ranked} located={located} full={fullAccess} />}

      {vendors.length === 0 && <p className="text-sm text-gray-500">No {info.noun} vendors on file yet. Add one under Vendors with the category &ldquo;{info.category}&rdquo; and its plant / yard address.</p>}
      {!thin && webSearch}
    </div>
  )
}

type Lists = { ranked: AreaCardRow[]; located: boolean; full: boolean }

/** Ready mix & mobile mix near here, then the subs (they travel), then concrete dumps / recycling within 40 miles. */
function ConcreteLists({ ranked, disposal, located, full, q }: Lists & { disposal: AreaCardRow[]; q: string }) {
  const { nearMi } = AREA_TYPE_INFO.concrete
  const suppliers = ranked.filter(r => !isConcreteSub(r.v))
  const subs = ranked.filter(r => isConcreteSub(r.v))
  const near = nearOrClosest(suppliers, nearMi)
  const shown = located ? near.rows : suppliers
  return <>
    {located && near.fellBack && shown.length > 0 && <p className="text-sm text-gray-600 mb-3">No concrete supplier on file within {nearMi} miles. These are the closest we have:</p>}
    <VendorAreaSection
      title={located ? 'Ready mix & mobile mix near here' : 'Ready mix & mobile mix'}
      sub={located ? `Plant, or a past pour, within ${nearMi} miles. Closest first.` : `${suppliers.length} suppliers on file`}
      rows={shown} located={located} full={full}
    />
    <VendorAreaSection title="Concrete subs (form, pour & finish)" sub={located ? 'They travel to the job. Closest past job first.' : undefined} rows={subs} located={located} full={full} />
    <VendorAreaSection title="Concrete dump / recycling near here" sub={`Within ${DUMP_MI} miles`} rows={disposal} located={located} full={full}>
      <Link href={lookupHref('disposal', q)} className="mt-2 inline-block text-sm text-blue-600 hover:text-blue-800">All disposal near here →</Link>
    </VendorAreaSection>
  </>
}

/** Roll-off & haul-away (they come to the job), then landfills & recycling yards (we take it there). */
function DisposalLists({ ranked, located, full }: Lists) {
  const { nearMi } = AREA_TYPE_INFO.disposal
  const haulers = ranked.filter(r => isHauler(r.v))
  const yards = ranked.filter(r => !isHauler(r.v))
  if (!located) return <>
    <VendorAreaSection title="Roll-off dumpsters & haul-away" sub={`${haulers.length} on file. They bring the container to the job.`} rows={haulers} located={false} full={full} />
    <VendorAreaSection title="Landfills & recycling yards" sub={`${yards.length} on file. We take it to them.`} rows={yards} located={false} full={full} />
  </>
  const h = nearOrClosest(haulers, nearMi, 3)
  const y = nearOrClosest(yards, nearMi, 3)
  return <>
    <VendorAreaSection
      title="Roll-off dumpsters & haul-away near here"
      sub={h.fellBack ? `None on file within ${nearMi} miles. The closest we have:` : `Their yard, or a past job with them, within ${nearMi} miles. Closest first.`}
      rows={h.rows} located full={full}
    />
    <VendorAreaSection
      title="Landfills & recycling yards near here"
      sub={y.fellBack ? `None on file within ${nearMi} miles. The closest we have:` : `Within ${nearMi} miles. Closest first.`}
      rows={y.rows} located full={full}
    />
  </>
}

/** Vac trucks travel (portal to portal), so everyone is listed: the ones within 60 miles first, then the rest. */
function VacTruckLists({ ranked, located, full }: Lists) {
  const { nearMi } = AREA_TYPE_INFO['vac-truck']
  if (!located) return <VendorAreaSection title="Vac truck, hydrovac & frac tank" sub={`${ranked.length} vendors on file`} rows={ranked} located={false} full={full} />
  const near = ranked.filter(r => r.score <= nearMi)
  const far = ranked.filter(r => r.score > nearMi)
  return <>
    {!near.length && ranked.length > 0 && <p className="text-sm text-gray-600 mb-3">No vac truck vendor on file within {nearMi} miles. They travel, so here is everyone, closest first:</p>}
    <VendorAreaSection title="Vac trucks near here" sub={`Their yard, or a past job with them, within ${nearMi} miles. Closest first.`} rows={near} located full={full} />
    <VendorAreaSection title={near.length ? 'Farther away' : 'Vac truck vendors'} sub="Most bill travel time from their yard (portal to portal)." rows={far} located full={full} />
  </>
}
