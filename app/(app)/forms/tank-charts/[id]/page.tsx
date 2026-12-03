import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fuel } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type TankChartRow, TANK_CHART_TABLE, chartSize, gal, inch, inchesAt } from '@/lib/tank-charts'
import { ULLAGE_FACTOR, MAX_SHUTOFF_PCT } from '@/lib/droptube'
import { ChartEditForm, ReadChartButton } from '@/components/forms/tank-charts'
import { TitleIcon } from '@/components/ui/title-icon'
import { saveChart, deleteChart } from '../actions'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function TankChartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  const row = data as TankChartRow | null
  if (!row) notFound()
  const pts = row.points ?? []
  const cap = row.capacity_gallons === null ? null : Number(row.capacity_gallons)
  const at93 = cap ? inchesAt(pts, Math.floor(cap * ULLAGE_FACTOR)) : null
  const at95 = cap ? inchesAt(pts, Math.floor(cap * MAX_SHUTOFF_PCT / 100)) : null
  const typed = row.read_status === 'manual' && pts.length > 0
  const mayDelete = profile.fullAccess || row.created_by === profile.id

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Fuel} tone="gold" />{row.title}</h1>
          <p className="text-xs text-gray-500 mt-0.5">Tank chart · {chartSize(row)}{row.manufacturer ? ` · ${row.manufacturer}` : ''}{row.page ? ` · page ${row.page} of the file` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {row.file_path && <a href={`/forms/tank-charts/${id}/file`} target="_blank" rel="noopener" className={`${btn} font-semibold`}>Open the chart file</a>}
          <Link href="/forms/tank-charts" className="px-3 py-1.5 text-gray-500">All tank charts</Link>
        </div>
      </div>

      {cap && pts.length > 0 && (
        <div className="rp-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><div className="text-xs text-gray-500">93% of {gal(cap)} = {gal(Math.floor(cap * ULLAGE_FACTOR))} gallons</div><div className="text-lg font-bold text-gray-900">{at93 ? `${inch(at93.inches)} on this chart` : 'not on this chart'}</div>{at93 && <div className="text-xs text-gray-500">closest line: {gal(at93.gallons)} gallons</div>}</div>
          <div><div className="text-xs text-gray-500">95% limit = {gal(Math.floor(cap * MAX_SHUTOFF_PCT / 100))} gallons</div><div className="text-lg font-bold text-gray-900">{at95 ? `${inch(at95.inches)} on this chart` : 'not on this chart'}</div>{at95 && <div className="text-xs text-gray-500">closest line: {gal(at95.gallons)} gallons</div>}</div>
        </div>
      )}

      {row.file_path && profile.canWrite && !typed && (
        <div className={`rp-card p-4 text-sm space-y-2 ${row.read_status === 'failed' ? 'border-amber-300 bg-amber-50' : ''}`}>
          {row.read_status === 'read' && <p className="text-gray-700">The gallons, diameter and table below were read off the file by the computer. <b>Check a few lines against the chart before you rely on it.</b></p>}
          {row.read_status === 'unread' && <p className="text-gray-700">This file has not been read yet.</p>}
          {row.read_status === 'reading' && <p className="text-gray-700">This file is being read. Refresh in a few minutes.</p>}
          {row.read_status === 'failed' && <p className="text-amber-900">{row.read_note ?? 'The chart could not be read.'}</p>}
          {row.read_status !== 'reading' && <ReadChartButton id={id} label={row.read_status === 'read' ? 'Read it again' : 'Read the chart'} />}
        </div>
      )}

      {profile.canWrite ? <ChartEditForm row={row} action={saveChart.bind(null, id)} /> : (
        <div className="rp-card p-4 text-sm text-gray-700">{pts.length} lines on file.</div>
      )}

      {mayDelete && profile.canWrite && (
        <form action={deleteChart.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Remove this chart from the library</button>
        </form>
      )}
    </div>
  )
}
