import { describe, expect, it } from 'vitest'
import { rfcMessageId } from '@/lib/billing-inbox-sync'
import { BILLING_INBOXES, inboxStatus } from '@/lib/billing-gmail-client'

// Receipts moved from const.receipt.rp to receipts.rp (12/14/26). The forwarded copy has a new Gmail id but the same
// Message-ID, so the sync matches on the Message-ID as RPMail stores it (with angle brackets) and as Gmail returns it.
describe('receipts mailbox', () => {
  it('reads the Message-ID the same way from a header and from RPMail', () => {
    expect(rfcMessageId('<DB34A10D-A8ED-4A7B@gmail.com>')).toBe('DB34A10D-A8ED-4A7B@gmail.com')
    expect(rfcMessageId('  <a.b@proton.me> ')).toBe('a.b@proton.me')
    expect(rfcMessageId('plain@id')).toBe('plain@id')
    expect(rfcMessageId('')).toBeNull()
    expect(rfcMessageId('<>')).toBeNull()
  })

  it('reads receipts from receipts.rp through RPMail', () => {
    const r = BILLING_INBOXES.find(i => i.key === 'constructionreceipts')
    expect(r?.email).toBe('receipts.rp@gmail.com')
    expect(r?.rpmail).toBe(true)
    expect(inboxStatus().find(i => i.key === 'constructionreceipts')?.connected).toBe(true)
  })
})
