import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/anthropic-credit', () => ({ isOutOfCredit: () => false, noteOutOfCredit: async () => {}, clearOutOfCredit: async () => {} }))
vi.mock('@/lib/ai-usage', () => ({ logClaudeUsage: async () => {} }))
vi.mock('@/lib/receipt-expense-import', () => ({ plausibleDate: (d: string) => d, RECEIPT_INBOXES: ['constructionreceipts'] }))
vi.mock('@/lib/receipt-submitter', () => ({ resolveSubmitter: async () => ({ profileId: null, name: null, email: null }) }))
vi.mock('@/lib/asset-tools', () => ({ DEFAULT_REPEAT_WINDOW_MONTHS: 12, loadRepeatsForNewItem: async () => [] }))
vi.mock('@/lib/notifications', () => ({ notifyRepeatToolPurchase: async () => {} }))

const { readLogEmail, unitsIn, directionOf, siteOf, unitState, trailerLogSubject, isMessageSubject, NOT_CREW_SENDER } = await import('@/lib/equipment-log')
type LogAsset = import('@/lib/equipment-log').LogAsset
type MoveRow = import('@/lib/equipment-log').MoveRow

const A = (unit: string, type: string, aliases: string[] = []): LogAsset => ({ id: unit, unit_number: unit, type, email_aliases: aliases })
const ASSETS: LogAsset[] = [
  ...['N14', 'Q17', 'O15', 'OO15', 'TT20', 'T20', 'E5', 'P16', 'U21', 'LL12', 'L12', 'RR18', 'R18', 'C3', 'CC3', 'D4'].map(u => A(u, 'Service Truck')),
  A('X24', 'Other'),
  ...['T074', 'T170', 'T280', 'T363', 'T477', 'T642', 'T745', 'T835', 'T924'].map(u => A(u, 'Trailer')),
  A('T189', 'Retired'),
  A('BC1', 'Machine'), A('BC3', 'Machine'),
  A('E35', 'Equipment', ['mini excavator', 'mini ex']),
]
const STORES = new Set(['40103', '34516'])
const isSite = (n: string) => STORES.has(n)
const read = (subject: string, extra: Partial<{ has_att: boolean; site: string | null; fromMailbox: boolean }> = {}) =>
  readLogEmail({ subject, has_att: false, ...extra }, ASSETS, isSite)
const brief = (subject: string, extra = {}) => read(subject, extra).map(r => [r.unit_text, r.kind, r.with_asset_id, r.site])

describe('readLogEmail: what the crews really send', () => {
  it('truck, mileage, oil, trailer and skid steer', () => {
    expect(brief('PTI-N14-105187-9/Trl.642/BC3')).toEqual([
      ['T642', 'out', 'N14', null], ['BC3', 'out', 'N14', null], ['N14', 'pti', null, null],
    ])
  })
  it('slashes, the trailer by its number alone, the mini ex by name', () => {
    expect(brief('RR18/745/BC1')).toEqual([['T745', 'out', 'RR18', null], ['BC1', 'out', 'RR18', null], ['RR18', 'pti', null, null]])
    expect(brief('LL12/363/Mini Ex')).toEqual([['T363', 'out', 'LL12', null], ['E35', 'out', 'LL12', null], ['LL12', 'pti', null, null]])
  })
  it('"U 21" typed with a space', () => {
    expect(brief('U 21 504105-7 835 O')).toEqual([['T835', 'out', 'U21', null], ['U21', 'pti', null, null]])
    expect(brief('U21-504352-7-924 O')).toEqual([['T924', 'out', 'U21', null], ['U21', 'pti', null, null]])
  })
  it('the store number is the job, the number after the truck is its mileage', () => {
    expect(brief('PTI-Q17-T170-40103-O')).toEqual([['T170', 'out', 'Q17', '40103'], ['Q17', 'pti', null, '40103']])
    expect(brief('O15-30632-PTI')).toEqual([['O15', 'pti', null, null]])
    expect(siteOf('Q17-40103-PTI', null, ASSETS, isSite)).toBe(null)
    expect(brief('PTI-Q17-T280-SU-8001-O', { site: 'SU-8001' })).toEqual([['T280', 'out', 'Q17', 'SU-8001'], ['Q17', 'pti', null, 'SU-8001']])
  })
  it('a trailer with no O is still signed out; I brings it back', () => {
    expect(brief('O15-32009-074-PTI')).toEqual([['T074', 'out', 'O15', null], ['O15', 'pti', null, null]])
    expect(brief('T642-34516-I')).toEqual([['T642', 'in', null, '34516']])
  })
  it('a truck PTI on its own', () => {
    expect(brief('TT20 PTI')).toEqual([['TT20', 'pti', null, null]])
    expect(brief('Pti q17 318956.5')).toEqual([['Q17', 'pti', null, null]])
    expect(brief('X24-356528-12.489-9')).toEqual([['X24', 'pti', null, null]])
  })
  it('decimals are never a trailer number', () => {
    expect(unitsIn('X24-356528-12.745-9', ASSETS).tracked).toEqual([])
  })
  it('a trailer number not in Assets goes to review', () => {
    const rows = read('PTI-E5-234385-9/Trl.6170')
    expect(rows.map(r => [r.unit_text, r.kind, r.asset_id])).toEqual([['T6170', 'out', null], ['E5', 'pti', 'E5']])
    expect(rows[0].review).toMatch(/6170 is not in Assets/)
  })
  it('no unit at all goes to review', () => {
    const [r] = read('12/17/26 PTI 343721', { has_att: true })
    expect(r.kind).toBe('pti')
    expect(r.review).toMatch(/No trailer/)
  })
  it('TEST emails are set aside', () => {
    expect(read('TEST 015-12345-O')).toEqual([expect.objectContaining({ kind: 'note', dismiss: 'Test email', asset_id: null })])
    expect(read('TESTING J10-12345-O')).toEqual([expect.objectContaining({ kind: 'note', dismiss: 'Test email' })])
  })
  it('replies, sentences and the mailbox itself never move a trailer', () => {
    expect(brief('Re: N14/642/BC3')).toEqual([['T642', 'note', 'N14', null], ['BC3', 'note', 'N14', null], ['N14', 'note', null, null]])
    expect(isMessageSubject('T642-Bobcat binder not secured properly')).toBe(true)
    expect(read('T642-Bobcat binder not secured properly')[0].kind).toBe('note')
    expect(read('N14/642', { fromMailbox: true })[0].kind).toBe('note')
    expect(isMessageSubject('074 Dump Trailer PTI')).toBe(false)
  })
  it('retired units are left out', () => {
    expect(unitsIn('T189 out', ASSETS).tracked).toEqual([])
  })
})

describe('directionOf', () => {
  it('reads O / I at the end or in capitals', () => {
    expect(directionOf('BC1-34516-O')).toBe('out')
    expect(directionOf('BC1-34516-I')).toBe('in')
    expect(directionOf('O15, TJD, IN, CLEAN')).toBe('in')
    expect(directionOf('tools left in BC3 truck')).toBe(null)
  })
})

describe('senders', () => {
  it('Google notices are not crew mail', () => {
    expect(NOT_CREW_SENDER.test('no-reply@accounts.google.com')).toBe(true)
    expect(NOT_CREW_SENDER.test('no-reply@google.com')).toBe(true)
    expect(NOT_CREW_SENDER.test('drewlewis.rp@gmail.com')).toBe(false)
  })
})

describe('unitState', () => {
  const r = (over: Partial<MoveRow>): MoveRow => ({
    id: Math.random().toString(), asset_id: 'T642', unit_text: 'T642', kind: 'out', site: null, with_asset_id: null, person_id: null, person_name: 'Drew',
    person_email: null, happened_at: '2026-12-15T13:00:00Z', source: 'email', subject: null, has_att: false, pretrip_id: null,
    review: null, dismissed_at: null, note: null, mailbox_id: null, gmail_id: null, ...over,
  })
  it('newest out / in decides; set-aside rows do not count', () => {
    const s = unitState([
      r({ happened_at: '2026-12-14T13:00:00Z' }),
      r({ kind: 'in', happened_at: '2026-12-16T13:00:00Z', dismissed_at: '2026-12-16T14:00:00Z' }),
      r({ happened_at: '2026-12-16T13:00:00Z', person_name: 'Terrance' }),
    ], Date.parse('2026-12-17T13:00:00Z'))
    expect(s.status).toBe('out')
    expect(s.last?.person_name).toBe('Terrance')
    expect(s.daysOut).toBe(1)
  })
})

describe('trailerLogSubject', () => {
  it('follows Peggy\'s unit - job - O/I', () => {
    expect(trailerLogSubject({ unit: 'T642', site: '34516', direction: 'out', checkedBy: 'Tristin J Dondero', flagged: false })).toBe('T642-34516-O PTI TJD')
  })
})

describe('the line on the boards', () => {
  it('lists the trailer before the machine', async () => {
    const { outLine } = await import('@/lib/equipment-log-data')
    const o = (unit: string) => ({ unit, assetId: unit, truck: 'RR18', site: null, at: '', personId: null, personName: null, personEmail: null })
    expect(outLine([o('BC1'), o('T745')])).toBe('T745 + BC1 with RR18')
  })
})
