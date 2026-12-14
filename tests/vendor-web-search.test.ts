import { describe, expect, it } from 'vitest'
import {
  WEB_SUBTYPES, cleanEmail, cleanPhone, cleanState, cleanWebVendors, cleanWebsite, findOnFile, normalizeName,
  recordVendorsTool, sortHits, vendorOf, webSearchPrompt, webVendorNote, type WebVendorHit,
} from '@/lib/vendor-web-search'
import { nothingNear } from '@/lib/vendor-area'
import { costOf } from '@/lib/ai-usage'
import { roleMayVisit } from '@/lib/role-access'
import { vendorAccessFor } from '@/lib/vendor-access'

const raw = (over: Record<string, unknown> = {}) => ({
  name: 'Chaney Enterprises', subtype: 'Ready mix', address: '1000 Tyler Ave', city: 'Radford', state: 'Virginia', zip: '24141-1234',
  phone: '1-540-639-1234', email: 'Sales@Chaney.com', website: 'chaneyenterprises.com/locations', services: 'Ready mix, 8 trucks',
  contacts: [{ name: 'Nick Thomas', title: 'Sales', phone: '540.555.0101 ext 12', email: 'not an email' }], source: 'chaneyenterprises.com', ...over,
})

describe('cleaning what the web search hands back', () => {
  it('formats phones, codes states, checks emails and websites', () => {
    const { vendors } = cleanWebVendors({ vendors: [raw()], note: ' Few plants out here. ' }, 'concrete')
    expect(vendors).toHaveLength(1)
    const v = vendors[0]
    expect(v.phone).toBe('(540) 639-1234')
    expect(v.state).toBe('VA')
    expect(v.zip).toBe('24141')
    expect(v.email).toBe('sales@chaney.com')
    expect(v.website).toBe('https://chaneyenterprises.com/locations')
    expect(v.contacts).toEqual([{ name: 'Nick Thomas', title: 'Sales', phone: '(540) 555-0101 x12', email: '' }])
  })
  it('drops nameless entries, unknown types, duplicates, and a contact that is just the company', () => {
    const { vendors, note } = cleanWebVendors({
      vendors: [raw(), raw({ name: 'Chaney Enterprises, Inc.' }), raw({ name: ' ' }), raw({ name: 'Rock Co', subtype: 'Asphalt', contacts: [{ name: 'Rock Co', title: '', phone: '', email: '' }] }), 'junk'],
      note: 'ok',
    }, 'concrete')
    expect(vendors.map(v => v.name)).toEqual(['Chaney Enterprises', 'Rock Co'])
    expect(vendors[1].subtype).toBe('')
    expect(vendors[1].contacts).toEqual([])
    expect(note).toBe('ok')
  })
  it('never throws on nonsense', () => {
    expect(cleanWebVendors(null, 'disposal')).toEqual({ vendors: [], note: '' })
    expect(cleanWebVendors({ vendors: 'x' }, 'vac-truck').vendors).toEqual([])
  })
  it('keeps at most 12', () => {
    const many = Array.from({ length: 20 }, (_, i) => raw({ name: `Plant ${i}` }))
    expect(cleanWebVendors({ vendors: many }, 'concrete').vendors).toHaveLength(12)
  })
  it('small cleaners', () => {
    expect(cleanPhone('555-1234')).toBe('')
    expect(cleanPhone('(800) 555 1234')).toBe('(800) 555-1234')
    expect(cleanState('w.v.')).toBe('')
    expect(cleanState('West Virginia')).toBe('WV')
    expect(cleanState('md')).toBe('MD')
    expect(cleanEmail('mailto:Bob@Plant.COM')).toBe('bob@plant.com')
    expect(cleanWebsite('javascript:alert(1)')).toBe('')
    expect(cleanWebsite('ftp://x.com')).toBe('')
  })
})

describe('spotting vendors already on file', () => {
  const onFile = [
    { id: 'a', name: 'Chaney Enterprises - Radford', city: 'Radford' },
    { id: 'b', name: 'Conrock, LLC', city: 'Christiansburg' },
  ]
  it('same name and town = on file; same name elsewhere = another location', () => {
    expect(findOnFile({ name: 'Conrock', city: 'Christiansburg' }, onFile)).toEqual({ id: 'b', name: 'Conrock, LLC', samePlace: true })
    expect(findOnFile({ name: 'Conrock', city: 'Pulaski' }, onFile)).toEqual({ id: 'b', name: 'Conrock, LLC', samePlace: false })
    expect(findOnFile({ name: 'Chaney Enterprises', city: 'Radford' }, onFile)?.id).toBe('a')
    expect(findOnFile({ name: 'Stuart Concrete', city: 'Radford' }, onFile)).toBeNull()
  })
  it('a short name does not swallow a longer different one', () => {
    expect(findOnFile({ name: 'Con', city: '' }, onFile)).toBeNull()
    expect(normalizeName('The Smith & Sons Co., Inc.')).toBe('smith and sons')
  })
})

describe('order and saving', () => {
  const hit = (name: string, miles: number | null): WebVendorHit => ({ ...cleanWebVendors({ vendors: [raw({ name })] }, 'concrete').vendors[0], miles, lat: null, lng: null, onFile: null })
  it('closest first, unknown miles last in the order given', () => {
    expect(sortHits([hit('Plant A', null), hit('Plant B', 12), hit('Plant C', 3), hit('Plant D', null)]).map(h => h.name)).toEqual(['Plant C', 'Plant B', 'Plant A', 'Plant D'])
  })
  it('Save sends only the vendor, not the page-only fields', () => {
    expect(Object.keys(vendorOf(hit('Plant A', 4))).sort()).toEqual(['address', 'city', 'contacts', 'email', 'name', 'phone', 'services', 'source', 'state', 'subtype', 'website', 'zip'])
  })
  it('the saved note says when and near what', () => {
    const v = cleanWebVendors({ vendors: [raw()] }, 'concrete').vendors[0]
    expect(webVendorNote(v, '45975 · 7455 Lee Hwy, Fairlawn, VA', new Date(2026, 11, 14)))
      .toBe('Found by web search 12/14/26 near 45975 · 7455 Lee Hwy, Fairlawn, VA.\nReady mix, 8 trucks\nWebsite: https://chaneyenterprises.com/locations')
  })
})

describe('the ask', () => {
  it('every field is required so strict tool use holds the shape, and the subtype list is the page\'s', () => {
    const tool = recordVendorsTool('disposal')
    expect(tool.strict).toBe(true)
    const item = tool.input_schema.properties.vendors.items
    expect([...item.required].sort()).toEqual(Object.keys(item.properties).sort())
    expect(item.properties.subtype.enum).toEqual([...WEB_SUBTYPES.disposal, ''])
  })
  it('names the place, the radius and what is already on file', () => {
    const p = webSearchPrompt('vac-truck', { lat: 37.1, lng: -80.6, label: '45975 · 7455 Lee Hwy, Fairlawn, VA', kind: 'site' }, ['Vac Pro (Salem)'])
    expect(p).toContain('45975 · 7455 Lee Hwy')
    expect(p).toContain('100 miles')
    expect(p).toContain('Vac Pro (Salem)')
  })
})

describe('when the page leads with the web search', () => {
  const row = (subtype: string, score: number) => ({ v: { subtype } as never, score })
  it('concrete: only a plant near counts, a sub does not', () => {
    expect(nothingNear('concrete', [row('Concrete sub (place & finish)', 5), row('Ready mix', 80)])).toBe(true)
    expect(nothingNear('concrete', [row('Ready mix', 12)])).toBe(false)
  })
  it('disposal: needs both a hauler and a yard near', () => {
    expect(nothingNear('disposal', [row('Roll-off dumpsters', 10)])).toBe(true)
    expect(nothingNear('disposal', [row('Roll-off dumpsters', 10), row('Landfill', 20)])).toBe(false)
  })
  it('vac truck: anyone inside 60 miles', () => {
    expect(nothingNear('vac-truck', [row('Vac truck', 61)])).toBe(true)
    expect(nothingNear('vac-truck', [row('Vac truck', 59)])).toBe(false)
  })
})

describe('cost and access', () => {
  it('web searches are $10 per 1,000 on top of the tokens', () => {
    expect(costOf('claude-opus-5-5', { input_tokens: 1_000_000, server_tool_use: { web_search_requests: 5 } })).toBe(4.05)
  })
  it('a construction tech may run the search; nobody locked out of Construction may', () => {
    expect(roleMayVisit('construction_tech', '/api/construction/vendors/web-search')).toBe(true)
    expect(roleMayVisit('service_tech', '/api/construction/vendors/web-search')).toBe(false)
    expect(roleMayVisit('construction_tech', '/api/construction/vendors/other')).toBe(false)
  })
})

describe('who may search and save (vendorAccessFor)', () => {
  // A stand-in for the admin client: profiles by id, and the Construction module blocks.
  const fakeAdmin = (role: string | null, blocked = false) => {
    const chain = (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        single: async () => ({ data: table === 'profiles' && role ? { id: 'u1', company_id: 'c1', role } : null }),
        maybeSingle: async () => ({ data: table === 'profile_module_blocks' && blocked ? { module: 'construction' } : null }),
      }
      return q
    }
    return { from: chain } as unknown as Parameters<typeof vendorAccessFor>[0]
  }

  it('lets the office save and the techs only search', async () => {
    expect(await vendorAccessFor(fakeAdmin('construction_manager'), 'u1')).toMatchObject({ fullAccess: true, canWrite: true })
    expect(await vendorAccessFor(fakeAdmin('viewer'), 'u1')).toMatchObject({ fullAccess: true, canWrite: false })
    expect(await vendorAccessFor(fakeAdmin('construction_tech'), 'u1')).toMatchObject({ fullAccess: false, canWrite: false })
  })
  it('refuses a person whose Construction module is blocked, even a write role', async () => {
    expect(await vendorAccessFor(fakeAdmin('construction_manager', true), 'u1')).toBeNull()
    expect(await vendorAccessFor(fakeAdmin('owner', true), 'u1')).toBeNull()
  })
  it('refuses other roles and a missing profile', async () => {
    expect(await vendorAccessFor(fakeAdmin('service_tech'), 'u1')).toBeNull()
    expect(await vendorAccessFor(fakeAdmin('mechanic'), 'u1')).toBeNull()
    expect(await vendorAccessFor(fakeAdmin(null), 'u1')).toBeNull()
  })
})
