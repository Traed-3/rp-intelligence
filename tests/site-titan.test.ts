import { describe, it, expect } from 'vitest'
import { cleanTitanRecord, stateFacilityId, sameFacilityId, gradeShort, titanFields, fileKindForFolder, isoDate, phone, fieldLabel } from '@/lib/site-titan'

// Trimmed from Titan's answer for store 41812 (12/17/26).
const raw = {
  store: '41812', fac: 80892,
  facilityinfo: {
    GeneralInformation: { FacilityName: '41812', FacilNbr: '3-044350', FacilityStatus: 'Managed (by Company)', fAddress1: '5900 Harrison Road', fCity: 'Fredericksburg', fState: 'Virginia', fZip: '22407', CountyName: 'Spotsylvania County', fPhone: '(826)200-0699', fEmail: 'storemanager41812@7-11.com' },
    OperationalInformation: { NumOfUST: 2, NumberOfDispensers: 8, GasBrand: '7-Eleven', Insured: true },
    OtherInformation: { Longitude: '-77.53911', Latitude: '38.26946', fContName: 'Patel Ketan N' },
    OperatingHours: { UseCustomOperatingDays: false, StartTime: '00:00:00', EndTime: '00:00:00' },
    Contacts: [
      { ContactType: 'Area Facility Manager', DisplayName: 'Ian Tyra', PrimaryEmailAddress: 'Ian.Tyra@7-11.com', PrimaryPhoneNumber: null, DisplayOnFacilityProfile: true },
      { ContactType: 'Hidden', DisplayName: 'Not shown', DisplayOnFacilityProfile: false },
    ],
  },
  tankInfo: {
    UST: [
      { TankNbr: '2', TankContentsDescription: 'Premium (Ethanol)', TankStatusDescription: 'Currently In Use', Tanksize: '8000', AtgCapacity: 7901, AtgDiameter: 118.37999725341797, CompTank: true, InstDate: '9/15/2022', PipingInstDate: '2022-09-15', refSubstanceProductId: 4 },
      { TankNbr: '1', TankContentsDescription: 'Regular (Ethanol)', PollingTankLabel: 'RUL   ', TankStatusDescription: 'Currently In Use', Tanksize: '20000', TotalCapacity: 19782, AtgDiameter: 118.38, NumberOfSTPs: 1 },
      { TankNbr: '1', TankContentsDescription: 'Regular', TankStatusDescription: 'Permanently Removed from Ground', TankRemovalDate: '2022-06-01T00:00:00' },
    ],
    AST: [],
  },
  atg: {
    ATGInstallation: { ATGOnSite: true, ATGModel: 'TLS-350', ATGManufacturer: 'Gilbarco/Veeder-root', ATGSerial: 'X0428', ATGLocation: 'Back Storage Room', ATGInstallDate: '2023-05-18T00:00:00', ATGInstallContractor: 'Rappahannock' },
    ATGConnection: { ATGConnectivityDescription: 'Network', ATGIPadd: '10.178.4.07', TcpPort: 10001, ATGSoftVer: '346336-100-C  ' },
    ATGStatus: { ATGNotes: 'PERIODIC IN-TANK TESTS\n  ANNUAL IN-TANK TESTS' },
  },
  rd: { RdMethod: { TankReleaseDetectionMethodPrimary: 'Interstitial Monitoring - Tank (Dry)', PipingReleaseDetectionMethodSecondary: 'Mechanical-LLD (MLLD)' }, RdSpillandOverfillProtection: { SProtection: false } },
}

describe('cleanTitanRecord', () => {
  const r = cleanTitanRecord(raw)
  it('reads the facility', () => {
    expect(r.state_facility_id).toBe('3-044350')
    expect(r.facility.state).toBe('VA')
    expect(r.facility.county).toBe('Spotsylvania')
    expect(r.facility.phone).toBe('(826) 200-0699')
    expect(r.facility.dispensers).toBe(8)
    expect(r.facility.open_24h).toBe(true)
    expect(r.facility.lat).toBeCloseTo(38.26946)
  })
  it('lists tanks in use first, by number, removed last', () => {
    expect(r.tanks.map(t => [t.tank, t.in_use])).toEqual([['1', true], ['2', true], ['1', false]])
    expect(r.tanks[0].gallons).toBe(19782)
    expect(r.tanks[0].label).toBe('RUL')
    expect(r.tanks[1].gallons).toBe(7901)
    expect(r.tanks[1].diameter).toBe(118.38)
    expect(r.tanks[1].compartment).toBe(true)
    expect(r.tanks[1].installed).toBe('2022-09-15')
    expect(r.tanks[2].removed).toBe('2022-06-01')
  })
  it('reads the ATG and release detection', () => {
    expect(r.atg).toMatchObject({ model: 'TLS-350', serial: 'X0428', installed: '2023-05-18', installed_by: 'Rappahannock', ip: '10.178.4.07', port: 10001, software: '346336-100-C' })
    expect(r.atg?.notes).toBe('PERIODIC IN-TANK TESTS\nANNUAL IN-TANK TESTS')
    expect(r.release_detection?.tank_primary).toBe('Interstitial Monitoring - Tank (Dry)')
    expect(r.release_detection?.spill_protection).toBe(false)
  })
  it('keeps only the contacts Titan shows on the profile', () => {
    expect(r.contacts).toEqual([{ role: 'Area Facility Manager', name: 'Ian Tyra', email: 'Ian.Tyra@7-11.com', phone: null, phone2: null }])
  })
  it('copes with an empty answer', () => {
    const e = cleanTitanRecord({ store: '1', fac: 1 })
    expect(e.tanks).toEqual([])
    expect(e.atg).toBeNull()
    expect(e.contacts).toEqual([])
  })
})

describe('facility IDs', () => {
  it('spells them the way con_sites does', () => {
    expect(stateFacilityId('3-044350', 'VA')).toBe('3044350')
    expect(stateFacilityId('0-202012', 'WV')).toBe('0202012')
    expect(stateFacilityId('0010476', 'MD')).toBe('10476')
    expect(stateFacilityId('', 'VA')).toBeNull()
  })
  it('treats dashes and leading zeros as the same ID', () => {
    expect(sameFacilityId('3044350', '3-044350')).toBe(true)
    expect(sameFacilityId('10476', '0010476')).toBe(true)
    expect(sameFacilityId('6038078', '6-038076')).toBe(false)
    expect(sameFacilityId(null, '1')).toBe(false)
  })
})

describe('small rules', () => {
  it('grades', () => {
    expect(gradeShort('Regular (Ethanol)')).toBe('RUL')
    expect(gradeShort('Premium (Ethanol)')).toBe('PUL')
    expect(gradeShort('Mid-Grade')).toBe('MUL')
    expect(gradeShort('Diesel')).toBe('DSL')
    expect(gradeShort('Whatever', 'PUL')).toBe('PUL')
    expect(gradeShort('Odd product')).toBe('Odd product')
  })
  it('dates and phones', () => {
    expect(isoDate('9/15/2022')).toBe('2022-09-15')
    expect(isoDate('0001-01-01T00:00:00')).toBeNull()
    expect(phone('5408695033')).toBe('(540) 869-5033')
    expect(phone('ext 12')).toBe('ext 12')
  })
  it('folders', () => {
    expect(fileKindForFolder('As Built Drawings')).toBe('as_built')
    expect(fileKindForFolder('Close-out package')).toBe('closeout')
    expect(fileKindForFolder('Facility Photos')).toBe('photo')
    expect(fileKindForFolder('Tank Charts')).toBeNull()
  })
  it('lists everything Titan has, without its internal ids or empty values', () => {
    const rows = titanFields(raw.tankInfo)
    expect(rows).toContainEqual(['UST · Tank 2 · Atg capacity'.replace('Atg', 'ATG'), '7901'])
    expect(rows.some(([k]) => /ref|Substance product id/i.test(k))).toBe(false)
    expect(titanFields({ a: null, b: false, c: 0, d: '' })).toEqual([])
    expect(fieldLabel('fPhone')).toBe('Phone')
    expect(fieldLabel('ATGSerial')).toBe('ATG serial')
  })
})
