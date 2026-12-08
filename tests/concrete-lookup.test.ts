import { describe, expect, it } from 'vitest'
import { noMoney } from '@/lib/vendor-lookup'
import { canUseConcreteLookup, canReadConstruction } from '@/lib/construction'
import { roleMayVisit } from '@/lib/role-access'

describe('Concrete vendor lookup access', () => {
  it('opens for the construction roles and the construction techs, nobody else', () => {
    for (const role of ['owner', 'manager', 'construction_superintendent', 'construction_tech'])
      expect(canUseConcreteLookup({ id: 'x', role })).toBe(true)
    for (const role of ['service_tech', 'mechanic', 'shop_employee', 'field_surveyor', null])
      expect(canUseConcreteLookup({ id: 'x', role })).toBe(false)
    expect(canReadConstruction({ id: 'x', role: 'construction_tech' })).toBe(false)   // techs get the lookup only, read-only
  })
  it('lets a construction tech reach the lookup page but no other vendor page', () => {
    expect(roleMayVisit('construction_tech', '/construction/vendors/concrete')).toBe(true)
    expect(roleMayVisit('construction_tech', '/construction/vendors')).toBe(false)
    expect(roleMayVisit('construction_tech', '/construction/vendors/b36172cc-a3a8-4953-a55e-015a797ebd6d')).toBe(false)
    expect(roleMayVisit('service_tech', '/construction/vendors/concrete')).toBe(false)
  })
})

describe('noMoney (job lines a tech sees)', () => {
  it('drops dollar figures and keeps the rest readable', () => {
    expect(noMoney('Flowable fill for tank closure, 48 CY (6 loads), $183.55/CY all-in')).toBe('Flowable fill for tank closure, 48 CY (6 loads), all-in')
    expect(noMoney('QUOTE only: ground-up concrete (sign foundation $8,404, canopy pads $18,561, canopy slab 4,598 SF $39,423)'))
      .toBe('QUOTE only: ground-up concrete (sign foundation, canopy pads, canopy slab 4,598 SF)')
    expect(noMoney('5 CY 4000 PSI AE pea stone')).toBe('5 CY 4000 PSI AE pea stone')
    expect(noMoney(null)).toBe('')
  })
})
