import { computeRev19, REV19_CATEGORIES, type Rev19Inputs, type Rev19LineInput } from '@/lib/rev19'

/**
 * A quote or invoice for a role that does not see money (lib/role-access.ts NO_PRICING_ROLES): every line, what it is,
 * how many and how many hours, grouped the way the document is. No unit prices, rates, markups or totals are drawn,
 * and because this renders on the server none of them are sent to the browser either.
 */
export function DocLinesNoPricing({ items, inputs }: { items: Rev19LineInput[]; inputs: Rev19Inputs }) {
  const { lines } = computeRev19(items, inputs)
  const th = 'px-3 py-2 text-[11px] font-medium text-gray-500 uppercase tracking-wide'
  const groups = (['basic', 'additional'] as const).flatMap(section => REV19_CATEGORIES.map(c => ({ section, c, ls: lines.filter(l => l.section === section && l.category === c.n) })).filter(g => g.ls.length))
  if (!groups.length) return null
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-600">Prices, labor rates and totals are not part of your login. Everything else on this document is shown.</div>
      {groups.map(({ section, c, ls }) => (
        <div key={`${section}-${c.n}`} className="rp-card overflow-hidden">
          <h3 className="px-4 py-2.5 bg-blue-700 text-white text-sm font-semibold">{c.name}{section === 'additional' ? <span className="ml-2 text-xs font-normal text-white/70">(ADDITIONAL SCOPE)</span> : null}</h3>
          <div className="overflow-x-auto"><table className="rp-table w-full text-sm">
            <thead><tr className="bg-gray-50">
              {c.kind === 'labor' || c.kind === 'trip'
                ? <><th className={`${th} text-left`}>Day</th><th className={`${th} text-left w-full`}>Description</th><th className={`${th} text-right`}>{c.kind === 'labor' ? 'Men' : 'Techs'}</th><th className={`${th} text-right`}>{c.kind === 'labor' ? 'Hrs each' : 'Travel days'}</th><th className={`${th} text-right`}>{c.kind === 'labor' ? 'Hours' : 'Tech-days'}</th></>
                : <><th className={`${th} text-left`}>Part #</th><th className={`${th} text-left w-full`}>Description</th><th className={`${th} text-right`}>Qty</th></>}
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {ls.map((l, i) => (
                <tr key={i} className="align-top">
                  {c.kind === 'labor' || c.kind === 'trip'
                    ? <><td className="px-3 py-2 whitespace-nowrap text-gray-600">{l.day_label}</td><td className="px-3 py-2 text-gray-900">{l.crew === 'service' ? 'SERVICE TECH — ' : ''}{l.description}</td><td className="px-3 py-2 text-right tabular-nums">{c.kind === 'labor' ? l.men : l.techs}</td><td className="px-3 py-2 text-right tabular-nums">{c.kind === 'labor' ? l.hrs_each : l.travel_days}</td><td className="px-3 py-2 text-right tabular-nums font-medium">{c.kind === 'labor' ? l.labor_hours : l.quantity_effective}</td></>
                    : <><td className="px-3 py-2 font-mono text-xs whitespace-nowrap text-gray-600">{l.part_number}</td><td className="px-3 py-2 text-gray-900">{l.description}{l.price_flag === 'price_needed' && <span className="ml-2 rounded-full border border-pink-200 bg-pink-50 px-2 py-0.5 text-[11px] font-medium text-pink-800 whitespace-nowrap">vendor quote needed</span>}</td><td className="px-3 py-2 text-right tabular-nums">{l.quantity_effective}</td></>}
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      ))}
    </div>
  )
}
