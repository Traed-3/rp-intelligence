import { describe, expect, it } from 'vitest'
import { canUseConcreteLookup, canReadConstruction, canWriteConstruction } from '@/lib/construction'
import { roleMayVisit } from '@/lib/role-access'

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
    for (const p of ['/construction/vendors', '/construction/vendors/concrete', '/construction/vendors/b36172cc-a3a8-4953-a55e-015a797ebd6d'])
      expect(roleMayVisit('construction_tech', p)).toBe(true)
    for (const p of ['/construction', '/construction/jobs', '/construction/materials', '/construction/vendorsX', '/construction/vendors/../jobs'])
      expect(roleMayVisit('construction_tech', p)).toBe(false)
    expect(roleMayVisit('service_tech', '/construction/vendors')).toBe(false)
  })
})
