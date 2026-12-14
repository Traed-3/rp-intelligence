import { describe, expect, it } from 'vitest'
import { classifyKind, EXPENSE_ONLY_INBOXES, isReceiptSubject } from '@/lib/billing-inbox-sync'
import { BILLING_INBOXES, inboxStatus } from '@/lib/billing-gmail-client'
import { RECEIPT_INBOXES } from '@/lib/receipt-expense-import'

// Shop and service receipts in receipts.rp go to Expenses & Receipts (Trae, 12/14/26: "Yes, pull them in").
describe('shop and service receipts', () => {
  it('knows a receipt by the amount at the front of the subject', () => {
    for (const s of ['182.49 TEC L12 front end alignment', '-109.54 ADV CREDIT', 'Fwd: 21.95 TEC Uber from BTD L12 drop off',
      '21.05-TEC-QQ17 DEF', '1046.88 TEC II9 Tires', '39.31TECFUEL', '$40.00 PER G7 FUEL', 'Re: 1,331.89 TEC SU-14765 concrete']) {
      expect(isReceiptSubject(s), s).toBe(true)
    }
    for (const s of ['Forgot wallet', 'Security alert', '✅ Rp, finish setting up your Mac OS with Google', '12/14 shop list', '']) {
      expect(isReceiptSubject(s), s).toBe(false)
    }
  })

  it('reads receipts.rp, files them as receipts, and keeps them out of the Receive queue', () => {
    const box = BILLING_INBOXES.find(i => i.key === 'rpreceipts')
    expect(box?.email).toBe('receipts.rp@gmail.com')
    expect(box?.rpmail).toBe(true)
    expect(inboxStatus().find(i => i.key === 'rpreceipts')?.connected).toBe(true)
    expect(EXPENSE_ONLY_INBOXES).toContain('rpreceipts')
    expect(EXPENSE_ONLY_INBOXES).not.toContain('constructionreceipts')
    expect(classifyKind('rpreceipts', '163.65 ADV TT20 Air and oil filters', 'ryatsko.rp@gmail.com', ['IMG_1.jpeg'], '')).toBe('receipt')
    expect(RECEIPT_INBOXES).toContain('rpreceipts')
  })
})
