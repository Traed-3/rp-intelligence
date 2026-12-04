'use client'

import { useMemo, useState } from 'react'
import { Search, Truck } from 'lucide-react'
import { ClickableRow } from '@/components/clickable-row'

export type VendorRow = {
  id: string; name: string; category: string | null; subtype: string | null; contact_name: string | null
  phone: string | null; email: string | null; account_number: string | null; notes: string | null
  address: string | null; city: string | null; state: string | null; zip: string | null
  service_area: string | null; is_active: boolean
}

const th = 'text-left px-4 py-3 font-medium text-gray-500'
const digits = (s: string) => s.replace(/\D/g, '')

/** Vendors table with one search box: name, what they supply, contact, phone, city, account #, notes. Every word must match. */
export function VendorList({ vendors }: { vendors: VendorRow[] }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')

  const indexed = useMemo(() => vendors.map(v => ({
    v,
    hay: [v.name, v.category, v.subtype, v.contact_name, v.phone, v.email, v.account_number, v.address, v.city, v.state, v.zip, v.service_area, v.notes]
      .filter(Boolean).join(' ').toLowerCase(),
    phone: digits([v.phone, v.contact_name].filter(Boolean).join(' ')),
  })), [vendors])

  const categories = useMemo(() => {
    const n = new Map<string, number>()
    for (const v of vendors) { const c = (v.category ?? '').trim().toLowerCase(); if (c) n.set(c, (n.get(c) ?? 0) + 1) }
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [vendors])

  const shown = useMemo(() => {
    const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return indexed.filter(x =>
      (!cat || (x.v.category ?? '').trim().toLowerCase() === cat) &&
      terms.every(t => x.hay.includes(t) || (digits(t).length >= 3 && digits(t) === t.replace(/[-().]/g, '') && x.phone.includes(digits(t)))),
    ).map(x => x.v)
  }, [q, cat, indexed])

  return (
    <div>
      <div className="relative mb-3">
        <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          autoFocus
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Vendor name, what they supply, contact, phone, city…"
          className="w-full rounded-2xl border border-gray-300 bg-card pl-11 pr-4 py-3 text-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
        />
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          <button type="button" onClick={() => setCat('')} className={`text-xs px-3 py-1 rounded-full border ${cat === '' ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-gray-700 border-gray-300'}`}>All</button>
          {categories.map(([c, n]) => (
            <button key={c} type="button" onClick={() => setCat(cat === c ? '' : c)} className={`text-xs px-3 py-1 rounded-full border capitalize ${cat === c ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-gray-700 border-gray-300'}`}>{c} <span className="opacity-60">{n}</span></button>
          ))}
        </div>
      )}

      <p className="text-xs text-gray-500 mb-2">
        {shown.length === vendors.length ? `${vendors.length} vendor${vendors.length === 1 ? '' : 's'}` : shown.length === 0 ? 'No vendor matches that.' : `${shown.length} of ${vendors.length} vendors`}
      </p>

      <div className="rp-card overflow-hidden mb-5">
        {vendors.length === 0 ? (
          <div className="p-12 text-center">
            <Truck className="w-8 h-8 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-400 text-sm">No vendors yet.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">Nothing matches. Try fewer words.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="rp-table w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className={th}>Vendor</th>
                  <th className={`${th} hidden sm:table-cell`}>Supplies</th>
                  <th className={`${th} hidden md:table-cell`}>Contact</th>
                  <th className={th}>Phone</th>
                  <th className={`${th} hidden sm:table-cell`}>Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {shown.map(v => (
                  <ClickableRow key={v.id} href={`/construction/vendors/${v.id}`}>
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-900">{v.name}</span>
                      {(v.city || v.account_number) && (
                        <div className="text-xs text-gray-400">{[[v.city, v.state].filter(Boolean).join(', '), v.account_number ? `Acct ${v.account_number}` : null].filter(Boolean).join(' · ')}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600 hidden sm:table-cell capitalize">{v.category ?? '—'}{v.subtype && <div className="text-xs text-gray-400 normal-case">{v.subtype}</div>}</td>
                    <td className="px-4 py-3 text-gray-600 hidden md:table-cell">{v.contact_name ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                      {v.phone ? <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="text-blue-700 hover:text-blue-900">{v.phone}</a> : '—'}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      {v.is_active
                        ? <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">Active</span>
                        : <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 border border-gray-200">Inactive</span>}
                    </td>
                    <td className="px-4 py-3 text-right"><span className="text-xs font-medium text-blue-600">Edit →</span></td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
