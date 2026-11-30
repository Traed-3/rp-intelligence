import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HardHat } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { storeLine, fmtDate } from '@/lib/jsa'
import { loadJsa } from '@/lib/jsa-pdf'
import { JsaForm, JsaCrewSignIn } from '@/components/forms/jsa-form'
import { PretripEmail } from '@/components/forms/pretrip-form'
import { TitleIcon } from '@/components/ui/title-icon'
import { createJsa, submitJsa, addCrewSignature, removeCrewSignature, emailJsa, reopenJsa, deleteJsa } from '../actions'
import { findFormSites } from '../../site-search'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function JsaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const row = await loadJsa(admin, id, profile.company_id)
  if (!row) notFound()
  if (!profile.fullAccess && row.created_by !== profile.id) notFound()
  const locked = row.status !== 'draft'
  const pdf = `/forms/jsa/${id}/pdf`
  // Names for the sign-in box to suggest: everyone active in the company. A name not on the list can still be typed.
  const { data: people } = await admin.from('profiles').select('full_name').eq('company_id', profile.company_id).eq('is_active', true).order('full_name')
  const names = [...new Set((people ?? []).map(p => (p.full_name as string | null)?.trim() ?? '').filter(n => n && !n.includes('@')))]

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={HardHat} tone="gold" />{storeLine(row) || 'JSA'} <span className="text-base font-normal text-gray-500">· {fmtDate(row.jsa_date)}</span></h1>
          <p className="text-xs text-gray-500 mt-0.5">Job Safety Analysis · {row.prepared_by ?? 'crew lead'} · {row.crew.length} signed · <span className="uppercase font-semibold">{locked ? 'finished' : 'draft'}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={pdf} target="_blank" rel="noopener" className={btn}>{locked ? 'Open PDF' : 'Preview / print PDF'}</a>
          <Link href="/forms/jsa" className="px-3 py-1.5 text-gray-500">All JSAs</Link>
        </div>
      </div>

      {locked && (
        <div className="rp-card p-4 space-y-4 border-emerald-200 bg-emerald-50/50">
          <div>
            <p className="text-sm font-semibold text-gray-900">This JSA is finished.</p>
            <p className="text-sm text-gray-600 mt-0.5">Signed by {row.crew.map(c => c.name).join(', ')}. Someone showed up late? Reopen it, have them sign, and finish again.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={pdf} target="_blank" rel="noopener" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-600/90">Open / print PDF</a>
            <a href={`${pdf}?download=1`} className="px-4 py-2 rounded-lg border border-gray-300 bg-card font-semibold text-gray-800 hover:bg-gray-50">Download PDF</a>
            <form action={createJsa}><input type="hidden" name="copy_from" value={id} /><button className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90">Same job, new day</button></form>
            <form action={reopenJsa.bind(null, id)}><button className="px-4 py-2 rounded-lg border border-gray-300 bg-card text-gray-600 hover:bg-gray-50">Reopen to change</button></form>
          </div>
          <PretripEmail action={emailJsa.bind(null, id)} sentTo={row.emailed_to} />
        </div>
      )}

      <JsaForm key={`${row.status}${row.updated_at}`} row={row} locked={locked} action={submitJsa.bind(null, id)} search={findFormSites} />

      <JsaCrewSignIn crew={row.crew} locked={locked} names={names} add={addCrewSignature.bind(null, id)} remove={removeCrewSignature.bind(null, id)} />

      {!locked && (
        <form action={deleteJsa.bind(null, id)} className="text-right">
          <button className="text-xs text-gray-400 hover:text-red-600 underline">Delete this draft</button>
        </form>
      )}
    </div>
  )
}
