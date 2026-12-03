import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canUseFieldSurveys } from '@/lib/field-surveys'
import { TANK_CHART_BUCKET, TANK_CHART_TABLE } from '@/lib/tank-charts'

/** GET /forms/tank-charts/[id]/file — short-lived signed address for the chart's PDF or picture (anyone with Forms). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canUseFieldSurveys(profile)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data: row } = await admin.from(TANK_CHART_TABLE).select('file_path').eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  if (!row?.file_path) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data, error } = await admin.storage.from(TANK_CHART_BUCKET).createSignedUrl(row.file_path, 60 * 10)
  if (error || !data) return NextResponse.json({ error: 'Could not sign URL' }, { status: 500 })
  return NextResponse.redirect(data.signedUrl)
}
