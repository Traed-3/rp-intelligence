import { NextRequest, NextResponse } from 'next/server'
import { toCsv } from '@/lib/csv'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadTruckPartsReport } from '@/lib/truck-parts-data'
import { HOW_LABEL, ISSUE_LABEL, canSeeTruckParts, cleanDay } from '@/lib/truck-parts'

export const maxDuration = 60

// Every part line on the truck parts report (same as the spreadsheet's "Every Part Line" sheet), for the dates asked.
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
  if (!profile || !canSeeTruckParts(profile.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const sp = new URL(request.url).searchParams
  const from = cleanDay(sp.get('from')), to = cleanDay(sp.get('to'))
  const { report } = await loadTruckPartsReport(profile.company_id, { from, to })
  const rows: unknown[][] = [[
    'Person', 'Work date', 'Site', 'WO / job', 'Truck on ticket', 'Qty', 'Part #', 'Description', 'Where it was read from',
    'Parts list #', 'Sell price ea', 'Sell value', 'Problem', 'Name on ticket', 'How person was identified', 'Ticket link',
  ]]
  const origin = new URL(request.url).origin
  for (const r of report.rows) {
    for (const l of r.lines) {
      rows.push([
        r.who.person?.name ?? 'Not identified', r.day, r.doc.site ?? '', r.doc.wo ?? '', r.doc.truck ?? '', l.qty ?? '',
        l.part_number ?? '', l.description ?? '', l.source ?? '', l.cat_part_number ?? '', l.sell_price ?? '', l.value ?? '',
        l.issues.map(i => ISSUE_LABEL[i]).join('; '), r.doc.technician ?? '',
        `${HOW_LABEL[r.who.how]}${r.who.truck ? ` ${r.who.truck}` : ''}`, `${origin}/service/tickets/inbox/${r.doc.id}`,
      ])
    }
  }
  const name = `truck-parts${from ? `-${from}` : ''}${to ? `-to-${to}` : ''}.csv`
  return new NextResponse(toCsv(rows, '\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` },
  })
}
