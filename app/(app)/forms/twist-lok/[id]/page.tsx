import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Package } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { PCI, storeLine, fmtDate, dimWarnings } from '@/lib/twistlok'
import { loadTwistlok } from '@/lib/twistlok-pdf'
import { TwistlokForm } from '@/components/forms/twistlok-form'
import { FormSignature } from '@/components/forms/form-bits'
import { PretripEmail } from '@/components/forms/pretrip-form'
import { TitleIcon } from '@/components/ui/title-icon'
import { createSurvey, submitSurvey, saveSignature, emailSurvey, reopenSurvey, deleteSurvey } from '../actions'
import { findFormSites } from '../../site-search'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function TwistlokPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const row = await loadTwistlok(admin, id, profile.company_id)
  if (!row) notFound()
  if (!profile.fullAccess && row.created_by !== profile.id) notFound()
  const locked = row.status !== 'draft'
  const pdf = `/forms/twist-lok/${id}/pdf`
  const warnings = dimWarnings(row)

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Package} tone="gold" />{storeLine(row) || 'Twist-Lok survey'} <span className="text-base font-normal text-gray-500">· {row.sump_id || 'sump not named yet'}</span></h1>
          <p className="text-xs text-gray-500 mt-0.5">Twist-Lok retrofit kit pre-installation survey · {fmtDate(row.survey_date)} · {row.survey_by ?? 'surveyor'} · <span className="uppercase font-semibold">{locked ? 'finished' : 'draft'}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={pdf} target="_blank" rel="noopener" className={btn}>{locked ? 'Open PDF' : 'Preview PDF'}</a>
          <Link href="/forms/twist-lok" className="px-3 py-1.5 text-gray-500">All surveys</Link>
        </div>
      </div>

      {locked && (
        <div className="rp-card p-4 space-y-4 border-emerald-200 bg-emerald-50/50">
          <div>
            <p className="text-sm font-semibold text-gray-900">This survey is finished.</p>
            <p className="text-sm text-gray-600 mt-0.5">{PCI.name} takes it by fax with the purchase order: {PCI.fax}. Download the PDF, or email it to whoever is placing the order.</p>
            {warnings.length ? <ul className="list-disc ml-5 mt-1 text-sm text-amber-800">{warnings.map(w => <li key={w}>{w}</li>)}</ul> : null}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={pdf} target="_blank" rel="noopener" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-600/90">Open / print PDF</a>
            <a href={`${pdf}?download=1`} className="px-4 py-2 rounded-lg border border-gray-300 bg-card font-semibold text-gray-800 hover:bg-gray-50">Download PDF</a>
            <form action={createSurvey}><input type="hidden" name="copy_from" value={id} /><button className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90">Add another sump at this site</button></form>
            <form action={reopenSurvey.bind(null, id)}><button className="px-4 py-2 rounded-lg border border-gray-300 bg-card text-gray-600 hover:bg-gray-50">Reopen to change</button></form>
          </div>
          <PretripEmail action={emailSurvey.bind(null, id)} sentTo={row.emailed_to} />
        </div>
      )}

      <TwistlokForm key={row.status} row={row} locked={locked} action={submitSurvey.bind(null, id)} search={findFormSites} />

      <div className="rp-card p-4">
        <FormSignature title="Signature" existing={row.signature} signedLabel={row.signed_at ? `Signed ${new Date(row.signed_at).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })}` : null} locked={locked} save={saveSignature.bind(null, id)} />
      </div>

      {!locked && (
        <form action={deleteSurvey.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Delete this draft</button>
        </form>
      )}
    </div>
  )
}
