import { describe, expect, it } from 'vitest'
import { addressLine, dispatchSummary, dispatchTitle, everyone, isCurrent, isOn, siteKey, truckLogVisits, visitText, type Dispatch } from '@/lib/crew-dispatch'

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

  it('reads who the truck log puts at a site that day', () => {
    const crew = new Map([['drewlewis.rp@gmail.com', 'Andrew Lewis']])
    const lines = [
      // 12/11/26: left the shop 9:45, at 28960 11:23 (EST = UTC-5)
      { date: '2026-12-11T14:45:07Z', from_addr: 'drewlewis.rp@gmail.com', site: '28960', subject: 'Re: 12/11/26 DML', snippet: 'L SHOP to 28960 Sent from my iPhone' },
      { date: '2026-12-11T16:23:25Z', from_addr: 'DrewLewis.rp@gmail.com', site: '28960', subject: 'Re: 12/11/26 DML', snippet: '@ 28960 Sent from my iPhone' },
      // a service tech at the same store does not count
      { date: '2026-12-11T15:30:00Z', from_addr: 'dsutphin.rp@gmail.com', site: '28960', subject: 'Re: 12/11/26-DOS', snippet: '@ 28960' },
      // yesterday's thread answered this morning belongs to yesterday
      { date: '2026-12-11T11:57:55Z', from_addr: 'drewlewis.rp@gmail.com', site: 'SU-14709', subject: 'Re: 12/10/26 DML', snippet: '@ SU 14709 18:00' },
    ]
    const v = truckLogVisits(lines, '2026-12-11', crew)
    expect([...v.keys()]).toEqual(['28960'])
    expect(v.get('28960')).toEqual([{ name: 'Andrew Lewis', time: '11:23', arrived: true }])
    expect(visitText(v.get('28960')![0])).toBe('Andrew Lewis there 11:23')
    expect(truckLogVisits(lines.slice(0, 1), '2026-12-11', crew).get('28960')?.[0].arrived).toBe(false)
    expect(truckLogVisits(lines, '2026-12-10', crew).get(siteKey('SU-14709'))?.[0].time).toBe('06:57')
  })
})
