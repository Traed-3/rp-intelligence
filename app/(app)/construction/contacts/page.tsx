import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { safeSearchTerm } from '@/lib/construction'
import { Users } from 'lucide-react'

const KINDS = [
  { value: '',         label: 'All' },
  { value: 'employee', label: 'Employees' },
  { value: 'customer', label: 'Customer contacts' },
  { value: 'vendor',   label: 'Vendors' },
  { value: 'service',  label: 'Service numbers' },
]

const KIND_STYLE: Record<string, string> = {
  employee: 'bg-blue-100 text-blue-800 border-blue-200',
  customer: 'bg-green-100 text-green-800 border-green-200',
  vendor:   'bg-amber-100 text-amber-800 border-amber-200',
  service:  'bg-gray-100 text-gray-600 border-gray-200',
  other:    'bg-gray-100 text-gray-600 border-gray-200',
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; q?: string }>
}) {
  const sp = await searchParams
  const { company_id, role } = await requireConstruction()
  // Logins that nobody put in the contacts book on purpose are only listed for owners and managers.
  const seesLogins = role === 'owner' || role === 'manager'
  const admin = createAdminClient()

  // Everyone with a number, in one list: the contacts book, the vendor list, subcontractors, and any login that has no contact card yet.
  const [ccRes, venRes, subRes, profRes] = await Promise.all([
    admin.from('con_contacts')
      .select('id, name, kind, title, email, phone, mobile, employer, notes, is_active, con_customers(name)')
      .eq('company_id', company_id).eq('is_active', true).order('name').limit(2000),
    admin.from('con_vendors').select('id, name, category, contact_name, phone, email').eq('company_id', company_id).eq('is_active', true).limit(1000),
    admin.from('con_subcontractors').select('id, name, trade, contact_name, phone, email').eq('company_id', company_id).eq('is_active', true).limit(1000),
    seesLogins
      ? admin.from('profiles').select('id, full_name, email, phone, job_title').eq('company_id', company_id).eq('is_active', true).limit(1000)
      : Promise.resolve({ data: [] as { id: string; full_name: string; email: string; phone: string | null; job_title: string | null }[] }),
  ])
  type Row = { id: string; name: string; kind: string; title: string | null; email: string | null; phone: string | null; mobile: string | null; employer: string | null; notes?: string | null; con_customers?: { name?: string | null } | null }
  const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
  const all: Row[] = [...((ccRes.data ?? []) as unknown as Row[])]
  const known = new Set<string>()
  for (const c of all) {
    if (c.email) known.add(c.email.toLowerCase())
    for (const n of [digits(c.phone).slice(-10), digits(c.mobile).slice(-10)]) if (n) known.add(n)
    known.add(c.name.toLowerCase())
  }
  const isKnown = (name: string | null, email: string | null, phone: string | null) =>
    (!!email && known.has(email.toLowerCase())) || (!!digits(phone) && known.has(digits(phone).slice(-10))) || (!!name && known.has(name.toLowerCase()))
  for (const v of venRes.data ?? []) {
    if (isKnown(v.name, v.email, v.phone)) continue
    all.push({ id: 'v' + v.id, name: v.name, kind: 'vendor', title: [v.contact_name, v.category].filter(Boolean).join(' · ') || null, email: v.email, phone: v.phone, mobile: null, employer: null })
  }
  for (const v of subRes.data ?? []) {
    if (isKnown(v.name, v.email, v.phone)) continue
    all.push({ id: 's' + v.id, name: v.name, kind: 'vendor', title: [v.contact_name, v.trade].filter(Boolean).join(' · ') || 'Subcontractor', email: v.email, phone: v.phone, mobile: null, employer: null })
  }
  for (const p of seesLogins ? profRes.data ?? [] : []) {
    if (!p.phone || isKnown(p.full_name, p.email, p.phone)) continue
    all.push({ id: 'p' + p.id, name: p.full_name, kind: 'employee', title: p.job_title, email: p.email, phone: p.phone, mobile: null, employer: null })
  }
  all.sort((a, b) => a.name.localeCompare(b.name))

  // Search every word against name, company, title, email and notes; a typed number matches however the number was saved.
  const q = safeSearchTerm(sp.q)
  const words = (q ?? '').toLowerCase().split(' ').filter(Boolean)
  const qDigits = digits(q)
  const numberSearch = qDigits.length >= 3 && !/[a-z]/i.test(q ?? '')
  const matches = (c: Row) => {
    if (!q) return true
    if (numberSearch) return (digits(c.phone) + ' ' + digits(c.mobile) + ' ' + digits(c.notes)).includes(qDigits)
    const hay = [c.name, c.title, c.email, c.employer, c.con_customers?.name, c.notes, c.kind].filter(Boolean).join(' ').toLowerCase()
    return words.every(w => hay.includes(w))
  }
  const searched = all.filter(matches)
  const contacts = sp.kind ? searched.filter(c => c.kind === sp.kind) : searched

  const counts: Record<string, number> = {}
  for (const c of searched) counts[c.kind] = (counts[c.kind] ?? 0) + 1

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link href="/construction" className="text-sm text-gray-500 hover:text-gray-700">← Construction</Link>
          <h1 className="inline-flex items-center gap-2.5 text-2xl font-bold text-gray-900 tracking-tight mt-2">
            <Users className="w-6 h-6 text-blue-600" />
            Contacts
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {q ? `${contacts.length} match “${q}”` : `${contacts.length} on file`} · crew, vendors, customer contacts and the numbers you call
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {KINDS.map(k => (
          <Link
            key={k.value}
            href={`/construction/contacts${(() => { const u = new URLSearchParams(); if (k.value) u.set('kind', k.value); if (sp.q) u.set('q', sp.q); const t = u.toString(); return t ? '?' + t : '' })()}`}
            className={`px-3 py-1.5 rounded-full border text-xs font-semibold ${
              (sp.kind ?? '') === k.value
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-gray-600 border-gray-200 hover:border-blue-300'
            }`}
          >
            {k.label}
            {k.value && counts[k.value] != null && (
              <span className="ml-1.5 opacity-70">{counts[k.value]}</span>
            )}
          </Link>
        ))}
        <form className="ml-auto">
          {sp.kind && <input type="hidden" name="kind" value={sp.kind} />}
          <input
            name="q"
            defaultValue={sp.q ?? ''}
            placeholder="Name, company or phone number…"
            autoFocus
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm w-72 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </form>
      </div>

      <div className="rp-card overflow-hidden">
        {!contacts?.length ? (
          <p className="px-4 py-8 text-sm text-gray-400">No contacts match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="rp-table w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-4 py-3">Name</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3 hidden md:table-cell">Email</th>
                  <th className="text-left px-4 py-3">Phone</th>
                  <th className="text-left px-4 py-3 hidden lg:table-cell">Works for</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {contacts.map(c => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {c.name}
                      {c.title && <span className="block text-xs font-normal text-gray-500">{c.title}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border ${KIND_STYLE[c.kind] ?? KIND_STYLE.other}`}>
                        {c.kind}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {c.email
                        ? <a href={`mailto:${c.email}`} className="text-blue-600 hover:underline">{c.email}</a>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {c.phone
                        ? <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="text-blue-600 hover:underline whitespace-nowrap">{c.phone}</a>
                        : <span className="text-gray-300">—</span>}
                      {c.mobile && c.mobile.replace(/\D/g, '') !== (c.phone ?? '').replace(/\D/g, '') && (
                        <a href={`tel:${c.mobile.replace(/[^\d+]/g, '')}`} className="block text-xs text-gray-500 hover:underline whitespace-nowrap">
                          {c.mobile}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500 hidden lg:table-cell">
                      {c.con_customers?.name ?? c.employer ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
