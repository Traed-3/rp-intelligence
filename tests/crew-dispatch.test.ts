import { describe, expect, it } from 'vitest'
import { addressLine, dispatchSummary, dispatchTitle, everyone, isCurrent, isOn, siteKey, type Dispatch } from '@/lib/crew-dispatch'

const base: Dispatch = {
  id: 'd1', company_id: 'c1', dispatch_date: '2026-12-07', site_number: 'SU-8001', job_id: null, report_time: '7:00',
  lead: { name: 'Lead Person', email: 'lead@example.com', profile_id: 'p1' },
  crew: [{ name: 'Lead Person', email: 'lead@example.com', profile_id: 'p1' }, { name: 'Tech One', email: 'one@example.com', profile_id: 'p2' }, { name: 'New Hire', email: 'New@Example.com', profile_id: null }],
  equipment: [], tools: [], instructions: 'Details in the morning', goals: null, foreman_reminder: false, sort_order: 0,
  dispatched_at: null, dispatched_by: null, created_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-04T15:00:00Z',
}

describe('crew dispatch rules', () => {
  it('spells a site one way', () => {
    expect(siteKey('SU-8001')).toBe(siteKey('su 8001'))
    expect(siteKey('SU8001')).toBe('su8001')
  })
  it('counts the lead once when he is also on the team', () => {
    expect(everyone(base).map(p => p.name)).toEqual(['Lead Person', 'Tech One', 'New Hire'])
  })
  it('finds a person by login or by email', () => {
    expect(isOn(base, 'p2')).toBe(true)
    expect(isOn(base, 'nobody', 'new@example.com')).toBe(true)
    expect(isOn(base, 'nobody', 'other@example.com')).toBe(false)
  })
  it('knows when a card changed after it was sent', () => {
    expect(isCurrent(base)).toBe(false)
    expect(isCurrent({ dispatched_at: '2026-12-04T16:00:00Z', updated_at: '2026-12-04T16:00:00Z' })).toBe(true)
    expect(isCurrent({ dispatched_at: '2026-12-04T16:00:00Z', updated_at: '2026-12-04T16:05:00Z' })).toBe(false)
  })
  it('writes the alert line', () => {
    expect(dispatchTitle(base)).toBe('Dispatch Monday, 12/7/26: SU-8001 at 7:00')
    expect(dispatchSummary(base)).toBe('Be at the shop at 7:00. Lead: Lead Person. Details in the morning')
    expect(addressLine({ address: '8001 Crain Hwy', city: 'Glen Burnie', state: 'MD' })).toBe('8001 Crain Hwy, Glen Burnie, MD')
  })
})
