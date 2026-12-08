import type { VendorRecord } from '@/components/construction/vendor-form'

/** A vendor's details, read-only: what the construction techs see on a vendor's page (they cannot change vendors). */
export function VendorDetails({ vendor: v }: { vendor: VendorRecord }) {
  const cityLine = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const where = [v.address, cityLine].filter(Boolean).join(', ')
  const rows: [string, React.ReactNode][] = [
    ['Supplies', [v.category, v.subtype].filter(Boolean).join(' · ')],
    ['Phone', v.phone && <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="font-semibold text-blue-700 hover:text-blue-900">{v.phone}</a>],
    ['Email', v.email && <a href={`mailto:${v.email}`} className="text-blue-700 hover:text-blue-900 break-all">{v.email}</a>],
    ['Contact', v.contact_name],
    ['Address', where && <a href={`https://maps.apple.com/?q=${encodeURIComponent(where)}`} target="_blank" rel="noreferrer" className="text-blue-700 hover:text-blue-900">{where}</a>],
    ['Covers', v.service_area],
    ['RPS account', v.account_number],
  ]
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-2 text-sm">
        {rows.filter(([, val]) => val).map(([k, val]) => (
          <div key={k} className="contents">
            <dt className="text-gray-500">{k}</dt>
            <dd className="text-gray-900 min-w-0">{val}</dd>
          </div>
        ))}
      </dl>
      {v.notes && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Notes</p>
          <p className="mt-1 text-sm text-gray-700 whitespace-pre-line">{v.notes}</p>
        </div>
      )}
      {!v.is_active && <p className="text-sm text-amber-700">Marked inactive.</p>}
    </div>
  )
}
