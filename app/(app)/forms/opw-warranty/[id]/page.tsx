import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FileBadge } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { OPW, storeLine, fmtDate } from '@/lib/opw-warranty'
import { loadOpwWarranty } from '@/lib/opw-warranty-pdf'
import { OpwWarrantyForm } from '@/components/forms/opw-warranty-form'
import { FormSignature } from '@/components/forms/form-bits'
import { PretripEmail } from '@/components/forms/pretrip-form'
import { TitleIcon } from '@/components/ui/title-icon'
import { submitWarranty, saveSignature, emailWarranty, reopenWarranty, deleteWarranty } from '../actions'
import { findFormSites } from '../../site-search'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function OpwWarrantyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const row = await loadOpwWarranty(admin, id, profile.company_id)
  if (!row) notFound()
  if (!profile.fullAccess && row.created_by !== profile.id) notFound()
  const locked = row.status !== 'draft'
  const pdf = `/forms/opw-warranty/${id}/pdf`

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={FileBadge} tone="gold" />{storeLine(row) || 'OPW warranty registration'}</h1>
          <p className="text-xs text-gray-500 mt-0.5">OPW FlexWorks warranty registration · installed {fmtDate(row.install_date)} · <span className="uppercase font-semibold">{locked ? 'finished' : 'draft'}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={pdf} target="_blank" rel="noopener" className={btn}>{locked ? 'Open PDF' : 'Preview / print PDF'}</a>
          <Link href="/forms/opw-warranty" className="px-3 py-1.5 text-gray-500">All registrations</Link>
        </div>
      </div>

      {locked && (
        <div className="rp-card p-4 space-y-4 border-emerald-200 bg-emerald-50/50">
          <div>
            <p className="text-sm font-semibold text-gray-900">This registration is finished.</p>
            <p className="text-sm text-gray-600 mt-0.5">The PDF is OPW&apos;s own form with your answers on it. OPW asks for it within {OPW.days} days of the installation being finished: fax {OPW.fax} or email {OPW.email}.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={pdf} target="_blank" rel="noopener" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-600/90">Open / print PDF</a>
            <a href={`${pdf}?download=1`} className="px-4 py-2 rounded-lg border border-gray-300 bg-card font-semibold text-gray-800 hover:bg-gray-50">Download PDF</a>
            <form action={reopenWarranty.bind(null, id)}><button className="px-4 py-2 rounded-lg border border-gray-300 bg-card text-gray-600 hover:bg-gray-50">Reopen to change</button></form>
          </div>
          <PretripEmail action={emailWarranty.bind(null, id)} sentTo={row.emailed_to} />
        </div>
      )}

      <OpwWarrantyForm key={row.status} row={row} locked={locked} action={submitWarranty.bind(null, id)} search={findFormSites} />

      <div className="rp-card p-4 space-y-2">
        <p className="text-xs italic text-gray-500">I hereby certify that the above information is correct, and that I have read the OPW Fueling Containment Systems Warranty enclosed. I have reviewed the respective OPW-FCS Product Manuals and have received training by an OPW-FCS representative on the proper installation procedures for components of the FlexWorks Piping System.</p>
        <FormSignature title="Contractor's signature" existing={row.signature} signedLabel={row.signed_at ? `Signed ${new Date(row.signed_at).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })}` : null} locked={locked} save={saveSignature.bind(null, id)} />
      </div>

      {!locked && (
        <form action={deleteWarranty.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Delete this draft</button>
        </form>
      )}
    </div>
  )
}
