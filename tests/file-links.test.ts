import { describe, expect, it } from 'vitest'
import { fileLinkKind, fileTitle, safeBackPath } from '@/lib/file-links'

const O = 'https://rpintelligence.app'
const S = 'https://zktmhxheouwbyupeizjq.supabase.co'

describe('fileLinkKind', () => {
  it('opens receipts and scans kept in storage', () => {
    expect(fileLinkKind(`${S}/storage/v1/object/public/receipts/a/b.jpg`, O, S)).toBe('image')
    expect(fileLinkKind(`${S}/storage/v1/object/public/receipts/a/b.pdf`, O, S)).toBe('doc')
    expect(fileLinkKind(`${S}/storage/v1/object/sign/billing-inbox/x?token=1`, O, S)).toBe('doc')
    expect(fileLinkKind(`${S}/rest/v1/expenses`, O, S)).toBeNull()
  })
  it('opens the app routes that hand back a file', () => {
    for (const p of ['/forms/jsa/1/pdf', '/api/billing/quotes/1/pdf?view=face', '/forms/tank-charts/1/file', '/assets/tools/receipt/9',
      '/api/compliance/forms/w4', '/api/compliance/documents/3?history=4', '/api/construction/documents/7', '/training/x/certificate',
      '/api/rpmail/attachment?mailbox=1&id=2&i=0']) expect(fileLinkKind(p, O, S), p).toBe('doc')
    expect(fileLinkKind('/forms/accident/1/photo/2', O, S)).toBe('image')
    expect(fileLinkKind('/api/construction/survey-photos/5', O, S)).toBe('image')
  })
  it('leaves pages, other sites, maps and downloads alone', () => {
    for (const h of ['/expenses/receipts?month=2026-12', '/expenses/abc', 'https://maps.apple.com/?q=x', 'https://prestigesitestudio.com',
      '/api/expenses/receipts-csv?from=1', '/forms/jsa/1/pdf?download=1', 'javascript:alert(1)', 'mailto:a@b.c', '', null])
      expect(fileLinkKind(h, O, S), String(h)).toBeNull()
  })
})

describe('fileTitle / safeBackPath', () => {
  it('names the file', () => {
    expect(fileTitle('/x/Receipt%20123.pdf', 'Open', O)).toBe('Receipt 123.pdf')
    expect(fileTitle('/forms/jsa/1/pdf', 'Open / print PDF', O)).toBe('Open / print PDF')
  })
  it('only goes back to a page on this site', () => {
    expect(safeBackPath('/expenses/receipts?pay=TEC')).toBe('/expenses/receipts?pay=TEC')
    expect(safeBackPath('//evil.com')).toBeNull()
    expect(safeBackPath('https://evil.com')).toBeNull()
  })
})
