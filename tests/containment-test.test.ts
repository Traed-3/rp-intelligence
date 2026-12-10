import { describe, it, expect } from 'vitest'
import { parseMilitary, isMilitary, printTime, militaryInText, missingForItem, missingForHeader, type ItemRow, type TestRow } from '@/lib/containment-test'

// Hydro test rules (Trae, 12/10/26): RP writes every time in military time, and every box the state's form prints is
// needed before Finish, so a UDC can never again go out with its sensor question blank (SU-597, UDC 7/8).

describe('military time', () => {
  it('reads what techs type and gives back HH:MM', () => {
    expect(parseMilitary('13:00')).toBe('13:00')
    expect(parseMilitary('1300')).toBe('13:00')
    expect(parseMilitary('930')).toBe('09:30')
    expect(parseMilitary('9:05')).toBe('09:05')
    expect(parseMilitary('1:05 PM')).toBe('13:05')
    expect(parseMilitary('1:05pm')).toBe('13:05')
    expect(parseMilitary('12 am')).toBe('00:00')
    expect(parseMilitary('12:30 p.m.')).toBe('12:30')
    expect(parseMilitary('13')).toBe('13:00')
    expect(parseMilitary('1400 hrs')).toBe('14:00')
    expect(parseMilitary('1:00')).toBe('01:00')   // no AM / PM: military
  })
  it('empty is null, and something that is not a time is undefined (never guessed)', () => {
    expect(parseMilitary('')).toBeNull()
    expect(parseMilitary(null)).toBeNull()
    for (const bad of ['after lunch', '25:00', '13:60', '13 pm', '0 am', '12345']) expect(parseMilitary(bad)).toBeUndefined()
  })
  it('prints military when it can and as typed when it cannot; notes get their AM / PM times turned too', () => {
    expect(printTime('2:15 PM')).toBe('14:15')
    expect(printTime('around noon')).toBe('around noon')
    expect(isMilitary('09:30')).toBe(true); expect(isMilitary('9:30')).toBe(false); expect(isMilitary('1:00 PM')).toBe(false)
    expect(militaryInText('11/10/26 2:15 PM')).toBe('11/10/26 14:15')
  })
})

const item = (over: Partial<ItemRow>): ItemRow => ({
  id: 'i1', test_id: 't1', sort_order: 1, kind: 'udc', label: '7/8', kind_other: null, tank_size: null, product: null, manufacturer: null,
  construction: null, install_type: null, material: 'plastic', installed_after_2008: null, method: 'hydrostatic', debris_removed: true, visual: 'pass',
  riser_cap: null, drain_valve: null, depth: '9"', penetration_height: 'On the floor', wait_minutes: '15', start_time: '13:00', start_reading: '6"',
  end_time: '14:00', end_reading: '6"', level_change: '0"', threshold: '1/8"', ist_start_time: null, ist_start_reading: null, ist_end_time: null,
  ist_end_reading: null, sensor_restored: null, sensor_low: null, sensor_alarmed: null, sensor_shutoff: null, alarm_level: null, result: 'pass',
  failure_reported_at: null, notes: null, ...over,
})

describe('what Finish needs', () => {
  it('the SU-597 UDC 7/8 as it was sent: only the sensor answer is missing', () => {
    expect(missingForItem('VA', item({}))).toEqual(['sensors put back and working (yes / no / N/A)'])
    expect(missingForItem('VA', item({ sensor_restored: 'yes' }))).toEqual([])
  })
  it('a time not in military time is asked for again', () => {
    expect(missingForItem('VA', item({ sensor_restored: 'yes', start_time: '1:00 PM' }))).toEqual(['start time in military time (like 13:00)'])
  })
  it('Maryland asks its own boxes, and when a failure was reported', () => {
    const md = item({ material: null, debris_removed: null, visual: null, depth: null, wait_minutes: null, penetration_height: null })
    expect(missingForItem('MD', md)).toEqual(['single or double wall'])
    expect(missingForItem('MD', item({ construction: 'dw', result: 'fail' }))).toEqual(['when the failure was reported to MDE'])
    expect(missingForItem('MD', item({ kind: 'stp', label: 'RUL', construction: 'sw' }))).toEqual(['product'])
  })
  it('the report boxes: the contact may stay blank and its phone is asked for only with a contact; Maryland asks for the owner and weather', () => {
    const t = { state: 'VA', site_number: 'SU-597', facility_name: 'Sunoco', address: '597 Elden St', test_date: '2026-12-10', facility_id: '3009968',
      facility_contact: null, contact_phone: '(703) 471-7022', tester_name: 'Chevy Swartz', method_by: 'industry', method_other: null,
      test_equipment: null, equipment_precision: null, reason: 'other', reason_other: null } as unknown as TestRow
    expect(missingForHeader(t)).toEqual(['Test equipment used', 'Equipment precision', 'Other reason for the test (say what)'])
    expect(missingForHeader({ ...t, contact_phone: null } as TestRow)).not.toContain('Facility contact phone')   // no contact, no phone needed
    expect(missingForHeader({ ...t, facility_contact: 'John Muro', contact_phone: null } as TestRow)).toContain('Facility contact phone')
    expect(missingForHeader({ ...t, state: 'MD' } as TestRow)).toEqual(expect.arrayContaining(['UST owner name', 'Weather', 'Temperature', 'MDE certification # (MDIC-…)']))
  })
})
