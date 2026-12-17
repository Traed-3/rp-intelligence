import { describe, expect, it } from 'vitest'
import {
  batchRows, canDeleteCsi, canWriteCsi, itemTitle, matchesSearch, parseSerials, statusDate, type CsiItem,
} from '@/lib/customer-supplied'
import { roleMayVisit } from '@/lib/role-access'

const item = (over: Partial<CsiItem> = {}): CsiItem => ({
  id: 'a', company_id: 'c', batch_id: null, item_type: 'dispenser', description: null, manufacturer: 'Gilbarco', model: 'Encore 700 S',
  serial_number: 'GB123', quantity: 1, customer: '7-Eleven', site_number: '45966', site_id: null, con_job_id: null, status: 'at_rps',
  shipped_by: 'M&M', reference: 'PS-1001', expected_date: null, received_date: '2026-12-16', received_by: 'Kelly Sorensen',
  storage_location: 'Shop yard', condition: 'good', damage_notes: null, delivered_date: null, delivered_by: null,
  installed_date: null, returned_date: null, notes: null, photos: [], created_by: null, created_by_name: null,
  created_at: '2026-12-16T15:00:00Z', updated_at: '2026-12-16T15:00:00Z', ...over,
})

describe('parseSerials', () => {
  it('takes one per line, commas or semicolons, and drops blanks and doubles', () => {
    expect(parseSerials('GB1\n\nGB2, GB3; gb1\n')).toEqual(['GB1', 'GB2', 'GB3'])
  })
  it('strips an S/N or Serial # label', () => {
    expect(parseSerials('S/N: 7AB123\nSerial # 7AB124\nsn-7AB125')).toEqual(['7AB123', '7AB124', '7AB125'])
  })
  it('handles nothing typed', () => {
    expect(parseSerials('')).toEqual([])
    expect(parseSerials(null)).toEqual([])
  })
})

describe('batchRows', () => {
  it('gives every serial its own row', () => {
    expect(batchRows('dispenser', 3, ['A', 'B', 'C'])).toEqual([
      { serial: 'A', quantity: 1 }, { serial: 'B', quantity: 1 }, { serial: 'C', quantity: 1 },
    ])
  })
  it('makes one row per dispenser when no serials are known yet', () => {
    expect(batchRows('dispenser', 4, [])).toHaveLength(4)
  })
  it('keeps three valances as one line with Qty 3', () => {
    expect(batchRows('valance', 3, [])).toEqual([{ serial: null, quantity: 3 }])
  })
  it('adds blank rows for dispensers past the serials typed, one remainder row for other kinds', () => {
    expect(batchRows('dispenser', 3, ['A'])).toEqual([{ serial: 'A', quantity: 1 }, { serial: null, quantity: 1 }, { serial: null, quantity: 1 }])
    expect(batchRows('stp', 3, ['A'])).toEqual([{ serial: 'A', quantity: 1 }, { serial: null, quantity: 2 }])
  })
  it('never makes fewer than one row', () => {
    expect(batchRows('other', 0, [])).toEqual([{ serial: null, quantity: 1 }])
  })
})

describe('itemTitle and statusDate', () => {
  it('names the make and model, the description and a quantity', () => {
    expect(itemTitle(item({ description: '3+0' }))).toBe('Gilbarco Encore 700 S · 3+0')
    expect(itemTitle(item({ item_type: 'valance', manufacturer: null, model: null, quantity: 3 }))).toBe('Valance / topper ×3')
  })
  it('gives the date that goes with where it is now', () => {
    expect(statusDate(item())).toBe('2026-12-16')
    expect(statusDate(item({ status: 'at_site', delivered_date: '2026-12-18' }))).toBe('2026-12-18')
    expect(statusDate(item({ status: 'expected' }))).toBeNull()
  })
})

describe('matchesSearch', () => {
  it('needs every word somewhere in the item', () => {
    expect(matchesSearch(item(), '45966 gilbarco')).toBe(true)
    expect(matchesSearch(item(), 'ps-1001')).toBe(true)
    expect(matchesSearch(item(), '45966 wayne')).toBe(false)
    expect(matchesSearch(item(), 'SU-8001', 'SU-8001 job 26-114')).toBe(true)
    expect(matchesSearch(item({ condition: 'damaged', damage_notes: 'door dented' }), 'damaged dented')).toBe(true)
    expect(matchesSearch(item(), 'damaged')).toBe(false)
  })
})

describe('who may log and delete', () => {
  it('lets the office log deliveries (Kelly is office_staff) and the techs move them', () => {
    for (const r of ['owner', 'manager', 'office_staff', 'construction_admin', 'construction_tech', 'service_tech', 'parts_manager']) expect(canWriteCsi(r)).toBe(true)
    for (const r of ['viewer', 'shop_employee', 'mechanic', null]) expect(canWriteCsi(r)).toBe(false)
  })
  it('keeps delete to the office side', () => {
    expect(canDeleteCsi('office_staff')).toBe(true)
    expect(canDeleteCsi('owner')).toBe(true)
    expect(canDeleteCsi('construction_tech')).toBe(false)
    expect(canDeleteCsi('viewer')).toBe(false)
  })
  it('opens the page to the field roles and not the shop', () => {
    expect(roleMayVisit('construction_tech', '/inventory/customer-supplied')).toBe(true)
    expect(roleMayVisit('service_tech', '/inventory/customer-supplied/new')).toBe(true)
    expect(roleMayVisit('shop_employee', '/inventory/customer-supplied')).toBe(false)
  })
})
