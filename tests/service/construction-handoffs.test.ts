import { describe, expect, it } from 'vitest'
import { handoffsFrom, isCompanySender } from '../../lib/svc-construction-link'

const msg = (subject: string, from_addr: string, date: string, from_name: string | null = null) => ({ subject, from_addr, from_name, date })

describe('calls emailed to econstruction', () => {
  it('takes the first company email as the hand-off and counts the rest', () => {
    const m = handoffsFrom([
      msg('Re: 7-Eleven Priority P2 - Emergency Work Order WOT1863544 / INC28671044 has been dispatched. 40312', 'econstruction.rp@gmail.com', '2026-12-14T18:36:53Z'),
      msg('7-Eleven Priority P2 - Emergency Work Order WOT1863544 / INC28671044 has been dispatched. 40312', 'chullihen.rp@gmail.com', '2026-11-05T12:12:50Z', 'Chris Hullihen'),
    ])
    expect(m.get('WOT1863544')).toEqual({ firstAt: '2026-11-05T12:12:50Z', lastAt: '2026-12-14T18:36:53Z', sentBy: 'Chris Hullihen', emails: 2 })
  })
  it('ignores customers and vendors writing about a WO#', () => {
    const m = handoffsFrom([
      msg('WOT2161444 parts', 'mariah.hernandez@mid-valleysupply.com', '2026-12-01T10:00:00Z'),
      msg('RE: WOT2161444', 'david.arnette@7-11.com', '2026-12-02T10:00:00Z'),
    ])
    expect(m.size).toBe(0)
  })
  it('reads Wawa and lower-case numbers, and every WO# in one subject', () => {
    const m = handoffsFrom([msg('WAWA Work Order fwkd2408187 and WOT0112893 8617', 'dsmith.rp@gmail.com', '2026-11-02T14:45:56Z')])
    expect([...m.keys()].sort()).toEqual(['FWKD2408187', 'WOT0112893'])
    expect(m.get('FWKD2408187')?.sentBy).toBe('dsmith.rp@gmail.com')
  })
  it('knows the company addresses', () => {
    for (const a of ['econstruction.rp@gmail.com', 'rpdispatcher@gmail.com', 'rpinvoicing@gmail.com', 'chullihen.rp@gmail.com', 'TDodson.rp@proton.me'])
      expect(isCompanySender(a)).toBe(true)
    for (const a of ['david.arnette@7-11.com', 'orders@icontainment.com', 'rp@gmail.com', 'x.rp@gmail.com.evil.com', null])
      expect(isCompanySender(a)).toBe(false)
  })
})
