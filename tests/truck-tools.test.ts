import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/anthropic-credit', () => ({ isOutOfCredit: () => false, noteOutOfCredit: async () => {}, clearOutOfCredit: async () => {} }))
vi.mock('@/lib/ai-usage', () => ({ logClaudeUsage: async () => {} }))
vi.mock('@/lib/receipt-expense-import', () => ({ plausibleDate: (d: string) => d, RECEIPT_INBOXES: ['constructionreceipts'] }))
vi.mock('@/lib/receipt-submitter', () => ({ resolveSubmitter: async () => ({ profileId: null, name: null, email: null }) }))
vi.mock('@/lib/asset-tools', () => ({ DEFAULT_REPEAT_WINDOW_MONTHS: 12, loadRepeatsForNewItem: async () => [] }))
vi.mock('@/lib/notifications', () => ({ notifyRepeatToolPurchase: async () => {} }))

const { trucksIn, toolCost, lineAmount, canAssignTools, SHOP_STOCK, subjectAmount, subjectWithoutAmount, truckPickerGroups, keptCopy, vendorKey, datesClose } = await import('@/lib/truck-tools')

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
  it('fills the only unpriced line from the subtotal gap, with its tax share', () => {
    const ls = [{ qty: 1, description: 'snips', line_total: 20 }, { qty: 1, description: 'WRECKING BAR', line_total: null }]
    // subtotal 30 -> bar = 10; tax 1.50 over 30 -> 0.50
    expect(toolCost({ lines: [2], name: 'Bar', type: null, qty: 1, truck: null }, ls, { tax: 1.5, subtotal: 30 }, false)).toBe(10.5)
  })
  it('leaves an unpriced line at 0 when the math is not certain', () => {
    const ls = [{ qty: 1, description: 'snips', line_total: 20 }, { qty: 1, description: 'bar', line_total: null }, { qty: 1, description: 'tape', line_total: null }]
    expect(toolCost({ lines: [2], name: 'Bar', type: null, qty: 1, truck: null }, ls, { tax: 0, subtotal: 30 }, false)).toBe(0)
    const even = [{ qty: 1, description: 'snips', line_total: 30 }, { qty: 1, description: 'bar', line_total: null }]
    expect(toolCost({ lines: [2], name: 'Bar', type: null, qty: 1, truck: null }, even, { tax: 0, subtotal: 30 }, false)).toBe(0)
  })
  it('takes the email amount for a one-line receipt with no prices', () => {
    expect(toolCost({ lines: [1], name: 'Level', type: null, qty: 1, truck: null }, [{ qty: 1, description: 'level' }], {}, false, 22.23)).toBe(22.23)
  })
  it('prices a line from unit cost x qty', () => {
    expect(lineAmount({ qty: 2, unit_cost: 2.5 })).toBe(5)
  })
})

describe('subjectAmount', () => {
  it('reads a dash after the amount as a separator, not a minus', () => {
    expect(subjectAmount('42.10-HDP-R18 digging bar')).toBe(42.1)
    expect(subjectAmount('116.39- TEC- 28890- paint, drill bits')).toBe(116.39)
    expect(subjectAmount('63.58 - TEC- DEF for TT20')).toBe(63.58)
  })
  it('takes the amount off before looking for a unit', () => {
    const assets = [{ id: 'e337', unit_number: 'E337', email_aliases: ['337'] }, { id: 'o15', unit_number: 'O15', email_aliases: null }]
    expect(trucksIn(subjectWithoutAmount('337.79-TEC-SU-10335'), assets)).toEqual([])
    expect(trucksIn(subjectWithoutAmount('Fwd: 337.79 TEC SU-10335'), assets)).toEqual([])
    expect(trucksIn(subjectWithoutAmount('21.17 HDP O15 wire strippers'), assets).map(a => a.id)).toEqual(['o15'])
  })
  it('takes a leading minus as a return', () => {
    expect(subjectAmount('-23.29 HDP SU-10193 return')).toBe(-23.29)
    expect(subjectAmount('Re: 1,204.50 TEC Q17 tools')).toBe(1204.5)
    expect(subjectAmount('fuel for bobcat')).toBe(null)
  })
})

describe('truckPickerGroups', () => {
  it('puts trucks first and leaves out retired units', () => {
    const a = [
      { id: '1', unit_number: 'O15', status: 'active', asset_type: { name: 'Service Truck' } },
      { id: '2', unit_number: 'T073', status: 'active', asset_type: { name: 'Trailer' } },
      { id: '3', unit_number: 'E35', status: 'active', asset_type: [{ name: 'Retired' }] },
      { id: '4', unit_number: 'A1', status: 'retired', asset_type: { name: 'Pickup Truck' } },
      { id: '5', unit_number: 'H8', status: 'active', is_active: false, asset_type: { name: 'Service Truck' } },
    ]
    const g = truckPickerGroups(a)
    expect(g.trucks.map(x => x.id)).toEqual(['1'])
    expect(g.other.map(x => x.id)).toEqual(['2'])
    expect(truckPickerGroups(a, '4').trucks.map(x => x.id)).toEqual(['1', '4'])
  })
})

describe('keptCopy', () => {
  const c = (id: string, day: number, units: string[]) => ({ id, received_at: `2026-03-${10 + day}T12:00:00Z`, units })
  it('keeps the copy that names the truck', () => {
    expect(keptCopy([c('a', 0, []), c('b', 1, ['p16'])])?.id).toBe('b')
  })
  it('keeps the first one sent when they read the same', () => {
    expect(keptCopy([c('b', 4, []), c('a', 0, [])])?.id).toBe('a')
    expect(keptCopy([c('b', 2, ['q17']), c('a', 0, ['q17'])])?.id).toBe('a')
  })
  it('keeps the copy naming both trucks over one naming one of them', () => {
    expect(keptCopy([c('a', 0, ['nn14']), c('b', 0, ['nn14', 'p16'])])?.id).toBe('b')
  })
  it('keeps both when they name different trucks', () => {
    expect(keptCopy([c('a', 0, ['q17']), c('b', 0, ['o15'])])).toBeNull()
  })
})

describe('vendorKey / datesClose', () => {
  it('matches one vendor written two ways', () => {
    expect(vendorKey('The Home Depot #4602')).toBe(vendorKey('Home Depot'))
    expect(vendorKey("Lowe's Home Centers, LLC")).not.toBe(vendorKey('The Home Depot'))
  })
  it('allows a receipt date read a day off', () => {
    expect(datesClose('2026-05-25', '2026-05-26')).toBe(true)
    expect(datesClose('2026-05-01', '2026-05-26')).toBe(false)
    expect(datesClose(null, '2026-05-26')).toBe(true)
  })
})

describe('SHOP_STOCK', () => {
  it('spots shop purchases', () => {
    expect(SHOP_STOCK.test('187.52 ICN for shop stock fast foam and gun')).toBe(true)
    expect(SHOP_STOCK.test('40.00 HDP for the shop drill')).toBe(true)
    expect(SHOP_STOCK.test('21.17 HDP O15 shop vac')).toBe(false)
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
