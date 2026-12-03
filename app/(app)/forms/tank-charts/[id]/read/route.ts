import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { type TankChartRow, TANK_CHART_TABLE } from '@/lib/tank-charts'
import { readChartRow } from '@/lib/tank-chart-store'

// A chart book takes a few minutes to read line by line.
export const maxDuration = 300

/** POST /forms/tank-charts/[id]/read — read the chart's file (rules in lib/tank-chart-store.ts). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) return NextResponse.json({ error: 'No access to Forms' }, { status: 403 })
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('id', id).eq('company_id', p.company_id).maybeSingle()
  const row = data as TankChartRow | null
  if (!row) return NextResponse.json({ error: 'Tank chart not found' }, { status: 404 })
  const out = await readChartRow(admin, row, p.id)
  revalidatePath('/forms/tank-charts'); revalidatePath(`/forms/tank-charts/${id}`)
  return out.ok ? NextResponse.json({ ok: true, charts: out.charts }) : NextResponse.json({ error: out.error }, { status: out.status })
}
