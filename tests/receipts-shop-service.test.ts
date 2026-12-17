import { afterEach, describe, expect, it, vi } from 'vitest'
import { classifyKind, EXPENSE_ONLY_INBOXES, isReceiptSubject } from '@/lib/billing-inbox-sync'

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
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

  it('reads receipts.rp, files them as receipts, and keeps them out of the Receive queue', async () => {
    // The demo build runs the tests with NEXT_PUBLIC_DEMO_MODE=1 (placeholder addresses): check the real list.
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', '')
    vi.stubEnv('GMAIL_TOKEN_RECEIPTS_RP', '')
    vi.resetModules()
    const { BILLING_INBOXES, inboxStatus } = await import('@/lib/billing-gmail-client')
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

describe('who may file a shop or service receipt', () => {
  // Gmail's own verdict, as mx.google.com writes it at the top of a gmail-to-gmail message.
  const gmailPass = (from: string) => `mx.google.com; dkim=pass header.i=@gmail.com header.s=20230601 header.b=abc123; spf=pass (google.com: domain of ${from} designates 209.85.220.41 as permitted sender) smtp.mailfrom=${from}; dmarc=pass (p=NONE sp=QUARANTINE dis=NONE) header.from=gmail.com`

  it('takes a company address Gmail vouched for', async () => {
    const { expenseSenderOk } = await import('@/lib/billing-inbox-sync')
    expect(expenseSenderOk(gmailPass('ryatsko.rp@gmail.com'), 'ryatsko.rp@gmail.com')).toBe(true)
    expect(expenseSenderOk(gmailPass('onlineorders.rp@gmail.com'), 'onlineorders.rp@gmail.com')).toBe(true)
    expect(expenseSenderOk('mx.google.com; dkim=pass header.i=@icloud.com header.s=1a1hai header.b=x; dmarc=pass (p=QUARANTINE) header.from=icloud.com', 'jcook.rp@icloud.com')).toBe(true)
  })

  it('skips a forged From line, a missing verdict, and outsiders', async () => {
    const { expenseSenderOk } = await import('@/lib/billing-inbox-sync')
    // From says ryatsko but Gmail only vouched for the sender's own domain
    expect(expenseSenderOk('mx.google.com; dkim=pass header.i=@evil.example header.s=s header.b=x; spf=pass smtp.mailfrom=evil.example; dmarc=fail header.from=gmail.com', 'ryatsko.rp@gmail.com')).toBe(false)
    expect(expenseSenderOk('mx.google.com; spf=softfail smtp.mailfrom=gmail.com; dmarc=fail header.from=gmail.com', 'ryatsko.rp@gmail.com')).toBe(false)
    expect(expenseSenderOk('', 'ryatsko.rp@gmail.com')).toBe(false)
    expect(expenseSenderOk('evil.example; dkim=pass header.i=@gmail.com; dmarc=pass header.from=gmail.com', 'ryatsko.rp@gmail.com')).toBe(false)
    expect(expenseSenderOk(gmailPass('someone@gmail.com'), 'someone@gmail.com')).toBe(false)
    expect(expenseSenderOk(gmailPass('someone@gmail.com'), 'someone@gmail.com', true)).toBe(true)
  })

  it('reads the original sender out of a forwarded message', async () => {
    const { forwardedSender } = await import('@/lib/receipt-expense-import')
    expect(forwardedSender('---------- Forwarded message --------- From: Austin Renner < arenner.rp@gmail.com > Date: Fri, Feb 20, 2026')).toEqual({ name: 'Austin Renner', email: 'arenner.rp@gmail.com' })
    expect(forwardedSender('---------- Forwarded message ---------\nFrom: Online Orders <onlineorders.rp@gmail.com>\nDate: Thu')).toEqual({ name: 'Online Orders', email: 'onlineorders.rp@gmail.com' })
    expect(forwardedSender('From: Austin Renner <arenner.rp@gmail.com>')).toBeNull()
    expect(forwardedSender(null)).toBeNull()
  })
})

describe('shop truck names in a receipt subject', () => {
  const units = ['DS', 'SAD', 'FWD', 'Denali', 'INTERCEPTOR', 'FORKLIFT', 'NN14', 'L12', 'TT20', 'T20', '211', 'Shop Work']
  it('links named units spelled as stored or in capitals', async () => {
    const { parseReceiptSubject } = await import('@/lib/receipt-expense-import')
    expect(parseReceiptSubject('167.11 MLF DS F150 hose and connectors', units).unit).toBe('DS')
    expect(parseReceiptSubject('45.00 ADV Denali wiper blades', units).unit).toBe('Denali')
    expect(parseReceiptSubject('45.00 ADV DENALI wiper blades', units).unit).toBe('Denali')
    expect(parseReceiptSubject('88.10 ADV FORKLIFT battery', units).unit).toBe('FORKLIFT')
    expect(parseReceiptSubject('95.57 ADV TT20 fuel filter', units).unit).toBe('TT20')
    expect(parseReceiptSubject('12.00 TEC nn14 bulbs', units).unit).toBe('NN14')
  })
  it('ignores the same letters in plain words', async () => {
    const { parseReceiptSubject } = await import('@/lib/receipt-expense-import')
    expect(parseReceiptSubject('Fwd: 21.95 TEC Uber from BTD L12 drop off', units).unit).toBe('L12')
    expect(parseReceiptSubject('30.00 TEC grease interceptor cover 34006', units).unit).toBeNull()
    expect(parseReceiptSubject('12.00 TEC ds cable ties', units).unit).toBeNull()
    expect(parseReceiptSubject('211.00 TEC fittings', units).unit).toBeNull()
    expect(parseReceiptSubject('12.00 TEC FWD: see below', units).unit).toBeNull()
  })
})

describe('receipt subjects typed with no spaces', () => {
  const units = ['PP16', 'JJ10', 'NN14', 'DS']
  it('reads the amount and the code stuck together', async () => {
    const { parseReceiptSubject } = await import('@/lib/receipt-expense-import')
    const a = parseReceiptSubject('89.47TECPP16', units)
    expect([a.amount, a.code, a.unit]).toEqual([89.47, 'TEC', 'PP16'])
    const b = parseReceiptSubject('160TECRecert', units)
    expect([b.amount, b.code, b.description]).toEqual([160, 'TEC', 'Recert'])
    const c = parseReceiptSubject('10.70TEC59451', units)
    expect([c.amount, c.code, c.store]).toEqual([10.7, 'TEC', '59451'])
    const d = parseReceiptSubject('26.49TEC def', units)
    expect([d.amount, d.code, d.description]).toEqual([26.49, 'TEC', 'def'])
  })
  it('leaves spaced subjects and junk as they were', async () => {
    const { parseReceiptSubject } = await import('@/lib/receipt-expense-import')
    const a = parseReceiptSubject('182.49 TEC L12 front end alignment', units)
    expect([a.amount, a.code]).toEqual([182.49, 'TEC'])
    expect(parseReceiptSubject('3.44.43-TEC-J10', units).amount).toBeNull()
    expect(parseReceiptSubject('12/14 shop list', units).amount).toBeNull()
  })
})
