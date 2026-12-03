import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fuel } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { brandLabel, storeLine, fmtDate, droptubeWarnings } from '@/lib/droptube'
import { loadDroptube } from '@/lib/droptube-pdf'
import { DroptubeForm, DroptubePhotos } from '@/components/forms/droptube-form'
import { PretripEmail } from '@/components/forms/pretrip-form'
import { TitleIcon } from '@/components/ui/title-icon'
import { createInstall, submitInstall, addPhoto, deletePhoto, emailInstall, reopenInstall, deleteInstall } from '../actions'
import { findFormSites } from '../../site-search'
import { findTankCharts, findSiteCharts, prepareChartUpload, addChartFile } from '../../tank-charts/actions'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function DroptubePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const row = await loadDroptube(admin, id, profile.company_id)
  if (!row) notFound()
  if (!profile.fullAccess && row.created_by !== profile.id) notFound()
  const locked = row.status !== 'draft'
  const pdf = `/forms/droptube/${id}/pdf`
  const warnings = droptubeWarnings(row)

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Fuel} tone="gold" />{storeLine(row) || 'Droptube installation'} <span className="text-base font-normal text-gray-500">· {row.tank_label || 'tank not named yet'}</span></h1>
          <p className="text-xs text-gray-500 mt-0.5">Droptube installation{row.brand ? ` · ${brandLabel(row.brand)}` : ''} · {fmtDate(row.install_date)} · {row.installed_by ?? 'installer'} · <span className="uppercase font-semibold">{locked ? 'finished' : 'draft'}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={pdf} target="_blank" rel="noopener" className={btn}>{locked ? 'Open PDF' : 'Preview PDF'}</a>
          <Link href="/forms/droptube" className="px-3 py-1.5 text-gray-500">All installations</Link>
        </div>
      </div>

      {locked && (
        <div className="rp-card p-4 space-y-4 border-emerald-200 bg-emerald-50/50">
          <div>
            <p className="text-sm font-semibold text-gray-900">This installation is finished.</p>
            <p className="text-sm text-gray-600 mt-0.5">The PDF has the measurements results and every photo. Email it to management below.</p>
            {warnings.length ? <ul className="list-disc ml-5 mt-1 text-sm text-amber-800">{warnings.map(w => <li key={w}>{w}</li>)}</ul> : null}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={pdf} target="_blank" rel="noopener" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-600/90">Open / print PDF</a>
            <a href={`${pdf}?download=1`} className="px-4 py-2 rounded-lg border border-gray-300 bg-card font-semibold text-gray-800 hover:bg-gray-50">Download PDF</a>
            <form action={createInstall}><input type="hidden" name="copy_from" value={id} /><button className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90">Add another tank at this site</button></form>
            <form action={reopenInstall.bind(null, id)}><button className="px-4 py-2 rounded-lg border border-gray-300 bg-card text-gray-600 hover:bg-gray-50">Reopen to change</button></form>
          </div>
          <PretripEmail action={emailInstall.bind(null, id)} sentTo={row.emailed_to} />
        </div>
      )}

      <DroptubeForm key={row.status} row={row} locked={locked} action={submitInstall.bind(null, id)} search={findFormSites} charts={findTankCharts} siteCharts={findSiteCharts} upload={{ prepare: prepareChartUpload, add: addChartFile }} />

      <DroptubePhotos installId={id} photos={row.photos ?? []} locked={locked} add={addPhoto.bind(null, id)} remove={deletePhoto.bind(null, id)} />

      {!locked && (
        <form action={deleteInstall.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Delete this draft</button>
        </form>
      )}
    </div>
  )
}
