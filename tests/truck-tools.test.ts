import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/anthropic-credit', () => ({ isOutOfCredit: () => false, noteOutOfCredit: async () => {}, clearOutOfCredit: async () => {} }))
vi.mock('@/lib/ai-usage', () => ({ logClaudeUsage: async () => {} }))
vi.mock('@/lib/receipt-expense-import', () => ({ plausibleDate: (d: string) => d, RECEIPT_INBOXES: ['constructionreceipts'] }))
vi.mock('@/lib/receipt-submitter', () => ({ resolveSubmitter: async () => ({ profileId: null, name: null, email: null }) }))
vi.mock('@/lib/asset-tools', () => ({ DEFAULT_REPEAT_WINDOW_MONTHS: 12, loadRepeatsForNewItem: async () => [] }))
vi.mock('@/lib/notifications', () => ({ notifyRepeatToolPurchase: async () => {} }))

const { trucksIn, toolCost, lineAmount, canAssignTools } = await import('@/lib/truck-tools')

const fleet = [
  { id: 'o15', unit_number: 'O15' },
  { id: 'q17', unit_number: 'Q17' },
  { id: 'tt20', unit_number: 'TT20' },
  { id: 't20', unit_number: 'T20' },
  { id: 'a1', unit_number: 'A1' },
  { id: 'p185', unit_number: 'P185', email_aliases: ['Big Red'] },
]
const ids = (t: string) => trucksIn(t, fleet).map(a => a.id)

describe('trucksIn', () => {
  it('reads the unit from an email subject', () => {
    expect(ids('21.17 HDP O15 wire strippers')).toEqual(['o15'])
    expect(ids('48.10 TEC q17 sockets')).toEqual(['q17'])
  })
  it('takes a zero typed for the letter O', () => {
    expect(ids('21.17 HDP 015 wire strippers')).toEqual(['o15'])
  })
  it('takes a hyphen, and a space after a two-letter prefix', () => {
    expect(ids('12.00 TEC Q-17 level')).toEqual(['q17'])
    expect(ids('12.00 TEC TT 20 level')).toEqual(['tt20'])
  })
  it('does not read TT20 as T20 too', () => {
    expect(ids('80.00 HDP TT20 drill')).toEqual(['tt20'])
  })
  it('never reads a single-letter unit across a space', () => {
    expect(ids('9.99 TEC A 1/2 socket')).toEqual([])
    expect(ids('9.99 TEC A1 socket')).toEqual(['a1'])
  })
  it('does not match inside a longer word or number', () => {
    expect(ids('PO Q175 fittings')).toEqual([])
    expect(ids('store 32015 hammer')).toEqual([])
  })
  it('finds several trucks and aliases', () => {
    expect(ids('120.00 HDP O15 & Q17 tape measures')).toEqual(['o15', 'q17'])
    expect(ids('drill for big red')).toEqual(['p185'])
  })
  it('handles nothing', () => {
    expect(trucksIn(null, fleet)).toEqual([])
    expect(trucksIn('   ', fleet)).toEqual([])
  })
})

describe('toolCost', () => {
  const lines = [
    { qty: 1, description: 'wire stripper', line_total: 20 },
    { qty: 1, description: 'zip ties', line_total: 5 },
    { qty: 2, description: 'tape', unit_cost: 2.5 },
  ]
  it('adds the tool its share of the tax', () => {
    // subtotal 30, tax 1.80 -> 20 of 30 = 1.20
    expect(toolCost({ lines: [1], name: 'Stripper', type: null, qty: 1, truck: null }, lines, { tax: 1.8, subtotal: 30 }, false)).toBe(21.2)
  })
  it('works without a printed subtotal', () => {
    expect(toolCost({ lines: [1], name: 'Stripper', type: null, qty: 1, truck: null }, lines, { tax: 1.8 }, false)).toBe(21.2)
  })
  it('joins a two-line item', () => {
    const two = [{ qty: 1, description: '1006 123 456', line_total: 39.97 }, { qty: null, description: 'MILWAUKEE PLIERS', line_total: null }]
    expect(toolCost({ lines: [1, 2], name: 'Milwaukee pliers', type: null, qty: 1, truck: null }, two, { tax: 0 }, false)).toBe(39.97)
  })
  it('uses the receipt total for a lone tool on a receipt with no lines', () => {
    expect(toolCost({ lines: [], name: 'Drill', type: null, qty: 1, truck: null }, [], { total: 129.99 }, true)).toBe(129.99)
    expect(toolCost({ lines: [], name: 'Drill', type: null, qty: 1, truck: null }, [], { total: 129.99 }, false)).toBe(0)
  })
  it('prices a line from unit cost x qty', () => {
    expect(lineAmount({ qty: 2, unit_cost: 2.5 })).toBe(5)
  })
})

describe('canAssignTools', () => {
  it('is the office, never the field', () => {
    expect(canAssignTools('office_staff')).toBe(true)
    expect(canAssignTools('owner')).toBe(true)
    expect(canAssignTools('construction_tech')).toBe(false)
    expect(canAssignTools('viewer')).toBe(false)
    expect(canAssignTools(null)).toBe(false)
  })
})
