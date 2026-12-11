import { describe, expect, it } from 'vitest'
import { parseAreaType, rankByArea, isHauler, isConcreteSub, distanceLabel, pickRates, nearOrClosest, lookupHref, AREA_TYPE_INFO, type AreaVendor, type AreaUsage } from '@/lib/vendor-area'
import { rateLine } from '@/lib/vendor-rates'

const vendor = (id: string, over: Partial<AreaVendor> = {}): AreaVendor => ({
  id, name: id, category: 'disposal', subtype: null, contact_name: null, phone: null, email: null, account_number: null, notes: null,
  address: null, city: null, state: null, zip: null, lat: null, lng: null, service_area: null, ...over,
})
const use = (id: string, vendor_id: string, lat: number, lng: number, summary = 'Roll-off', used_on = '2026-11-01'): AreaUsage => ({
  id, vendor_id, site_number: null, site_address: null, lat, lng, used_on, summary, amount: null, unit_price: null, unit: null, source: null,
})

// La Plata MD and the two Southern Maryland roll-off companies added 12/11/26, plus a Richmond one.
const LA_PLATA = { lat: 38.5293, lng: -76.9753, label: 'La Plata, MD', kind: 'city' as const }
const CC = vendor('C & C Roll Off Inc', { subtype: 'Roll-off dumpsters', lat: 38.4282, lng: -76.7413 })        // Mechanicsville MD
const UCALL = vendor('U-Call, We Haul LLC', { subtype: 'Roll-off dumpsters', lat: 38.2912, lng: -76.6355 })     // Leonardtown MD
const RICHMOND = vendor('River City Rubbish', { subtype: 'Roll-off dumpsters', lat: 37.5407, lng: -77.4360 })
const LANDFILL = vendor('Frederick County MD Landfill', { subtype: 'Landfill', lat: 39.3895, lng: -77.3560 })

describe('Vendors by Area: picking the type', () => {
  it('reads ?type= and old spellings, and falls back to concrete', () => {
    expect(parseAreaType('concrete')).toBe('concrete')
    expect(parseAreaType('disposal')).toBe('disposal')
    expect(parseAreaType('vac-truck')).toBe('vac-truck')
    expect(parseAreaType('vac truck')).toBe('vac-truck')
    expect(parseAreaType('vactruck')).toBe('vac-truck')
    expect(parseAreaType('vac-trucks')).toBe('vac-truck')
    expect(parseAreaType('Roll-off')).toBe('disposal')
    expect(parseAreaType(['dump'])).toBe('disposal')
    expect(parseAreaType(undefined)).toBe('concrete')
    expect(parseAreaType('nonsense')).toBe('concrete')
  })
  it('maps each type to the con_vendors.category the table uses', () => {
    expect(AREA_TYPE_INFO.concrete.category).toBe('concrete')
    expect(AREA_TYPE_INFO.disposal.category).toBe('disposal')
    expect(AREA_TYPE_INFO['vac-truck'].category).toBe('vac truck')
  })
  it('keeps what was typed when switching type', () => {
    expect(lookupHref('disposal', '8005 Sudley Rd, Manassas VA')).toBe('/construction/vendors/lookup?type=disposal&q=8005+Sudley+Rd%2C+Manassas+VA')
    expect(lookupHref('vac-truck')).toBe('/construction/vendors/lookup?type=vac-truck')
  })
})

describe('Vendors by Area: ranking', () => {
  it('puts the Southern Maryland roll-off companies first for La Plata, and Richmond far behind', () => {
    const ranked = rankByArea([RICHMOND, UCALL, CC], [], LA_PLATA)
    expect(ranked.map(r => r.v.id)).toEqual(['C & C Roll Off Inc', 'U-Call, We Haul LLC', 'River City Rubbish'])
    const near = nearOrClosest(ranked, AREA_TYPE_INFO.disposal.nearMi)
    expect(near.fellBack).toBe(false)
    expect(near.rows.map(r => r.v.id)).toEqual(['C & C Roll Off Inc', 'U-Call, We Haul LLC'])
  })
  it('counts a past job near the place even when the yard is far', () => {
    const ranked = rankByArea([RICHMOND, CC], [use('u1', 'River City Rubbish', 38.53, -76.98)], LA_PLATA)
    expect(ranked[0].v.id).toBe('River City Rubbish')
    expect(ranked[0].nearUseMi).toBeLessThan(1)
  })
  it('ignores quotes when judging a past job', () => {
    const ranked = rankByArea([RICHMOND], [use('u1', 'River City Rubbish', 38.53, -76.98, 'QUOTE 123 - 30 yd')], LA_PLATA)
    expect(ranked[0].nearUseMi).toBeNull()
  })
  it('shows the closest few when nothing is near, never an empty list', () => {
    const ranked = rankByArea([LANDFILL, vendor('no address')], [], LA_PLATA)
    const r = nearOrClosest(ranked, 40, 3)
    expect(r.fellBack).toBe(true)
    expect(r.rows.map(x => x.v.id)).toEqual(['Frederick County MD Landfill'])
  })
  it('lists newest job first when there is no place', () => {
    const ranked = rankByArea([CC], [use('a', CC.id, 1, 1, 'x', '2026-01-01'), use('b', CC.id, 1, 1, 'x', '2026-06-01')], null)
    expect(ranked[0].uses.map(u => u.id)).toEqual(['b', 'a'])
    expect(ranked[0].plantMi).toBeNull()
  })
})

describe('Vendors by Area: groups and labels', () => {
  it('splits disposal into who comes to the job and where we take it', () => {
    for (const s of ['Roll-off dumpsters', 'Concrete haul-away']) expect(isHauler({ subtype: s })).toBe(true)
    for (const s of ['Landfill', 'Concrete recycling', null]) expect(isHauler({ subtype: s })).toBe(false)
  })
  it('knows a concrete sub from a plant', () => {
    expect(isConcreteSub({ subtype: 'Concrete sub (place & finish)' })).toBe(true)
    expect(isConcreteSub({ subtype: 'Ready mix' })).toBe(false)
    expect(isConcreteSub({ subtype: 'Volumetric (mixed on site)' })).toBe(false)
  })
  it('says what the miles are measured to', () => {
    expect(distanceLabel('concrete', { subtype: 'Ready mix' })).toBe('the plant')
    expect(distanceLabel('concrete', { subtype: 'Concrete sub (place & finish)' })).toBe('their office')
    expect(distanceLabel('disposal', { subtype: 'Landfill' })).toBe('the landfill')
    expect(distanceLabel('disposal', { subtype: 'Concrete recycling' })).toBe('the recycling yard')
    expect(distanceLabel('disposal', { subtype: 'Roll-off dumpsters' })).toBe('their yard')
    expect(distanceLabel('vac-truck', { subtype: 'Hydrovac' })).toBe('their yard')
  })
  it('picks the hourly truck lines for vac trucks and the roll-off / disposal lines for disposal', () => {
    const row = (id: string, summary: string, unit: string) => rateLine({ id, vendor_id: 'v', used_on: null, summary, unit_price: 100, unit, source: null })
    const lines = [row('a', 'RATE - Vacuum Truck w/ Operator', 'hour'), row('b', 'RATE - Labor: Technician', 'hour'), row('c', 'RATE - Disposal: Sludge / Tank Bottoms', 'gallon')]
    expect(pickRates('vac-truck', lines).map(l => l.id)).toEqual(['a'])
    expect(pickRates('disposal', lines).map(l => l.id)).toEqual(['c'])
    expect(pickRates('concrete', lines).map(l => l.id)).toEqual(['a', 'b', 'c'])
    expect(pickRates('disposal', [lines[1]]).map(l => l.id)).toEqual(['b'])
  })
})
