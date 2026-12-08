import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVendorAccess } from '@/lib/construction-guard'
import { buildSheets, matches, rateText, type RateLine, type RateRow } from '@/lib/vendor-rates'
import { Search, Phone, Mail, MapPin } from 'lucide-react'
import { VendorReps, type VendorRep } from '@/components/construction/vendor-reps'

/**
 * Vendor Rate Sheets (Trae, 12/8/26): the price lists vendors hand us (vac trucks, hydrovac, disposal, frac tanks ...),
 * one card per vendor, with a search across every line so two vendors' prices for the same thing sit side by side.
 * These are what we PAY, so techs see them too (same rule as the rest of Vendors).
 */

type Vendor = {
  id: string; name: string; category: string | null; subtype: string | null; contact_name: string | null
  phone: string | null; email: string | null; notes: string | null
  address: string | null; city: string | null; state: string | null; zip: string | null; service_area: string | null
}

function fmtDate(d: string | null) {
  if (!d) return null
  const [y, m, day] = d.slice(0, 10).split('-')
  return `${Number(m)}/${Number(day)}/${y.slice(2)}`
}
function placeLine(v: Vendor) {
  const cityLine = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [v.address, cityLine].filter(Boolean).join(', ')
}
function byGroup(lines: RateLine[]) {
  const out: { group: string; lines: RateLine[] }[] = []
  for (const l of lines) {
    const last = out[out.length - 1]
    if (last && last.group === l.group) last.lines.push(l)
    else out.push({ group: l.group, lines: [l] })
  }
  return out
}

export default async function VendorRatesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { company_id, fullAccess } = await requireVendorAccess()
  const q = ((await searchParams).q ?? '').trim().slice(0, 80)
  const admin = createAdminClient()

  const [{ data: usageRows }, { data: vendorRows }, { data: repRows }] = await Promise.all([
    admin.from('con_vendor_usage').select('id, vendor_id, used_on, summary, unit_price, unit, source')
      .eq('company_id', company_id).ilike('summary', 'RATE -%').limit(5000),
    admin.from('con_vendors').select('id, name, category, subtype, contact_name, phone, email, notes, address, city, state, zip, service_area')
      .eq('company_id', company_id).eq('is_active', true).order('name'),
    admin.from('con_vendor_reps').select('id, vendor_id, name, title, territory, phone, email, note, sort').eq('company_id', company_id).order('sort').order('name').limit(2000),
  ])
  const sheets = buildSheets((usageRows ?? []) as RateRow[])
  const reps = (repRows ?? []) as VendorRep[]
  const vendors = ((vendorRows ?? []) as Vendor[]).filter(v => sheets.has(v.id))

  const cards = vendors.map(v => {
    const sheet = sheets.get(v.id)!
    const text = [v.name, v.category, v.subtype, v.city, v.state, v.service_area].filter(Boolean).join(' ')
    return { v, sheet, lines: sheet.lines.filter(l => matches(q, text, l)) }
  }).filter(c => c.lines.length > 0)
  const totalLines = cards.reduce((n, c) => n + c.lines.length, 0)

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="rp-title">Vendor Rate Sheets</h1>
          <p className="text-sm text-gray-500 mt-0.5">What vendors charge us: vac trucks, hydrovac, disposal, tanks and more. Search to compare the same thing across vendors.</p>
        </div>
        <Link href="/construction/vendors" className="text-sm text-gray-500 hover:text-gray-700">← Vendors</Link>
      </div>

      <form action="/construction/vendors/rates" className="relative mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="vacuum truck  ·  sludge  ·  frac tank  ·  hydrovac"
            className="w-full rounded-2xl border border-gray-300 bg-card pl-11 pr-4 py-3 text-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
          />
        </div>
        <button type="submit" className="rounded-2xl bg-primary text-primary-foreground px-5 text-base font-semibold">Search</button>
      </form>

      {q && (
        <p className="mb-4 text-sm text-gray-700">
          {totalLines} line{totalLines === 1 ? '' : 's'} from {cards.length} vendor{cards.length === 1 ? '' : 's'} for <span className="font-semibold text-gray-900">&ldquo;{q}&rdquo;</span>
          <Link href="/construction/vendors/rates" className="ml-3 text-blue-600 hover:text-blue-800">Show everything</Link>
        </p>
      )}

      {sheets.size === 0 && <p className="text-sm text-gray-500">No vendor rate sheets on file yet.</p>}
      {sheets.size > 0 && cards.length === 0 && <p className="text-sm text-gray-500">Nothing on any rate sheet matches that. Try one word, such as &ldquo;vacuum&rdquo; or &ldquo;disposal&rdquo;.</p>}

      <ul className="space-y-4">
        {cards.map(({ v, sheet, lines }) => {
          const place = placeLine(v)
          return (
            <li key={v.id} className="rp-card px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
                  <span className="text-lg font-bold text-gray-900">{v.name}</span>
                  {v.subtype && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">{v.subtype}</span>}
                </div>
                <Link href={`/construction/vendors/${v.id}`} className="text-sm text-gray-500 hover:text-gray-700">{fullAccess ? 'Edit' : 'Details'}</Link>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                {v.phone && (
                  <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-900">
                    <Phone className="w-4 h-4 shrink-0" />{v.phone}
                  </a>
                )}
                {v.email && (
                  <a href={`mailto:${v.email}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700"><Mail className="w-4 h-4 text-gray-400 shrink-0" />{v.email}</a>
                )}
                {place && <span className="inline-flex items-center gap-1.5 text-gray-700"><MapPin className="w-4 h-4 text-gray-400 shrink-0" />{place}</span>}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-sm text-gray-600">
                {v.service_area && <span className="text-gray-500">Covers: {v.service_area}</span>}
                <span className="text-gray-500">{[sheet.source, sheet.asOf ? `dated ${fmtDate(sheet.asOf)}` : null].filter(Boolean).join(' · ')}</span>
              </div>

              <VendorReps reps={reps.filter(r => r.vendor_id === v.id)} />

              <div className="mt-3 border-t border-gray-100 pt-2">
                {byGroup(lines).map(g => (
                  <div key={g.group} className="mb-2 last:mb-0">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-0.5">{g.group}</h3>
                    <ul className="text-sm">
                      {g.lines.map(l => (
                        <li key={l.id} className="flex items-baseline justify-between gap-4 py-1 border-b border-gray-100 last:border-b-0">
                          <span className="text-gray-800 min-w-0">{l.what}</span>
                          <span className="font-semibold text-gray-900 tabular-nums whitespace-nowrap">{rateText(l)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {v.notes && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-gray-500 hover:text-gray-700">Terms and notes</summary>
                  <p className="mt-1 text-gray-700 whitespace-pre-line">{v.notes}</p>
                </details>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
