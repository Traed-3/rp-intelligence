import { describe, expect, it } from 'vitest'
import { canUseConcreteLookup, canReadConstruction, canWriteConstruction, canSeeProjectPurchases } from '@/lib/construction'
import { roleMayVisit } from '@/lib/role-access'
import { buildSheets, matches, rateLine, rateText } from '@/lib/vendor-rates'

describe('Vendors and the concrete lookup: who gets in', () => {
  it('opens for the construction roles and the construction techs, nobody else', () => {
    for (const role of ['owner', 'manager', 'construction_superintendent', 'construction_tech'])
      expect(canUseConcreteLookup({ id: 'x', role })).toBe(true)
    for (const role of ['service_tech', 'mechanic', 'shop_employee', 'field_surveyor', null])
      expect(canUseConcreteLookup({ id: 'x', role })).toBe(false)
  })
  it('techs can look but not change a vendor, and get no other part of Construction', () => {
    expect(canWriteConstruction({ id: 'x', role: 'construction_tech' })).toBe(false)
    expect(canReadConstruction({ id: 'x', role: 'construction_tech' })).toBe(false)
  })
  it('lets a construction tech reach every Vendors page, and nothing else under Construction', () => {
    for (const p of ['/construction/vendors', '/construction/vendors/lookup', '/construction/vendors/concrete', '/construction/vendors/rates', '/construction/vendors/vac-trucks', '/construction/vendors/b36172cc-a3a8-4953-a55e-015a797ebd6d'])
      expect(roleMayVisit('construction_tech', p)).toBe(true)
    for (const p of ['/construction', '/construction/jobs', '/construction/materials', '/construction/vendorsX', '/construction/vendors/../jobs'])
      expect(roleMayVisit('construction_tech', p)).toBe(false)
    expect(roleMayVisit('service_tech', '/construction/vendors')).toBe(false)
  })
})

describe('Purchased & Received: who gets in', () => {
  it('opens for the construction roles and the construction techs, nobody else', () => {
    for (const role of ['owner', 'manager', 'construction_superintendent', 'construction_tech'])
      expect(canSeeProjectPurchases({ id: 'x', role })).toBe(true)
    for (const role of ['service_tech', 'mechanic', 'shop_employee', 'field_surveyor', null])
      expect(canSeeProjectPurchases({ id: 'x', role })).toBe(false)
  })
  it('lets a construction tech reach the list and a project, and still nothing else under Construction', () => {
    for (const p of ['/construction/received', '/construction/received/b36172cc-a3a8-4953-a55e-015a797ebd6d'])
      expect(roleMayVisit('construction_tech', p)).toBe(true)
    for (const p of ['/construction/receivedX', '/construction/received/../jobs', '/construction/jobs', '/construction/materials'])
      expect(roleMayVisit('construction_tech', p)).toBe(false)
    expect(roleMayVisit('service_tech', '/construction/received')).toBe(false)
  })
})

describe('Vendor rate sheets', () => {
  const row = (id: string, summary: string, unit_price: number | null, unit: string | null, vendor_id = 'v1') => ({ id, vendor_id, used_on: null, summary, unit_price, unit, source: 'Sheet' })
  it('reads the group and the wording out of a rate line', () => {
    expect(rateLine(row('a', 'RATE - Disposal: Sludge / Tank Bottoms', 1.25, 'gallon'))).toMatchObject({ group: 'Disposal', what: 'Sludge / Tank Bottoms' })
    expect(rateLine(row('b', 'RATE - Vacuum Truck w/ Operator', 145, 'hour'))).toMatchObject({ group: 'Trucks & crews', what: 'Vacuum Truck w/ Operator' })
    expect(rateLine(row('c', 'RATE - Disposal of Roll Off Contents: cost plus 10% per waste ticket', null, 'waste ticket'))).toMatchObject({ group: 'Disposal', what: 'Disposal of Roll Off Contents: cost plus 10% per waste ticket' })
  })
  it('leaves out rows that are not rates, and puts trucks before disposal', () => {
    const sheets = buildSheets([row('a', 'RATE - Disposal: DEF', 1.25, 'gallon'), row('b', 'RATE - Tanker w/ Operator', 165, 'hour'), row('c', 'QUOTE 15863 - flowable fill', 176, 'CY')])
    expect(sheets.get('v1')!.lines.map(l => l.id)).toEqual(['b', 'a'])
  })
  it('searches every word, and prints a rate with its unit', () => {
    const l = rateLine(row('a', 'RATE - Vacuum Truck w/ Operator', 145, 'hour'))
    expect(matches('vacuum hour', 'ACE Environmental', l)).toBe(true)
    expect(matches('ace truck', 'ACE Environmental', l)).toBe(true)
    expect(matches('sludge', 'ACE Environmental', l)).toBe(false)
    expect(rateText(l)).toBe('$145.00 / hour')
    expect(rateText({ ...l, price: null })).toBe('—')
  })
})
