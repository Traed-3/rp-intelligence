/**
 * A vendor's sales reps (con_vendor_reps): one vendor can have several, each covering a territory.
 * Shown on the concrete vendor lookup card and the vendor page. Tap a number to call.
 */
export type VendorRep = {
  id: string; vendor_id: string; name: string; title: string | null; territory: string | null
  phone: string | null; email: string | null; note: string | null; sort: number
}

export function VendorReps({ reps, heading = 'Sales reps' }: { reps: VendorRep[]; heading?: string }) {
  if (!reps.length) return null
  return (
    <div className="mt-2 border-t border-gray-100 pt-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{heading}</p>
      <ul className="mt-1 space-y-1.5 text-sm">
        {reps.map(r => (
          <li key={r.id}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="font-semibold text-gray-900">{r.name}</span>
              {r.sort === 0 && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">Main rep</span>}
              {r.phone && <a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`} className="font-semibold text-blue-700 hover:text-blue-900 tabular-nums">{r.phone}</a>}
              {r.email && <a href={`mailto:${r.email}`} className="text-gray-700 hover:text-blue-700 break-all">{r.email}</a>}
            </div>
            {(r.territory || r.title || r.note) && (
              <p className="text-gray-600">
                {r.territory && <span className="text-gray-900">Covers {r.territory}</span>}
                {[r.title, r.note].filter(Boolean).map((t, i) => <span key={i} className="text-gray-500">{(r.territory || i > 0) ? ' · ' : ''}{t}</span>)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
