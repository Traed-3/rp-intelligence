import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { type TankChartRow, TANK_CHART_BUCKET, TANK_CHART_TABLE, MAX_CHART_FILE } from '@/lib/tank-charts'
import { readTankChart, ChartReadError } from '@/lib/tank-chart-read'

// A chart book takes a few minutes to read line by line.
export const maxDuration = 300

/**
 * POST /forms/tank-charts/[id]/read — read the chart's file. The first chart found fills this row; any others in
 * the same file become their own rows. A table a person typed in is never overwritten.
 */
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
  if (!row.file_path) return NextResponse.json({ error: 'This chart has no file to read.' }, { status: 400 })
  if (row.read_status === 'manual' && (row.points ?? []).length) return NextResponse.json({ error: 'This chart was typed in by hand. Clear its table first if you want it read from the file.' }, { status: 409 })
  // One read at a time: a second press while the first is still going would double the extra charts.
  const stale = new Date(Date.now() - 6 * 60_000).toISOString()
  const { data: claimed } = await admin.from(TANK_CHART_TABLE).update({ read_status: 'reading', read_note: null, updated_at: new Date().toISOString() })
    .eq('id', id).eq('company_id', p.company_id).or(`read_status.neq.reading,updated_at.lt.${stale}`).select('id')
  if (!claimed?.length) return NextResponse.json({ error: 'This chart is being read right now. Give it a few minutes.' }, { status: 409 })

  const fail = async (note: string, status = 422) => {
    await admin.from(TANK_CHART_TABLE).update({ read_status: 'failed', read_note: note.slice(0, 400), updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', p.company_id)
    revalidatePath('/forms/tank-charts'); revalidatePath(`/forms/tank-charts/${id}`)
    return NextResponse.json({ error: note }, { status })
  }
  try {
    const dl = await admin.storage.from(TANK_CHART_BUCKET).download(row.file_path)
    if (dl.error || !dl.data) return await fail('The file could not be opened from storage.', 500)
    const buf = Buffer.from(await dl.data.arrayBuffer())
    if (buf.length > MAX_CHART_FILE) return await fail('This file is over 30 MB. Split it into smaller files first.')
    const charts = await readTankChart(buf, row.file_name ?? 'tank chart')
    if (!charts.length) return await fail('No tank chart (inches against gallons) was found in this file. Fill it in by hand if it is one.')
    const [first, ...rest] = charts
    const now = new Date().toISOString()
    const fields = (c: typeof first) => ({ title: c.title, manufacturer: c.manufacturer, capacity_gallons: c.capacity_gallons, diameter_in: c.diameter_in, length_in: c.length_in, page: c.page, points: c.points, read_status: 'read' as const, read_note: null, updated_at: now })
    const { error } = await admin.from(TANK_CHART_TABLE).update(fields(first)).eq('id', id).eq('company_id', p.company_id)
    if (error) return await fail(error.message, 500)
    if (rest.length) {
      // The other charts in the same file. Ones this file already produced on an earlier read are left alone.
      const { data: sibs } = await admin.from(TANK_CHART_TABLE).select('capacity_gallons, diameter_in').eq('company_id', p.company_id).eq('file_path', row.file_path).neq('id', id)
      const have = new Set((sibs ?? []).map(s => `${Number(s.capacity_gallons)}|${Number(s.diameter_in)}`))
      const fresh = rest.filter(c => !have.has(`${Number(c.capacity_gallons)}|${Number(c.diameter_in)}`))
      if (fresh.length) await admin.from(TANK_CHART_TABLE).insert(fresh.map(c => ({ ...fields(c), company_id: p.company_id, created_by: p.id, file_path: row.file_path, file_name: row.file_name })))
    }
    revalidatePath('/forms/tank-charts'); revalidatePath(`/forms/tank-charts/${id}`)
    return NextResponse.json({ ok: true, charts: charts.length })
  } catch (e) {
    if (e instanceof ChartReadError) return await fail(e.message)
    console.error('tank chart read failed', e)
    return await fail('The chart could not be read. Try again, or fill it in by hand.', 500)
  }
}
