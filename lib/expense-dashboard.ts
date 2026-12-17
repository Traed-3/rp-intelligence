// Expenses dashboard (Trae, 12/16/26: "a dashboard style starting page for expenses with a pie graph for the month ...
// once we get some years in here I would like to compare months in previous years with a bar graph").
// Pure: the page loads the rows, these shape them, tests/expense-dashboard.test.ts checks them.

import { chargedTo, DISPOSABLES_STOCK, SHOP_STOCK } from '@/lib/expense-display'

/** The donut's slices, in a FIXED order: each keeps its color whatever month is shown. */
export const SPEND_GROUPS = [
  { key: 'jobs', label: 'Jobs & sites' },
  { key: 'trucks', label: 'Trucks & equipment' },
  { key: 'fuel', label: 'Fuel' },
  { key: 'shop', label: SHOP_STOCK },
  { key: 'disposables', label: DISPOSABLES_STOCK },
  { key: 'other', label: 'Other overhead' },
] as const
export type SpendGroupKey = (typeof SPEND_GROUPS)[number]['key']

export type SpendRow = {
  amount: number | string
  expense_type?: string | null
  is_fuel?: boolean | null
  store_number?: string | null
  project_number?: string | null
  category_custom?: string | null
  assets?: { unit_number?: string | null } | null
  con_jobs?: { site_number?: string | null } | null
  expense_categories?: { name?: string | null } | null
}

export function spendGroup(e: SpendRow): SpendGroupKey {
  if (e.is_fuel) return 'fuel'
  const to = chargedTo(e)
  if (to.kind === 'site') return 'jobs'
  if (to.kind === 'asset') return 'trucks'
  if (to.label === SHOP_STOCK) return 'shop'
  if (to.label === DISPOSABLES_STOCK) return 'disposables'
  return 'other'
}

export type GroupTotal = { key: SpendGroupKey; label: string; total: number; count: number; share: number }

/** Spend per slice for one month. Returns and refunds count against their slice; a slice under $0 is dropped. */
export function groupSpend(rows: SpendRow[]): GroupTotal[] {
  const sums = new Map<SpendGroupKey, { total: number; count: number }>()
  for (const r of rows) {
    const k = spendGroup(r)
    const s = sums.get(k) ?? { total: 0, count: 0 }
    s.total += Number(r.amount) || 0; s.count++
    sums.set(k, s)
  }
  const kept = SPEND_GROUPS.map(g => ({ ...g, ...(sums.get(g.key) ?? { total: 0, count: 0 }) })).filter(g => g.total > 0.005)
  const all = kept.reduce((s, g) => s + g.total, 0)
  return kept.map(g => ({ key: g.key, label: g.label, total: round(g.total), count: g.count, share: all ? g.total / all : 0 }))
}

/** The biggest things charged this month (sites and trucks; overhead buckets too), largest first. */
export function topCharged(rows: SpendRow[], n = 8): { label: string; kind: string; total: number; count: number }[] {
  const m = new Map<string, { label: string; kind: string; total: number; count: number }>()
  for (const r of rows) {
    const to = chargedTo(r)
    const k = `${to.kind}|${to.label}`
    const s = m.get(k) ?? { label: to.label, kind: to.kind, total: 0, count: 0 }
    s.total += Number(r.amount) || 0; s.count++
    m.set(k, s)
  }
  return [...m.values()].filter(v => v.total > 0.005).sort((a, b) => b.total - a.total).slice(0, n).map(v => ({ ...v, total: round(v.total) }))
}

export type MonthTotal = { ym: string; total: number | string; receipts: number | string }
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Jan..Dec, one value per year, for the newest `maxYears` years that have any spend.
 * A month with no receipts on file is null (drawn as no bar), never 0, so a year that starts in December
 * does not look like eleven months of nothing spent.
 */
export function yearCompare(months: MonthTotal[], thisYear: number, maxYears = 3) {
  const by = new Map(months.map(m => [m.ym, { total: Number(m.total) || 0, receipts: Number(m.receipts) || 0 }]))
  const years = [...new Set(months.map(m => Number(m.ym.slice(0, 4))))]
    .filter(y => y <= thisYear).sort((a, b) => b - a).slice(0, maxYears).sort((a, b) => a - b)
  const rows = MONTH_NAMES.map((name, i) => ({
    month: i + 1,
    name,
    values: years.map(y => {
      const v = by.get(`${y}-${String(i + 1).padStart(2, '0')}`)
      return { year: y, total: v ? round(v.total) : null, receipts: v?.receipts ?? 0 }
    }),
  }))
  const max = Math.max(0, ...rows.flatMap(r => r.values.map(v => v.total ?? 0)))
  return { years, rows, max }
}

/** Change from `before` to `now` as a whole percent, or null when there is nothing to compare against. */
export function pctChange(now: number, before: number | null | undefined): number | null {
  if (before == null || Math.abs(before) < 0.01) return null
  return Math.round(((now - before) / Math.abs(before)) * 100)
}

/** A nice round top for a money axis: 0, then 4-5 even steps. */
export function niceMax(v: number): { top: number; step: number } {
  if (v <= 0) return { top: 1000, step: 250 }
  const raw = v / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= raw)!
  return { top: Math.ceil(v / step) * step, step }
}

const round = (n: number) => Math.round(n * 100) / 100
