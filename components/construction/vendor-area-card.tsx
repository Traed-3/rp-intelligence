import Link from 'next/link'
import type { ReactNode } from 'react'
import { MapPin, Phone, Mail } from 'lucide-react'
import { VendorReps, type VendorRep } from '@/components/construction/vendor-reps'
import { isQuote, type AreaRanked } from '@/lib/vendor-area'
import { rateText, type RateLine } from '@/lib/vendor-rates'

/**
 * One vendor on the Vendors by Area page (concrete, disposal, vac truck): name, type, how far, phone, plant / yard address,
 * reps, prices (the last price paid, or the lines off their rate sheet) and the jobs we used them on, closest first.
 */

export type AreaCardRow = AreaRanked & {
  reps: VendorRep[]
  /** "the plant", "their yard", "the landfill" ... */
  distanceTo: string
  /** The few rate-sheet lines worth showing on the card */
  rates: RateLine[]
  /** Lines on the whole sheet (0 = no sheet) */
  rateCount: number
  /** Show "Last price: $x / unit" from the jobs (concrete) */
  lastPrice: boolean
  /** Say "No rate sheet on file." when there is none (vac trucks: the hourly rate is what a tech wants) */
  expectRates: boolean
}

const USED_NEAR_MI = 25   // "we have used them near here"

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const mi = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n).toString())
function fmtDate(d: string | null) {
  if (!d) return null
  const [y, m, day] = d.slice(0, 10).split('-')
  return `${Number(m)}/${Number(day)}/${y.slice(2)}`
}
function plantLine(v: AreaCardRow['v']) {
  const cityLine = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [v.address, cityLine].filter(Boolean).join(', ')
}

export function VendorAreaCard({ r, located, full }: { r: AreaCardRow; located: boolean; full: boolean }) {
  const { v, reps, plantMi, uses, nearUseMi, rates, rateCount } = r
  const plant = plantLine(v)
  const usedNear = nearUseMi != null && nearUseMi <= USED_NEAR_MI
  const priced = r.lastPrice ? [...uses].filter(u => u.unit_price != null).sort((a, b) => (b.used_on ?? '').localeCompare(a.used_on ?? ''))[0] : undefined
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
          {plantMi != null && <span className="font-semibold text-gray-900 tabular-nums">{mi(plantMi)} mi <span className="font-normal text-gray-500">to {r.distanceTo}</span></span>}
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

      {priced && (
        <p className="mt-2 text-sm text-gray-900">
          <span className="font-semibold">{isQuote(priced) ? 'Last quote' : 'Last price'}: {money(priced.unit_price!)}{priced.unit ? ` / ${priced.unit}` : ''}</span>
          <span className="text-gray-500"> · {[priced.site_number, fmtDate(priced.used_on)].filter(Boolean).join(' · ')}</span>
        </p>
      )}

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

      {rates.length === 0 && r.expectRates && <p className="mt-2 text-sm text-gray-400">No rate sheet on file.</p>}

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

export function VendorAreaSection({ title, sub, rows, located, full, children }: { title: string; sub?: string; rows: AreaCardRow[]; located: boolean; full: boolean; children?: ReactNode }) {
  if (!rows.length) return null
  return (
    <section className="mb-6">
      <h2 className="rp-card-title mb-0.5">{title}</h2>
      {sub && <p className="text-xs text-gray-500 mb-2">{sub}</p>}
      <ul className="space-y-2 mt-2">{rows.map(r => <VendorAreaCard key={r.v.id} r={r} located={located} full={full} />)}</ul>
      {children}
    </section>
  )
}
