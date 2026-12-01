'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Phone, Mail } from 'lucide-react'

export type LookupEmployee = {
  id: string
  name: string
  email: string | null
  phone: string | null
  role: string
  title: string | null
  active: boolean
  clocked_in: boolean
  hours_href: string | null
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner', manager: 'Manager', shop_manager: 'Shop Manager', shop_employee: 'Shop Employee', mechanic: 'Mechanic',
  service_tech: 'Service Tech', construction_tech: 'Construction Tech', construction_manager: 'Construction Manager',
  construction_superintendent: 'Construction Superintendent', construction_admin: 'Construction Admin',
}
const roleLabel = (r: string) => ROLE_LABELS[r] ?? r.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

/** (540) 869-5033 for a 10-digit number; anything else is shown as typed. */
function fmtPhone(p: string) {
  const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p
}

export function EmployeeLookup({ people }: { people: LookupEmployee[] }) {
  const [q, setQ] = useState('')

  // One lowercase search string per person, built once. Phone digits are in it so 5408695033 finds (540) 869-5033.
  const indexed = useMemo(() => people.map(p => ({
    p,
    hay: [p.name, p.title, roleLabel(p.role), p.email, p.phone, p.phone?.replace(/\D/g, '')].filter(Boolean).join(' ').toLowerCase(),
  })), [people])

  const results = useMemo(() => {
    const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
    const hit = terms.length ? indexed.filter(x => terms.every(t => x.hay.includes(t) || (/\d/.test(t) && x.hay.includes(t.replace(/\D/g, '') || t)))) : indexed
    // Current employees first, former ones at the bottom; names stay in A to Z order inside each.
    return hit.map(x => x.p).sort((a, b) => Number(b.active) - Number(a.active))
  }, [q, indexed])

  return (
    <div>
      <div className="relative mb-4">
        <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          autoFocus
          type="search"
          inputMode="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Name, job, phone number or email…"
          className="w-full rounded-2xl border border-gray-300 bg-card pl-11 pr-4 py-3 text-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
        />
      </div>

      <p className="text-xs text-gray-500 mb-2">
        {results.length === 0 ? 'Nobody matches that.' : `${results.length} ${results.length === 1 ? 'person' : 'people'}`}
      </p>

      <ul className="space-y-2">
        {results.map(p => (
          <li key={p.id} className={`rp-card px-4 py-3 ${p.active ? '' : 'opacity-60'}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 min-w-0">
                <span className="text-lg font-bold text-gray-900">{p.name}</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">{p.title || roleLabel(p.role)}</span>
                {p.title && <span className="text-xs text-gray-400">{roleLabel(p.role)}</span>}
                {!p.active && <span className="text-xs font-medium text-gray-500">Former employee</span>}
              </div>
              <div className="flex items-center gap-4 shrink-0">
                {p.active && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                    <span className={`w-1.5 h-1.5 rounded-full ${p.clocked_in ? 'bg-green-500' : 'bg-gray-400'}`} />
                    {p.clocked_in ? 'Clocked in' : 'Clocked out'}
                  </span>
                )}
                {p.hours_href && <Link href={p.hours_href} className="text-sm text-blue-600 hover:text-blue-800">Hours →</Link>}
              </div>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {p.phone ? (
                <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700">
                  <Phone className="w-4 h-4 text-gray-400 shrink-0" />{fmtPhone(p.phone)}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-gray-400"><Phone className="w-4 h-4 shrink-0" />No phone on file</span>
              )}
              {p.email && (
                <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700 break-all">
                  <Mail className="w-4 h-4 text-gray-400 shrink-0" />{p.email}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
