import Link from 'next/link'
import { Fuel } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type TankChartRow, TANK_CHART_TABLE, chartNum, chartSize, gal } from '@/lib/tank-charts'
import { ChartUploader } from '@/components/forms/tank-charts'
import { TitleIcon } from '@/components/ui/title-icon'
import { inp, lbl } from '@/components/forms/form-bits'
import { prepareChartUpload, addChartFile, createBlankChart } from './actions'

export const dynamic = 'force-dynamic'
const COLS = 'id, title, manufacturer, capacity_gallons, nominal_gallons, diameter_in, length_in, file_path, file_name, read_status, read_note, n:points->0'

export default async function TankChartsPage({ searchParams }: { searchParams: Promise<{ gallons?: string; diameter?: string }> }) {
  const sp = await searchParams
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const gallons = chartNum(sp.gallons), diameter = chartNum(sp.diameter)
  const searching = gallons !== null || diameter !== null
  let q = admin.from(TANK_CHART_TABLE).select(COLS).eq('company_id', profile.company_id)
  if (gallons !== null) q = q.or(`capacity_gallons.eq.${gallons},nominal_gallons.eq.${gallons}`)
  if (diameter !== null) q = q.eq('diameter_in', diameter)
  const { data } = await q.order('capacity_gallons', { ascending: true, nullsFirst: false }).order('diameter_in', { ascending: true }).order('title').limit(500)
  const rows = (data ?? []) as unknown as (Omit<TankChartRow, 'points'> & { n: unknown })[]
  // Nothing at exactly those gallons: show the sizes on either side, so a typo or an odd chart size is easy to spot.
  let near: typeof rows = []
  if (gallons !== null && !rows.length) {
    const { data: around } = await admin.from(TANK_CHART_TABLE).select(COLS).eq('company_id', profile.company_id).gte('capacity_gallons', gallons * 0.9).lte('capacity_gallons', gallons * 1.1).order('capacity_gallons').limit(12)
    near = (around ?? []) as unknown as typeof rows
  }
  const what = [gallons !== null ? `${gal(gallons)} gallons` : '', diameter !== null ? `${gal(diameter)}" diameter` : ''].filter(Boolean).join(', ')

  const list = (items: typeof rows) => (
    <ul className="divide-y divide-gray-100">
      {items.map(r => (
        <li key={r.id}>
          <Link href={`/forms/tank-charts/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900 truncate">{chartSize(r)}</span>
              <span className="block text-xs text-gray-500 truncate">{[r.title, r.manufacturer].filter(Boolean).join(' · ')}{r.file_name ? ` · ${r.file_name}` : ''}</span>
            </span>
            <span className={`shrink-0 text-[11px] font-semibold ${r.n ? 'text-emerald-700' : 'text-amber-700'}`}>{r.n ? 'chart read' : r.read_status === 'reading' ? 'reading…' : 'no table yet'}</span>
            <span className="text-xs text-blue-600">Open →</span>
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Fuel} tone="gold" />Tank Charts</h1>
          <p className="text-sm text-gray-500 mt-0.5">Every tank chart on file. Look one up by the tank&apos;s max gallons, its diameter, or both. The Droptube Installation form pulls from here.</p>
        </div>
        <div className="flex gap-4 text-sm"><Link href="/forms/droptube" className="text-gray-500 hover:text-gray-700">Droptube Installation</Link><Link href="/forms" className="text-gray-500 hover:text-gray-700">← Forms</Link></div>
      </div>

      <form className="rp-card p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[9rem]"><label className={lbl}>Gallons of tank (exact: actual or nominal)</label><input name="gallons" defaultValue={sp.gallons ?? ''} inputMode="decimal" placeholder="12,044" className={inp} /></div>
        <div className="flex-1 min-w-[9rem]"><label className={lbl}>Diameter, inches</label><input name="diameter" defaultValue={sp.diameter ?? ''} inputMode="decimal" placeholder="120" className={inp} /></div>
        <button className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90">Find charts</button>
        {searching && <Link href="/forms/tank-charts" className="px-2 py-2 text-sm text-gray-500">Show all</Link>}
      </form>

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{searching ? `Charts for ${what} (${rows.length})` : `All charts (${rows.length})`}</div>
        {rows.length ? list(rows) : <p className="p-4 text-sm text-gray-500">{searching ? `No chart on file for ${what}.` : 'No tank charts yet. Add the first ones below.'}</p>}
      </div>
      {near.length > 0 && (
        <div className="rp-card overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-gray-100 text-gray-700">Closest sizes on file</div>
          {list(near)}
        </div>
      )}

      {profile.canWrite && (
        <>
          <ChartUploader prepare={prepareChartUpload} add={addChartFile} />
          <form action={createBlankChart} className="text-sm text-gray-600">Only have it on paper? <button className="text-blue-600 underline">Type a chart in by hand</button></form>
        </>
      )}
    </div>
  )
}
