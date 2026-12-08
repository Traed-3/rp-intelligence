import { describe, expect, it } from 'vitest'
import { alertDue, cleanOutage, isOutOfCredit, outageWhen, wantsCreditAlert } from '@/lib/anthropic-credit'

describe('Claude credit outage: spotting the refusal', () => {
  it('knows the empty-balance message, as an error or as text', () => {
    const msg = '400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}}'
    expect(isOutOfCredit(new Error(msg))).toBe(true)
    expect(isOutOfCredit(msg)).toBe(true)
  })
  it('leaves every other error alone', () => {
    expect(isOutOfCredit(new Error('529 overloaded_error'))).toBe(false)
    expect(isOutOfCredit(new Error('model not_found'))).toBe(false)
    expect(isOutOfCredit({ message: 'credit balance is too low' })).toBe(false)   // not an Error: not trusted
    expect(isOutOfCredit(null)).toBe(false)
  })
})

describe('Claude credit outage: what is stored', () => {
  it('reads a good row and drops a broken one', () => {
    const o = cleanOutage({ out_since: '2026-12-03T18:02:00Z', last_seen: '2026-12-04T10:00:00Z', sources: ['ticket reader', 7], alerted_at: '2026-12-03T18:02:00Z' })
    expect(o).toEqual({ out_since: '2026-12-03T18:02:00Z', last_seen: '2026-12-04T10:00:00Z', sources: ['ticket reader'], alerted_at: '2026-12-03T18:02:00Z' })
    expect(cleanOutage(null)).toBeNull()
    expect(cleanOutage('out')).toBeNull()
    expect(cleanOutage({ out_since: 'yesterday' })).toBeNull()
    expect(cleanOutage({ out_since: '2026-12-03T18:02:00Z' })?.last_seen).toBe('2026-12-03T18:02:00Z')
  })
  it('prints the time in Eastern', () => {
    expect(outageWhen('2026-12-03T18:02:00Z')).toBe('Thu, 12/3, 1:02 PM')
  })
})

describe('Claude credit outage: when owners are told', () => {
  const since = '2026-12-03T18:00:00Z'
  it('tells them at once, then once a day', () => {
    expect(alertDue({ out_since: since, last_seen: since, sources: [] })).toBe(true)
    const told = { out_since: since, last_seen: since, sources: [], alerted_at: since }
    expect(alertDue(told, Date.parse('2026-12-04T17:59:00Z'))).toBe(false)
    expect(alertDue(told, Date.parse('2026-12-04T18:00:00Z'))).toBe(true)
  })
  it('owners get push and email unless they untick both; other office roles only when they tick it', () => {
    expect(wantsCreditAlert('owner', undefined)).toEqual({ push: true, email: true })
    expect(wantsCreditAlert('owner', { push_enabled: false, email_enabled: false })).toEqual({ push: false, email: false })   // still the bell
    expect(wantsCreditAlert('owner', { push_enabled: false, email_enabled: true })).toEqual({ push: false, email: true })
    expect(wantsCreditAlert('manager', undefined)).toBeNull()
    expect(wantsCreditAlert('manager', { push_enabled: true, email_enabled: false })).toEqual({ push: true, email: false })
    expect(wantsCreditAlert('manager', { push_enabled: false, email_enabled: false })).toBeNull()
  })
  it('never reaches a role that cannot open Settings, whatever its preference row says', () => {
    for (const r of ['service_tech', 'construction_tech', 'mechanic', 'shop_employee', 'viewer', null])
      expect(wantsCreditAlert(r, { push_enabled: true, email_enabled: true })).toBeNull()
  })
})
