import { describe, expect, it } from 'vitest'
import { parseReceiptSubject } from '@/lib/receipt-expense-import'

const units = ['Q17', 'O15', 'C3']
describe('receipt subjects with the site number first', () => {
  it('reads "<site> <code> <amount>"', () => {
    const p = parseReceiptSubject('40037 TEC 64.84', units)
    expect([p.amount, p.code, p.store]).toEqual([64.84, 'TEC', '40037'])
    const q = parseReceiptSubject('42870 TEC 11.35 could not find C3‘s easy pass had to use tech card', units)
    expect([q.amount, q.code, q.store]).toEqual([11.35, 'TEC', '42870'])
    expect(q.description).toContain('easy pass')
  })
  it('never takes a bare site number as dollars', () => {
    const p = parseReceiptSubject('26860 Invoice Installed Wire to RUL Motor', units)
    expect(p.amount).toBeNull()
    expect(p.store).toBe('26860')
  })
  it('leaves the normal order alone', () => {
    expect(parseReceiptSubject('648.77 TEC 26941 rebar', units)).toMatchObject({ amount: 648.77, code: 'TEC', store: '26941' })
    expect(parseReceiptSubject('4350 WCW shop stock wire', units)).toMatchObject({ amount: 4350, code: 'WCW' })
    expect(parseReceiptSubject('20,692.56 BOL for Handymart Boyce parts', units)).toMatchObject({ amount: 20692.56, code: 'BOL' })
    expect(parseReceiptSubject('12000 TEC 32311 hotel', units)).toMatchObject({ amount: 12000, code: 'TEC', store: '32311' })
    expect(parseReceiptSubject('89.47TECPP16', units)).toMatchObject({ amount: 89.47, code: 'TEC' })
  })
})
