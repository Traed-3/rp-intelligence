import { NextRequest, NextResponse } from 'next/server'
import { cardAuditViewer, loadCardAudit } from '@/lib/card-audit-data'
import { toCsv } from '@/lib/csv'
import { FLAG_LABEL } from '@/lib/card-audit'

export async function GET(request: NextRequest) {
  const viewer = await cardAuditViewer()
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!viewer.allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const sp = new URL(request.url).searchParams
  const { range, rows: allRows, code } = await loadCardAudit(viewer.company_id, sp.get('card') ?? 'TEC', sp.get('month') ?? undefined)
  const who = sp.get('who')
  const rows = who ? allRows.filter(r => r.who === who) : allRows
  const whoPart = who ? `-${who.replace(/[^A-Z0-9]+/gi, '_').slice(0, 40)}` : ''
  const lines = [
    ['Date', 'Submitted by', 'Amount (subject)', 'Receipt total', 'Vendor', 'Reference', 'Job / asset', 'What it was for', 'Flags', 'Matched to statement'],
    ...rows.map(r => [r.date, r.who, r.amount, r.receiptTotal, r.vendor, r.reference, r.job, r.description, r.flags.map(f => FLAG_LABEL[f]).join('; '), r.matched ? 'yes' : '']),
  ]
  const csv = toCsv(lines, '\r\n')
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-${code.replace(/[^A-Z0-9]/gi, '')}-${range.ym}${whoPart}.csv"`,
    },
  })
}
