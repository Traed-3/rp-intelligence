import { describe, expect, it } from 'vitest'
import { canReviewTicketDocs, canWriteServiceTickets, siteKeyOf } from '@/lib/service-tickets'

describe('who may fix a ticket in the ticket log (Trae, 12/11/26: Kelly)', () => {
  it('office staff fix tickets but do not write or send field tickets', () => {
    expect(canReviewTicketDocs('office_staff')).toBe(true)
    expect(canWriteServiceTickets('office_staff')).toBe(false)
  })
  it('the field-ticket writers still fix them; shop and parts do not', () => {
    for (const r of ['owner', 'manager', 'service_tech']) expect(canReviewTicketDocs(r), r).toBe(true)
    for (const r of ['shop_employee', 'mechanic', 'parts_manager', 'viewer', null]) expect(canReviewTicketDocs(r), String(r)).toBe(false)
  })
  it('spells a site one way for matching a job', () => {
    expect(siteKeyOf('SU -8001')).toBe('SU8001')
    expect(siteKeyOf('su-8001')).toBe('SU8001')
    expect(siteKeyOf(' 33453 ')).toBe('33453')
  })
})
