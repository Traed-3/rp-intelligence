import { describe, expect, it } from 'vitest'
import { buildHints, clockSites, looksLikeFuel } from '@/lib/charge-suggest'

const P = 'p1'
describe('charge hints', () => {
  it('picks the site the tech spent the most time at that day', () => {
    expect(clockSites([{ profile_id: P, clock_in: '2026-12-10T12:00:00Z', store_number: null, job_site: null,
      site_log: [{ site: 'shop', minutes: 300 }, { site: '13400', minutes: 200 }, { site: 'SU-7100', minutes: 30 }] }])).toEqual(['13400', 'SU-7100'])
  })
  it('falls back to the job clocked into, then a dispatch', () => {
    const asks = [
      { id: 'a', date: '2026-12-10', profileId: P, email: null },
      { id: 'b', date: '2026-12-11', profileId: P, email: null },
      { id: 'c', date: '2026-12-12', profileId: null, email: 'Tech@x.com' },
    ]
    const hints = buildHints(asks,
      [{ profile_id: P, clock_in: '2026-12-10T13:00:00Z', site_log: null, store_number: null, job_site: 'SU-13400' }],
      [{ dispatch_date: '2026-12-11', site_number: '32311', people: [{ id: P, email: null }] },
       { dispatch_date: '2026-12-12', site_number: '41323', people: [{ id: null, email: 'tech@x.com' }] }])
    expect(hints.get('a')).toEqual({ site: 'SU-13400', also: [], source: 'clock' })
    expect(hints.get('b')).toEqual({ site: '32311', also: [], source: 'dispatch' })
    expect(hints.get('c')?.site).toBe('41323')
  })
  it('uses the Eastern day of the clock-in', () => {
    // 11:30 PM Eastern on the 10th is the 11th in UTC.
    const hints = buildHints([{ id: 'a', date: '2026-12-10', profileId: P, email: null }],
      [{ profile_id: P, clock_in: '2026-12-11T04:30:00Z', site_log: [{ site: '27004', minutes: 60 }], store_number: null, job_site: null }], [])
    expect(hints.get('a')?.site).toBe('27004')
  })
  it('leaves fuel on the truck', () => {
    expect(looksLikeFuel({ is_fuel: true })).toBe(true)
    expect(looksLikeFuel({ description: 'diesel' })).toBe(true)
    expect(looksLikeFuel({ description: 'gas cap and blades' })).toBe(false)
    expect(looksLikeFuel({ description: 'saw blades, pry bar' })).toBe(false)
  })
})
