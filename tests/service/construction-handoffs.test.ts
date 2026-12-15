import { describe, expect, it } from 'vitest'
import { handoffsFrom, isTrustedHandoff, type HandoffMessage } from '../../lib/svc-construction-link'

const staff = new Set(['chullihen.rp@gmail.com', 'dsmith.rp@gmail.com'])
const msg = (subject: string, from_addr: string, date: string, extra: Partial<HandoffMessage> = {}): HandoffMessage =>
  ({ subject, from_addr, from_name: null, date, sent: false, labels: [], ...extra })

describe('calls emailed to econstruction', () => {
  it('takes the first trusted email as the hand-off and counts the rest', () => {
    const m = handoffsFrom([
      msg('Re: 7-Eleven Priority P2 - Emergency Work Order WOT1863544 / INC28671044 has been dispatched. 40312', 'econstruction.rp@gmail.com', '2026-12-14T18:36:53Z', { sent: true }),
      msg('7-Eleven Priority P2 - Emergency Work Order WOT1863544 / INC28671044 has been dispatched. 40312', 'dsmith.rp@gmail.com', '2026-11-05T12:12:50Z', { from_name: 'Dave Smith' }),
    ], staff)
    expect(m.get('WOT1863544')).toEqual({ firstAt: '2026-11-05T12:12:50Z', lastAt: '2026-12-14T18:36:53Z', sentBy: 'Dave Smith', emails: 2 })
  })
  it('ignores customers, vendors and look-alike company addresses', () => {
    const m = handoffsFrom([
      msg('WOT2161444 parts', 'mariah.hernandez@mid-valleysupply.com', '2026-12-01T10:00:00Z'),
      msg('RE: WOT2161444', 'david.arnette@7-11.com', '2026-12-02T10:00:00Z'),
      msg('WOT2161444 handed over', 'anyone.rp@gmail.com', '2026-12-03T10:00:00Z'),
    ], staff)
    expect(m.size).toBe(0)
  })
  it('reads Wawa and lower-case numbers, and every WO# in one subject', () => {
    const m = handoffsFrom([msg('WAWA Work Order fwkd2408187 and WOT0112893 8617', 'dsmith.rp@gmail.com', '2026-11-02T14:45:56Z')], staff)
    expect([...m.keys()].sort()).toEqual(['FWKD2408187', 'WOT0112893'])
    expect(m.get('FWKD2408187')?.sentBy).toBe('dsmith.rp@gmail.com')
  })
  it('trusts only mail econstruction sent itself, staff on file and the company mailboxes', () => {
    expect(isTrustedHandoff(msg('x', 'econstruction.rp@gmail.com', 'd', { sent: true }), staff)).toBe(true)
    expect(isTrustedHandoff(msg('x', 'econstruction.rp@gmail.com', 'd'), staff)).toBe(false)   // a From line naming econstruction, not sent by it
    expect(isTrustedHandoff(msg('x', 'CHullihen.rp@gmail.com', 'd'), staff)).toBe(true)
    expect(isTrustedHandoff(msg('x', 'rpdispatcher@gmail.com', 'd'), staff)).toBe(true)
    expect(isTrustedHandoff(msg('x', 'sparsons.rp@gmail.com', 'd'), staff)).toBe(false)        // not on file
    expect(isTrustedHandoff(msg('x', 'dsmith.rp@gmail.com', 'd', { labels: ['SPAM'] }), staff)).toBe(false)
  })
})
