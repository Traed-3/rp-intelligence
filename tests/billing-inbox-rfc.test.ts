import { afterEach, describe, expect, it, vi } from 'vitest'
import { rfcMessageId } from '@/lib/billing-inbox-sync'

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

// The mailbox list is fixed when the module loads, and the demo build runs these tests with NEXT_PUBLIC_DEMO_MODE=1
// (placeholder addresses). Load it with demo mode set the way each test needs, whatever the build says.
async function inboxes(demo: boolean) {
  vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', demo ? '1' : '')
  vi.stubEnv('GMAIL_TOKEN_RECEIPTS_RP', '')
  vi.resetModules()
  return import('@/lib/billing-gmail-client')
}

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

  it('reads receipts from receipts.rp through RPMail', async () => {
    const { BILLING_INBOXES, inboxStatus } = await inboxes(false)
    const r = BILLING_INBOXES.find(i => i.key === 'constructionreceipts')
    expect(r?.email).toBe('receipts.rp@gmail.com')
    expect(r?.rpmail).toBe(true)
    expect(inboxStatus().find(i => i.key === 'constructionreceipts')?.connected).toBe(true)
  })

  it('shows placeholder addresses in the public demo and reads no mail there', async () => {
    const { BILLING_INBOXES, inboxStatus } = await inboxes(true)
    expect(BILLING_INBOXES.find(i => i.key === 'constructionreceipts')?.email).toBe('constructionreceipts@demo.rpintelligence.app')
    expect(BILLING_INBOXES.every(i => i.email.endsWith('@demo.rpintelligence.app'))).toBe(true)
    expect(inboxStatus().find(i => i.key === 'constructionreceipts')?.connected).toBe(false)
  })
})
