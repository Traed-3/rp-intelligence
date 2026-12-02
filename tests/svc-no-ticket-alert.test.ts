import { describe, expect, it } from 'vitest'
import { isTicketlessCandidate, mayReceiveNoTicketAlert } from '@/lib/svc-no-ticket-alert'

describe('ticket email with no attachment: which emails alert', () => {
  it('alerts on a tech ticket email', () => {
    expect(isTicketlessCandidate('tristindondero.rp@gmail.com', 'WOT1920638- 41323 -2.5(x2)')).toBe(true)
    expect(isTicketlessCandidate('cswartz.rp@gmail.com', '38446 7.25 (X5)')).toBe(true)
    expect(isTicketlessCandidate('ktaylor.rp@gmail.com', 'Fwd: WAWA Work Order FWKD2416108 is Dispatched. 8695')).toBe(true)
  })
  it('skips replies, the office itself, automated senders and truck-log style notes', () => {
    expect(isTicketlessCandidate('tristindondero.rp@gmail.com', 'Re: WOT1920638- 41323 -2.5(x2)')).toBe(false)
    expect(isTicketlessCandidate('rpinvoicing@gmail.com', 'Fwd: 38446 2.25(X2)')).toBe(false)
    expect(isTicketlessCandidate('no-reply@accounts.google.com', 'Security alert')).toBe(false)
    expect(isTicketlessCandidate('googleplay-noreply@google.com', 'Receipt')).toBe(false)
    expect(isTicketlessCandidate('joshchristesen.rp@gmail.com', '11/9/2026 JCC')).toBe(false)
    expect(isTicketlessCandidate(null, 'anything')).toBe(false)
  })
  it('does not slow down on a long subject', () => {
    const t = Date.now()
    isTicketlessCandidate('a.rp@gmail.com', 'fwd: '.repeat(20000) + 'x')
    expect(Date.now() - t).toBeLessThan(500)
  })
  it('is only delivered to roles that can open Settings', () => {
    for (const r of ['owner', 'manager', 'construction_manager', 'construction_admin']) expect(mayReceiveNoTicketAlert(r)).toBe(true)
    for (const r of ['service_tech', 'construction_tech', 'mechanic', 'shop_employee', 'viewer', null, undefined]) expect(mayReceiveNoTicketAlert(r)).toBe(false)
  })
})
