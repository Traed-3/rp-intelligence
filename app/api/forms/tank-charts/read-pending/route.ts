import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type TankChartRow, TANK_CHART_TABLE } from '@/lib/tank-charts'
import { readChartRow } from '@/lib/tank-chart-store'

// Catch-up for tank charts loaded in bulk (not through the upload box, which reads each file itself): reads the
// oldest few charts still marked unread. Called with the Vault token `rps_sync_token` or CRON_SECRET, like the
// other background routes; a signed-in person cannot reach it and it returns only counts.
//   GET /api/forms/tank-charts/read-pending?limit=3   (1 to 4, read side by side)
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: NextRequest) {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || null
  const admin = createAdminClient()
  let ok = !!process.env.CRON_SECRET && bearer === process.env.CRON_SECRET
  if (!ok && bearer) {
    const { data, error } = await admin.rpc('sync_token_ok', { t: bearer })
    ok = !error && data === true
  }
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const limit = Math.min(4, Math.max(1, Number(req.nextUrl.searchParams.get('limit')) || 3))
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('read_status', 'unread').not('file_path', 'is', null).order('created_at').limit(limit)
  const rows = (data ?? []) as TankChartRow[]
  const results = await Promise.all(rows.map(r => readChartRow(admin, r, null)))
  const { count } = await admin.from(TANK_CHART_TABLE).select('id', { count: 'exact', head: true }).eq('read_status', 'unread').not('file_path', 'is', null)
  return NextResponse.json({ tried: rows.length, read: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, left: count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } })
}
