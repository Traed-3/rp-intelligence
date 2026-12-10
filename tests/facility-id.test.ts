import { describe, it, expect, vi, afterEach } from 'vitest'
import { streetKey, pickFacility, lookupStateFacility, siteFacility, rememberSiteFacility, type Facility, contactFor } from '@/lib/facility-id'
import { FakeDb } from './rpmail/fakes'
import type { createAdminClient } from '@/lib/supabase/admin'

// The state UST facility ID on the hydro test form: matching a site's street address to the state's registry.

const fac = (over: Partial<Facility>): Facility => ({ id: '1', name: '', address: '', city: '', zip: null, county: null, open: 1, ...over })
const reply = (features: Record<string, unknown>[]) => new Response(JSON.stringify({ features: features.map(attributes => ({ attributes })) }), { headers: { 'content-type': 'application/json' } })
afterEach(() => vi.unstubAllGlobals())

describe('streetKey', () => {
  it('keeps the house number and street name, drops type, directions, suites and cross streets', () => {
    expect(streetKey('12080 Glade Drive')).toEqual({ num: '12080', words: ['glade'] })
    expect(streetKey('900 E. Parham Rd Suite 4')).toEqual({ num: '900', words: ['parham'] })
    expect(streetKey('10501 COURTHOUSE RD (RT 208 & RT 639)')).toEqual({ num: '10501', words: ['courthouse'] })
    expect(streetKey('700 E MAIN ST RT 7 & LINCOLN WAY')).toEqual({ num: '700', words: ['main'] })
    expect(streetKey('2237 Garrisonville Rd, Staﬀord')?.words).toEqual(['garrisonville'])   // the "ﬀ" ligature in imported addresses
    expect(streetKey('Stone Spring @ Stone Port')).toBeNull()
  })
  it('reads Saint as St at the start of a street name', () => {
    expect(streetKey('14010 Saint Germaine Dr')?.words).toEqual(['st', 'germaine'])
    expect(pickFacility([fac({ id: 'S', address: '14010 Saint Germaine Dr', city: 'Centreville' })], { address: '14010 St Germain Dr', city: 'Centreville', state: 'VA' })?.id).toBe('S')
  })
  it('reads Jefferson Davis Hwy as Richmond Hwy (US 1 was renamed)', () => {
    expect(streetKey('16806 Jeff Davis Hwy')).toEqual(streetKey('16806 Richmond Highway'))
  })
})

describe('pickFacility', () => {
  const site = { address: '8629 Richmond Hwy', city: 'Alexandria', zip: null, state: 'VA' }
  it('never takes the same house number and street in another town', () => {
    const other = fac({ id: '3003096', address: '8629 Jefferson Davis Hwy', city: 'Fredericksburg', open: 0 })
    expect(pickFacility([other], site)).toBeNull()
    expect(pickFacility([other, fac({ id: '3044366', address: '8629 Richmond Hwy', city: 'Alexandria' })], site)?.id).toBe('3044366')
  })
  it('forgives a typo in the street or city, and takes a ZIP match for a different town name', () => {
    expect(pickFacility([fac({ id: 'A', address: '4710 Williamsburg Rd', city: 'Richmond' })], { address: '4710 Williamsburd Road', city: 'Richmond', state: 'VA' })?.id).toBe('A')
    expect(pickFacility([fac({ id: 'B', address: '8498 Euclid Ave', city: 'Manassas Park' })], { address: '8498 Euclid Ave', city: 'Manasass Park', state: 'VA' })?.id).toBe('B')
    expect(pickFacility([fac({ id: 'C', address: '552 White Oak Rd', city: 'Falmouth', zip: '22405' })], { address: '552 White Oak Rd', city: 'Fredericksburg', zip: '22405', state: 'VA' })?.id).toBe('C')
  })
  it('prefers the facility with tanks in use when an old one shares the address, and gives up on two live ones', () => {
    const at = { address: '137 Main St', city: 'Kearneysville', state: 'WV' }
    expect(pickFacility([fac({ id: 'old', address: '137 Main St', city: 'Kearneysville', open: 0 }), fac({ id: 'new', address: '137 Main St', city: 'Kearneysville', open: 4 })], at)?.id).toBe('new')
    expect(pickFacility([fac({ id: 'x', address: '137 Main St', city: 'Kearneysville' }), fac({ id: 'y', address: '137 Main St', city: 'Kearneysville' })], at)).toBeNull()
  })
})

describe('lookupStateFacility', () => {
  it('asks VA DEQ for Virginia and EPA for Maryland, and strips the state prefix', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(new URL(String(u)).searchParams.get('where') ?? '')
      return String(u).includes('deq.virginia.gov')
        ? reply([{ TANK_FAC_ID: '3015686', TANK_FAC_NAME: 'Hunters Woods Exxon', REGISTERED_ADDRESS1: '12080 Glade Dr', REGISTERED_CITY: 'Reston', REGISTERED_ZIP_CODE: '20191', COUNTY: 'Fairfax', NUMBER_ACTIVE_UST: 3 }])
        : reply([{ Facility_ID: 'MD2709', Name: '27176 Al Noor, Inc.', Address: '8001 Crain Highway', City: 'Glen Burnie', County: 'Anne Arundel', Zip_Code: '21061', Open_USTs: 3 }])
    })
    expect(await lookupStateFacility({ address: '12080 Glade Dr', city: 'Reston', state: 'VA' })).toMatchObject({ id: '3015686', county: 'Fairfax' })
    expect(await lookupStateFacility({ address: '8001 Crain Hwy', city: 'Glen Burnie', state: 'md' })).toMatchObject({ id: '2709', county: 'Anne Arundel' })
    expect(urls[0]).toContain("REGISTERED_ADDRESS1 LIKE '12080 %'")
    expect(urls[1]).toContain("State='Maryland' AND Address LIKE '8001 %'")
  })
  it('asks nothing for another state or an address with no house number', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(await lookupStateFacility({ address: '1 Main St', city: 'Dover', state: 'DE' })).toBeNull()
    expect(await lookupStateFacility({ address: "Main St & 1st'; drop", city: 'Reston', state: 'VA' })).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
})

describe('siteFacility / rememberSiteFacility', () => {
  const setup = () => {
    const db = new FakeDb()
    db.tables.con_sites = [
      { id: 's1', company_id: 'c1', site_number: 'SU-12080', state_facility_id: null, county: null },
      { id: 's2', company_id: 'c1', site_number: '40055', state_facility_id: '3024153', county: 'Fairfax', phone: '(703) 435-9104', facility_contact: 'David Arnette', facility_contact_phone: '(757) 506-9329' },
      { id: 'x1', company_id: 'c2', site_number: 'SU-12080', state_facility_id: 'OTHER-CO', county: null },
    ]
    return { db, admin: db.client as unknown as ReturnType<typeof createAdminClient> }
  }
  it('uses the site\'s own ID without asking the registry', async () => {
    const { admin } = setup(); const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(await siteFacility(admin, 'c1', { id: 's2', address: '2990 Centreville Rd', city: 'Herndon', state: 'VA' })).toEqual({ facility_id: '3024153', county: 'Fairfax', contact: 'David Arnette', contact_phone: '(757) 506-9329' })   // the contact's phone, never the store's
    expect(f).not.toHaveBeenCalled()
  })
  it('looks it up and keeps it on the site only when asked to save', async () => {
    const { db, admin } = setup()
    vi.stubGlobal('fetch', async () => reply([{ TANK_FAC_ID: '3015686', TANK_FAC_NAME: 'x', REGISTERED_ADDRESS1: '12080 Glade Dr', REGISTERED_CITY: 'Reston', REGISTERED_ZIP_CODE: '20191', COUNTY: 'Fairfax', NUMBER_ACTIVE_UST: 3 }]))
    const site = { id: 's1', address: '12080 Glade Dr', city: 'Reston', state: 'VA' }
    expect(await siteFacility(admin, 'c1', site)).toEqual({ facility_id: '3015686', county: 'Fairfax', contact: null, contact_phone: null })
    expect(db.tables.con_sites[0].state_facility_id).toBeNull()
    await siteFacility(admin, 'c1', site, { save: true })
    expect(db.tables.con_sites[0]).toMatchObject({ state_facility_id: '3015686', county: 'Fairfax' })
    expect(db.tables.con_sites[2].state_facility_id).toBe('OTHER-CO')
  })
  it('a registry that does not answer leaves the box blank', async () => {
    const { admin } = setup()
    vi.stubGlobal('fetch', async () => { throw new Error('timeout') })
    expect(await siteFacility(admin, 'c1', { id: 's1', address: '12080 Glade Dr', city: 'Reston', state: 'VA' })).toEqual({ facility_id: null, county: null, contact: null, contact_phone: null })
  })
  it('a typed ID sticks to a site that has none, and never replaces one it has', async () => {
    const { db, admin } = setup()
    await rememberSiteFacility(admin, 'c1', 's1', '3015686')
    await rememberSiteFacility(admin, 'c1', 's2', 'TYPO')
    expect(db.tables.con_sites[0].state_facility_id).toBe('3015686')
    expect(db.tables.con_sites[1].state_facility_id).toBe('3024153')
  })
  it('a contact phone typed on a report sticks the same way, as the contact\'s phone (the store phone is left alone)', async () => {
    const { db, admin } = setup()
    await rememberSiteFacility(admin, 'c1', 's1', null, '(484) 576-9449')
    await rememberSiteFacility(admin, 'c1', 's2', null, '(555) 555-5555')
    expect(db.tables.con_sites[0]).toMatchObject({ facility_contact_phone: '(484) 576-9449', state_facility_id: null })
    expect(db.tables.con_sites[0].phone).toBeUndefined()
    expect(db.tables.con_sites[1]).toMatchObject({ facility_contact_phone: '(757) 506-9329', phone: '(703) 435-9104' })
  })
  it('the registry is not asked when the test already has an ID', async () => {
    const { admin } = setup(); const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(await siteFacility(admin, 'c1', { id: 's1', address: '12080 Glade Dr', city: 'Reston', state: 'VA' }, { lookup: false })).toEqual({ facility_id: null, county: null, contact: null, contact_phone: null })
    expect(f).not.toHaveBeenCalled()
  })
  it('contactFor: the site\'s contact and his phone win; no contact on the site keeps the earlier test\'s', () => {
    const site = { contact: 'John Muro', contact_phone: '(484) 576-9449' }
    expect(contactFor({ facility_contact: 'Store manager', contact_phone: '(703) 471-7022' }, site)).toEqual({ facility_contact: 'John Muro', contact_phone: '(484) 576-9449' })
    expect(contactFor({ facility_contact: 'John Muro', contact_phone: '(484) 000-0000' }, { contact: 'John Muro', contact_phone: null })).toEqual({ facility_contact: 'John Muro', contact_phone: '(484) 000-0000' })
    expect(contactFor({ facility_contact: 'Someone', contact_phone: '1' }, { contact: 'John Muro', contact_phone: null })).toEqual({ facility_contact: 'John Muro', contact_phone: null })
    expect(contactFor({ facility_contact: 'Bob', contact_phone: '2' }, { contact: null, contact_phone: null })).toEqual({ facility_contact: 'Bob', contact_phone: '2' })
    expect(contactFor({}, { contact: null, contact_phone: null })).toEqual({ facility_contact: null, contact_phone: null })
  })
  it('a facility contact typed on a report sticks the same way', async () => {
    const { db, admin } = setup()
    await rememberSiteFacility(admin, 'c1', 's1', null, null, 'John Muro')
    await rememberSiteFacility(admin, 'c1', 's2', null, null, 'Someone Else')
    expect(db.tables.con_sites[0].facility_contact).toBe('John Muro')
    expect(db.tables.con_sites[1].facility_contact).toBe('David Arnette')
  })
})
