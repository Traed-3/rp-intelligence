import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fuel } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type TankChartRow, TANK_CHART_TABLE, chartSize, chartProblems, gal, inch, inchesAt } from '@/lib/tank-charts'
import { ULLAGE_FACTOR, MAX_SHUTOFF_PCT } from '@/lib/droptube'
import { ChartEditForm, ReadChartButton, ChartSites, type ChartSiteRow } from '@/components/forms/tank-charts'
import { linksForChart } from '@/lib/tank-chart-sites'
import { SITE_COLS } from '@/lib/form-sites'
import { siteHits } from '@/lib/site-survey'
import { findFormSites } from '../../site-search'
import { TitleIcon } from '@/components/ui/title-icon'
import { saveChart, deleteChart, addChartSite, removeChartSite } from '../actions'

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
  const hasTable = pts.length > 0
  // The file is shown unless the office marked it as not a picture of the chart (a printed email).
  const showFile = !!row.file_path && row.file_is_chart !== false
  const isPdf = /\.pdf$/i.test(row.file_path ?? '')
  // The numbers box opens by itself when something needs a person: no table, a failed read, or lines that look wrong.
  const needsLook = !hasTable || row.read_status === 'failed' || chartProblems(row).length > 0
  const mayDelete = profile.fullAccess || row.created_by === profile.id
  // The sites this chart is tied to, each with its name and address from the site list.
  const links = await linksForChart(admin, profile.company_id, id)
  const numbers = [...new Set(links.map(l => l.site_number))]
  const { data: siteRows } = numbers.length ? await admin.from('con_sites').select(SITE_COLS).eq('company_id', profile.company_id).in('site_number', numbers) : { data: [] }
  const known = new Map(siteHits(siteRows ?? [], '').map(h => [h.site_number.toLowerCase(), h]))
  const siteList: ChartSiteRow[] = links.map(l => {
    const h = known.get(l.site_number.toLowerCase())
    return { id: l.id, site_number: l.site_number, tank_label: l.tank_label, source: l.source, note: l.note ?? null, install_id: l.droptube_install_id, site_name: h?.site_name ?? null, address: h?.address ?? null }
  })

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Fuel} tone="gold" />{row.title}</h1>
          <p className="text-xs text-gray-500 mt-0.5">Tank chart · {chartSize(row)}{row.manufacturer ? ` · ${row.manufacturer}` : ''}{row.page ? ` · page ${row.page} of the file` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link href="/forms/tank-charts" className="px-3 py-1.5 text-gray-500">All tank charts</Link>
        </div>
      </div>

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">The tank chart</div>
        <div className="p-4 space-y-3">
          {(showFile || hasTable) ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {showFile && <a href={`/forms/tank-charts/${id}/chart`} target="_blank" rel="noopener" className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90">Open the tank chart</a>}
              {hasTable && <a href={`/forms/tank-charts/${id}/sheet`} target="_blank" rel="noopener" className={showFile ? `${btn} px-4 py-2.5 font-semibold` : 'px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90'}>{showFile ? 'Printable chart sheet' : 'Open the tank chart'}</a>}
              <a href={showFile ? `/forms/tank-charts/${id}/chart?download=1` : `/forms/tank-charts/${id}/sheet?download=1`} className="px-2 py-2.5 text-blue-600 underline">Download</a>
            </div>
          ) : <p className="text-sm text-gray-600">No chart file and no chart lines on file yet.</p>}
          {!showFile && row.file_path && hasTable && <p className="text-xs text-gray-500">The file on record ({row.file_name}) is not a picture of the chart, so this chart is printed from its numbers.</p>}
          {!row.file_path && hasTable && <p className="text-xs text-gray-500">This chart was typed in, so it is printed from its numbers.</p>}
        </div>
        {showFile && isPdf && <iframe src={`/forms/tank-charts/${id}/chart#view=FitH`} title={`Tank chart: ${row.title}`} className="hidden sm:block w-full h-[80vh] border-t border-gray-200 bg-white" />}
        {/* A chart picture comes from a signed storage address, so next/image is not used. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showFile && !isPdf && <a href={`/forms/tank-charts/${id}/chart`} target="_blank" rel="noopener" className="block border-t border-gray-200 bg-white"><img src={`/forms/tank-charts/${id}/chart`} alt={`Tank chart: ${row.title}`} className="w-full h-auto" /></a>}
        {!showFile && hasTable && <iframe src={`/forms/tank-charts/${id}/sheet#view=FitH`} title={`Tank chart sheet: ${row.title}`} className="hidden sm:block w-full h-[80vh] border-t border-gray-200 bg-white" />}
      </div>

      {cap && pts.length > 0 && (
        <div className="rp-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><div className="text-xs text-gray-500">93% of {gal(cap)} = {gal(Math.floor(cap * ULLAGE_FACTOR))} gallons</div><div className="text-lg font-bold text-gray-900">{at93 ? `${inch(at93.inches)} on this chart` : 'not on this chart'}</div>{at93 && <div className="text-xs text-gray-500">closest line: {gal(at93.gallons)} gallons</div>}</div>
          <div><div className="text-xs text-gray-500">95% limit = {gal(Math.floor(cap * MAX_SHUTOFF_PCT / 100))} gallons</div><div className="text-lg font-bold text-gray-900">{at95 ? `${inch(at95.inches)} on this chart` : 'not on this chart'}</div>{at95 && <div className="text-xs text-gray-500">closest line: {gal(at95.gallons)} gallons</div>}</div>
        </div>
      )}

      <ChartSites links={siteList} canWrite={profile.canWrite} seeInstalls={profile.fullAccess} add={addChartSite.bind(null, id)} remove={removeChartSite.bind(null, id)} search={findFormSites} />

      <details className="group space-y-3" open={needsLook}>
        <summary className="rp-card px-4 py-3 cursor-pointer select-none list-none text-sm font-semibold text-gray-900 flex items-center justify-between gap-3">
          <span>The numbers behind the chart <span className="font-normal text-gray-500">({pts.length} lines{row.read_status === 'read' ? ', read off the chart by the computer' : row.read_status === 'manual' ? ', typed in' : ''})</span></span>
          <span className="text-xs font-normal text-blue-600 group-open:hidden">Show</span><span className="text-xs font-normal text-blue-600 hidden group-open:inline">Hide</span>
        </summary>
        <div className="space-y-3">
          <p className="text-xs text-gray-500 px-1">The droptube form reads the 93% inches from these lines. To look at the chart, use the buttons above; this is for fixing a line the computer read wrong.</p>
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
        </div>
      </details>

      {mayDelete && profile.canWrite && (
        <form action={deleteChart.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Remove this chart from the library</button>
        </form>
      )}
    </div>
  )
}
