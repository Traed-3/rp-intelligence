import { describe, expect, it } from 'vitest'
import {
  batchRows, canDeleteCsi, canWriteCsi, cleanSiteNumber, itemTitle, matchesSearch, parseSerialLines, parseSerials, rowKey, rowSites, statusDate, type CsiItem,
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

describe('parseSerialLines (serial + its store)', () => {
  it('takes the store pasted beside a serial from a spreadsheet (tab between them)', () => {
    expect(parseSerialLines('EN00369724\tSU-700\nEN00369725\tsu-700 \nEN00369726')).toEqual([
      { serial: 'EN00369724', site: 'SU-700' }, { serial: 'EN00369725', site: 'SU-700' }, { serial: 'EN00369726', site: null },
    ])
  })
  it('skips empty cells and keeps the first copy of a serial', () => {
    expect(parseSerialLines('\tEN1\t\t45966\nEN1\t32311\r\nEN2')).toEqual([{ serial: 'EN1', site: '45966' }, { serial: 'EN2', site: null }])
  })
  it('a line with no tab still splits on commas, with no store', () => {
    expect(parseSerialLines('A, B; C')).toEqual([{ serial: 'A', site: null }, { serial: 'B', site: null }, { serial: 'C', site: null }])
  })
})

describe('rowSites', () => {
  const lines = parseSerialLines('EN1\tSU-700\nEN2\nEN3')
  it('box first, then the pasted store, then the delivery Site #', () => {
    expect(rowSites(4, lines, ['45966', '', null], 'su-8001')).toEqual(['45966', 'SU-8001', 'SU-8001', 'SU-8001'])
    expect(rowSites(3, lines, [], null)).toEqual(['SU-700', null, null])
  })
  it('a line with no serial yet only has its box and the delivery', () => {
    expect(rowSites(2, [], ['', ' 32311 '], 'SU-700')).toEqual(['SU-700', '32311'])
  })
  it('cleans site numbers the same way the forms keep them', () => {
    expect(cleanSiteNumber('  su  700 ')).toBe('SU 700')
    expect(cleanSiteNumber('   ')).toBeNull()
  })
  it('row keys follow the serial, not the position', () => {
    expect(rowKey('en1', 0)).toBe(rowKey('EN1', 5))
    expect(rowKey(null, 2)).not.toBe(rowKey(null, 3))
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
