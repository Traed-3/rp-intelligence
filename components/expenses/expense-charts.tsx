'use client'

import { useState } from 'react'
import type { GroupTotal } from '@/lib/expense-dashboard'

// Charts for the Expenses dashboard. Colors come from `.rp-viz` in app/globals.css (validated light + dark).
// Text always uses the text colors; a colored swatch beside it carries which slice / year it is.

const money0 = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const money2 = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const short = (n: number) => n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M` : n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${Math.round(n)}`
const SLOT: Record<string, string> = { jobs: 'var(--viz-1)', trucks: 'var(--viz-2)', fuel: 'var(--viz-3)', shop: 'var(--viz-4)', disposables: 'var(--viz-5)', other: 'var(--viz-6)' }

/** Where the month's money went: a donut with every slice named, its dollars and share listed beside it. */
export function SpendDonut({ groups, monthLabel }: { groups: GroupTotal[]; monthLabel: string }) {
  const [hot, setHot] = useState<string | null>(null)
  const total = groups.reduce((s, g) => s + g.total, 0)
  const R = 70, W = 22, C = 2 * Math.PI * R, GAP = groups.length > 1 ? 2 : 0
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((s, g) => s + g.share * C, 0))
  const shown = groups.find(g => g.key === hot)
  return (
    <div className="rp-viz flex flex-col sm:flex-row items-center gap-5">
      <svg viewBox="0 0 180 180" className="w-44 h-44 shrink-0" role="img" aria-label={`Spending for ${monthLabel} by type`}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="var(--hairline)" strokeWidth={W} />
        {groups.map((g, i) => {
          const len = Math.max(0, g.share * C - GAP)
          const seg = (
            <circle key={g.key} cx="90" cy="90" r={R} fill="none" stroke={SLOT[g.key]} strokeWidth={hot === g.key ? W + 4 : W}
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-starts[i]} transform="rotate(-90 90 90)"
              opacity={hot && hot !== g.key ? 0.45 : 1} className="cursor-pointer transition-[opacity,stroke-width]"
              onMouseEnter={() => setHot(g.key)} onMouseLeave={() => setHot(null)}>
              <title>{`${g.label}: ${money2(g.total)} (${Math.round(g.share * 100)}%)`}</title>
            </circle>
          )
          return seg
        })}
        <text x="90" y="86" textAnchor="middle" className="fill-foreground" style={{ fontSize: 17, fontWeight: 700 }}>
          {money0(shown ? shown.total : total)}
        </text>
        <text x="90" y="104" textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 10 }}>
          {shown ? shown.label : `spent in ${monthLabel.split(' ')[0]}`}
        </text>
      </svg>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {groups.map(g => (
          <li key={g.key} onMouseEnter={() => setHot(g.key)} onMouseLeave={() => setHot(null)}
            className={`flex items-center gap-2 rounded-md px-1.5 py-1 ${hot === g.key ? 'bg-raised' : ''}`}>
            <span className="size-3 shrink-0 rounded-sm" style={{ background: SLOT[g.key] }} aria-hidden />
            <span className="flex-1 truncate text-foreground">{g.label}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{Math.round(g.share * 100)}%</span>
            <span className="w-24 text-right font-semibold tabular-nums text-foreground">{money0(g.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type YearRow = { month: number; name: string; values: { year: number; total: number | null; receipts: number }[] }

/** Jan..Dec, one bar per year side by side, so a month can be read against the same month in earlier years. */
export function YearBars({ rows, years, top, step, thisYear, thisMonth }: {
  rows: YearRow[]; years: number[]; top: number; step: number; thisYear: number; thisMonth: number
}) {
  const [hot, setHot] = useState<number | null>(null)
  const yrColor = (y: number) => {
    const i = years.length - 1 - years.indexOf(y)   // 0 = newest
    return i === 0 ? 'var(--viz-yr-new)' : i === 1 ? 'var(--viz-yr-mid)' : 'var(--viz-yr-old)'
  }
  const Wd = 720, H = 240, L = 46, B = 22, T = 8
  const plotW = Wd - L - 4, plotH = H - B - T, groupW = plotW / 12
  const barW = Math.min(18, (groupW - 10 - (years.length - 1) * 2) / Math.max(1, years.length))
  const y = (v: number) => T + plotH - (Math.max(0, v) / top) * plotH
  const ticks: number[] = []
  for (let v = 0; v <= top + 0.5; v += step) ticks.push(v)
  const hotRow = hot != null ? rows[hot - 1] : null

  return (
    <div className="rp-viz">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {years.map(yr => (
          <span key={yr} className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: yrColor(yr) }} aria-hidden />{yr}</span>
        ))}
        {years.length < 2 && <span>Last year’s months show up here as receipts from before {thisYear} come in.</span>}
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${Wd} ${H}`} className="w-full h-auto" role="img" aria-label="Spending by month, each year side by side">
          {ticks.map(v => (
            <g key={v}>
              <line x1={L} x2={Wd - 4} y1={y(v)} y2={y(v)} stroke="var(--hairline)" strokeWidth="1" />
              <text x={L - 6} y={y(v) + 3.5} textAnchor="end" className="fill-muted-foreground" style={{ fontSize: 10 }}>{short(v)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const gx = L + i * groupW
            const inner = years.length * barW + (years.length - 1) * 2
            const x0 = gx + (groupW - inner) / 2
            return (
              <g key={r.month} onMouseEnter={() => setHot(r.month)} onMouseLeave={() => setHot(null)} className="cursor-default">
                <rect x={gx} y={T} width={groupW} height={plotH + B} fill={hot === r.month ? 'var(--hairline)' : 'transparent'} opacity={0.5} />
                {r.values.map((v, j) => {
                  if (v.total == null || v.total <= 0) return null
                  const bx = x0 + j * (barW + 2), by = y(v.total), bh = T + plotH - by, rad = Math.min(4, bh, barW / 2)
                  return (
                    <path key={v.year} fill={yrColor(v.year)}
                      d={`M${bx},${T + plotH} V${by + rad} Q${bx},${by} ${bx + rad},${by} H${bx + barW - rad} Q${bx + barW},${by} ${bx + barW},${by + rad} V${T + plotH} Z`} />
                  )
                })}
                <text x={gx + groupW / 2} y={H - 6} textAnchor="middle"
                  className={r.month === thisMonth ? 'fill-foreground' : 'fill-muted-foreground'} style={{ fontSize: 11, fontWeight: r.month === thisMonth ? 700 : 400 }}>{r.name}</text>
              </g>
            )
          })}
          <line x1={L} x2={Wd - 4} y1={T + plotH} y2={T + plotH} stroke="var(--border)" strokeWidth="1" />
        </svg>
        {hotRow && (
          <div className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md"
            style={{ left: `${Math.min(78, Math.max(0, ((hotRow.month - 0.5) / 12) * 100 - 8))}%` }}>
            <p className="mb-1 font-semibold text-foreground">{hotRow.name}</p>
            {hotRow.values.slice().reverse().map(v => (
              <p key={v.year} className="flex items-center gap-2 text-foreground">
                <span className="size-2.5 rounded-sm" style={{ background: yrColor(v.year) }} aria-hidden />
                <span className="flex-1">{v.year}</span>
                <span className="font-semibold tabular-nums">{v.total == null ? 'no receipts' : money0(v.total)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-primary">Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-right tabular-nums">
            <thead><tr className="text-muted-foreground"><th className="py-1 text-left font-medium">Month</th>{years.map(yr => <th key={yr} className="py-1 font-medium">{yr}</th>)}</tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.month} className="border-t border-hairline">
                  <td className="py-1 text-left text-foreground">{r.name}</td>
                  {r.values.map(v => <td key={v.year} className="py-1 text-foreground">{v.total == null ? '—' : money0(v.total)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
