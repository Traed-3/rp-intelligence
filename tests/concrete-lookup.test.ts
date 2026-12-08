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
  it('hides the whole line when a price is written some other way', () => {
    for (const t of ['4 CY at $ 175 each', '200 USD per load', '175 dollars a yard', 'freight 30 per yard', 'about 1.2k total', 'QUOTE only: price list, 4000 PSI base'])
      expect(noMoney(t)).toBe('')
  })
  it('keeps every real job line on file today readable or hidden, never with a figure', () => {
    const lines = [
      '2 CY 4000 PSI + $175 minimum load + $67 fuel surcharge',
      '3 CY 4000 PSI AE + $250 delivery, under-5-yard fee $130 x2, fuel $70, fiber, hot water',
      '4 CY 4000 PSI AE with fiber + freight $30/CY, short haul $60',
      'Two 6 CY loads, 4000 PSI commercial air with fiber, $1,273.06 per load',
      'QUOTE 15863 - flowable fill $176/CY + $3 env + $6 fuel (+$5.75 winter Nov-Mar), short load $27/yd under 10, from RJ Wolford',
    ]
    for (const t of lines) expect(noMoney(t)).not.toMatch(/\$|\d+\.\d\d|\b(?:175|67|250|130|70|30|60|1,273|176|27)\b/)
  })
})
