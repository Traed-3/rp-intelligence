// Reads a tank chart row's file and writes what was found. Shared by the "Read the chart" button and the
// background catch-up, so both follow the same rules: one read at a time per chart, a table a person typed
// is never overwritten, the other charts in the same file become their own rows.
import type { createAdminClient } from '@/lib/supabase/admin'
import { type TankChartRow, TANK_CHART_BUCKET, TANK_CHART_TABLE, MAX_CHART_FILE } from '@/lib/tank-charts'
import { readTankChart, ChartReadError } from '@/lib/tank-chart-read'
import { clearOutOfCredit } from '@/lib/anthropic-credit'

type Admin = ReturnType<typeof createAdminClient>
export type ReadOutcome = { ok: true; charts: number } | { ok: false; error: string; status: number }

export async function readChartRow(admin: Admin, row: TankChartRow, actorId: string | null): Promise<ReadOutcome> {
  const { id, company_id } = row
  if (!row.file_path) return { ok: false, error: 'This chart has no file to read.', status: 400 }
  if (row.read_status === 'manual' && (row.points ?? []).length) return { ok: false, error: 'This chart was typed in by hand. Clear its table first if you want it read from the file.', status: 409 }
  // One read at a time: a second press while the first is still going would double the extra charts.
  const stale = new Date(Date.now() - 6 * 60_000).toISOString()
  const { data: claimed } = await admin.from(TANK_CHART_TABLE).update({ read_status: 'reading', read_note: null, updated_at: new Date().toISOString() })
    .eq('id', id).eq('company_id', company_id).or(`read_status.neq.reading,updated_at.lt.${stale}`).select('id')
  if (!claimed?.length) return { ok: false, error: 'This chart is being read right now. Give it a few minutes.', status: 409 }

  const fail = async (note: string, status = 422): Promise<ReadOutcome> => {
    await admin.from(TANK_CHART_TABLE).update({ read_status: 'failed', read_note: note.slice(0, 400), updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', company_id)
    return { ok: false, error: note, status }
  }
  try {
    const dl = await admin.storage.from(TANK_CHART_BUCKET).download(row.file_path)
    if (dl.error || !dl.data) return await fail('The file could not be opened from storage.', 500)
    const buf = Buffer.from(await dl.data.arrayBuffer())
    if (buf.length > MAX_CHART_FILE) return await fail('This file is over 30 MB. Split it into smaller files first.')
    const charts = await readTankChart(buf, row.file_name ?? 'tank chart', { companyId: company_id, ref: id })
    if (!charts.length) return await fail('No tank chart (inches against gallons) was found in this file. Fill it in by hand if it is one.')
    const [first, ...rest] = charts
    const now = new Date().toISOString()
    const fields = (c: typeof first) => ({ title: c.title, manufacturer: c.manufacturer, capacity_gallons: c.capacity_gallons, nominal_gallons: c.nominal_gallons, diameter_in: c.diameter_in, length_in: c.length_in, page: c.page, points: c.points, read_status: 'read' as const, read_note: null, updated_at: now })
    const { error } = await admin.from(TANK_CHART_TABLE).update(fields(first)).eq('id', id).eq('company_id', company_id)
    if (error) return await fail(error.message, 500)
    if (rest.length) {
      // The other charts in the same file. Ones this file already produced on an earlier read are left alone.
      const { data: sibs } = await admin.from(TANK_CHART_TABLE).select('capacity_gallons, diameter_in').eq('company_id', company_id).eq('file_path', row.file_path).neq('id', id)
      const have = new Set((sibs ?? []).map(s => `${Number(s.capacity_gallons)}|${Number(s.diameter_in)}`))
      const fresh = rest.filter(c => !have.has(`${Number(c.capacity_gallons)}|${Number(c.diameter_in)}`))
      if (fresh.length) await admin.from(TANK_CHART_TABLE).insert(fresh.map(c => ({ ...fields(c), company_id, created_by: actorId ?? row.created_by, file_path: row.file_path, file_name: row.file_name, notes: row.notes })))
    }
    await clearOutOfCredit()
    return { ok: true, charts: charts.length }
  } catch (e) {
    if (e instanceof ChartReadError && e.outOfCredit) {
      // Back to unread so the background reader takes it once credit is added (lib/anthropic-credit.ts).
      await admin.from(TANK_CHART_TABLE).update({ read_status: 'unread', read_note: e.message.slice(0, 400), updated_at: new Date().toISOString() }).eq('id', id).eq('company_id', company_id)
      return { ok: false, error: e.message, status: 503 }
    }
    if (e instanceof ChartReadError) return await fail(e.message)
    console.error('tank chart read failed', e instanceof Error ? e.message.slice(0, 300) : 'error')
    return await fail('The chart could not be read. Try again, or fill it in by hand.', 500)
  }
}
