import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canUseFieldSurveys } from '@/lib/field-surveys'
import { type TankChartRow, TANK_CHART_TABLE } from '@/lib/tank-charts'

/** For the chart's file routes: the signed-in person may use Forms, and the chart is their company's. */
export async function chartForRequest(id: string): Promise<{ row: TankChartRow; admin: ReturnType<typeof createAdminClient> } | NextResponse> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canUseFieldSurveys(profile)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return { row: data as TankChartRow, admin }
}

export const pdfHeaders = (name: string, download: boolean) => ({
  'Content-Type': 'application/pdf',
  'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name.replace(/["\\\r\n]/g, '')}"`,
  'Cache-Control': 'private, max-age=300',
})
