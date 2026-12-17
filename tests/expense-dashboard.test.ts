import { describe, expect, it } from 'vitest'
import { groupSpend, niceMax, pctChange, spendGroup, topCharged, yearCompare } from '@/lib/expense-dashboard'

describe('expenses dashboard', () => {
  it('sorts each receipt into one slice', () => {
    expect(spendGroup({ amount: 1, expense_type: 'project', con_jobs: { site_number: 'SU-7100' } })).toBe('jobs')
    expect(spendGroup({ amount: 1, expense_type: 'store', store_number: '40013' })).toBe('jobs')
    expect(spendGroup({ amount: 1, expense_type: 'asset', assets: { unit_number: 'Q17' } })).toBe('trucks')
    expect(spendGroup({ amount: 1, expense_type: 'asset', is_fuel: true, assets: { unit_number: 'Q17' } })).toBe('fuel')
    expect(spendGroup({ amount: 1, expense_type: 'general' })).toBe('shop')
    expect(spendGroup({ amount: 1, expense_type: 'general', category_custom: 'Disposables' })).toBe('disposables')
    expect(spendGroup({ amount: 1, expense_type: 'general', category_custom: 'Office' })).toBe('other')
  })
  it('totals the slices in a fixed order with shares', () => {
    const g = groupSpend([
      { amount: 300, expense_type: 'general' },
      { amount: 100, expense_type: 'store', store_number: '40013' },
      { amount: -20, expense_type: 'store', store_number: '40013' },
    ])
    expect(g.map(x => [x.key, x.total])).toEqual([['jobs', 80], ['shop', 300]])
    expect(g[1].share).toBeCloseTo(300 / 380)
  })
  it('ranks what was charged', () => {
    const t = topCharged([
      { amount: 50, expense_type: 'store', store_number: '40013' },
      { amount: 70, expense_type: 'store', store_number: '40013' },
      { amount: 90, expense_type: 'asset', assets: { unit_number: 'Q17' } },
    ])
    expect(t.map(x => [x.label, x.total])).toEqual([['40013', 120], ['Q17', 90]])
  })
  it('lines up Jan..Dec by year and leaves missing months empty', () => {
    const c = yearCompare([{ ym: '2025-12', total: 1000, receipts: 4 }, { ym: '2026-01', total: 500, receipts: 2 }, { ym: '2026-12', total: 900, receipts: 3 }], 2026)
    expect(c.years).toEqual([2025, 2026])
    expect(c.rows[0].values).toEqual([{ year: 2025, total: null, receipts: 0 }, { year: 2026, total: 500, receipts: 2 }])
    expect(c.rows[11].values.map(v => v.total)).toEqual([1000, 900])
    expect(c.max).toBe(1000)
  })
  it('keeps only the newest three years', () => {
    const c = yearCompare(['2022', '2023', '2024', '2025'].map(y => ({ ym: `${y}-01`, total: 1, receipts: 1 })), 2025)
    expect(c.years).toEqual([2023, 2024, 2025])
  })
  it('percent change and axis tops', () => {
    expect(pctChange(150, 100)).toBe(50)
    expect(pctChange(150, 0)).toBeNull()
    expect(niceMax(87_547)).toEqual({ top: 100_000, step: 25_000 })
    expect(niceMax(0).top).toBe(1000)
  })
})
