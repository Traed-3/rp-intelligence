import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { DAILY_UPDATE_ACTIVE_STAGES } from '@/lib/construction'
import { loadJobTicket, seesAllJobTickets, canSignAsManager, STATUS_LABEL, STATUS_CLASS, fmtDate, fmtStamp } from '@/lib/job-tickets'
import { JobTicketForm, TechSignature, ManagerSignature, JobTicketEmail, type JobOption } from '@/components/forms/job-ticket-form'
import { saveJobTicket, saveTechSignature, saveManagerSignature, emailJobTicket, reopenJobTicket, deleteJobTicket } from '../actions'
import { ClipboardList } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'
const btn = 'px-3 py-1.5 rounded-lg border border-gray-300 bg-card hover:bg-gray-50'

export default async function JobTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const row = await loadJobTicket(admin, id, profile.company_id)
  if (!row) notFound()
  if (!seesAllJobTickets(profile) && row.created_by !== profile.id) notFound()
  const locked = row.status !== 'draft'
  // A manager on their own phone signs as themself; anyone else (the tech's phone) types the manager's name.
  const signsAsSelf = canSignAsManager(profile) && row.created_by !== profile.id

  const { data: jobs } = await admin.from('con_jobs').select('id, site_number, job_number, scope_of_work')
    .eq('company_id', profile.company_id).in('stage', DAILY_UPDATE_ACTIVE_STAGES as string[]).order('site_number')
  const options: JobOption[] = (jobs ?? []).map(j => ({ id: j.id, label: [j.job_number || j.site_number || 'Job', j.scope_of_work?.slice(0, 40)].filter(Boolean).join(' — ') }))
  if (row.job_id && !options.some(o => o.id === row.job_id)) options.unshift({ id: row.job_id, label: row.job_label ?? 'This job' })
  const pdf = `/forms/job-ticket/${id}/pdf`

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={ClipboardList} tone="gold" />{row.job_label ?? 'Job ticket'} <span className="text-base font-normal text-gray-500">· Job ticket</span></h1>
          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">{fmtDate(row.ticket_date)} · {row.tech_name ?? 'tech'} <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS_CLASS[row.status]}`}>{STATUS_LABEL[row.status]}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={pdf} target="_blank" rel="noopener" className={btn}>{row.status === 'signed' ? 'Open PDF' : 'Preview PDF'}</a>
          <Link href="/forms/job-ticket" className="px-3 py-1.5 text-gray-500">All job tickets</Link>
        </div>
      </div>

      {row.status === 'submitted' && (
        <div className="rp-card p-4 border-amber-300 bg-amber-50/60 text-sm text-amber-900">
          Sent for the manager&apos;s signature. Hand the phone to the manager to sign below, or they can open this ticket from Forms → Job Ticket on their own phone.
        </div>
      )}
      {row.status === 'signed' && (
        <div className="rp-card p-4 space-y-3 border-emerald-200 bg-emerald-50/50">
          <p className="text-sm font-semibold text-gray-900">Signed by {row.manager_name}{row.manager_title ? `, ${row.manager_title}` : ''}.</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href={pdf} target="_blank" rel="noopener" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-600/90">Open / print PDF</a>
            <a href={`${pdf}?download=1`} className="px-4 py-2 rounded-lg border border-gray-300 bg-card font-semibold text-gray-800 hover:bg-gray-50">Download PDF</a>
          </div>
          <JobTicketEmail action={emailJobTicket.bind(null, id)} sentTo={row.emailed_to} />
        </div>
      )}

      <JobTicketForm key={row.status} row={row} jobs={options} locked={locked} techSigned={!!row.tech_signature} action={saveJobTicket.bind(null, id)} />

      <TechSignature existing={row.tech_signature} signedLabel={row.tech_signed_at ? `${row.tech_name ?? ''} · ${fmtStamp(row.tech_signed_at)}` : null} locked={locked} save={saveTechSignature.bind(null, id)} />
      <ManagerSignature existing={row.manager_signature} ready={row.status === 'submitted'} askName={!signsAsSelf}
        signedLabel={row.manager_signed_at ? `${[row.manager_name, row.manager_title].filter(Boolean).join(', ')} · ${fmtStamp(row.manager_signed_at)}` : null}
        save={saveManagerSignature.bind(null, id)} />

      <div className="flex justify-between text-xs">
        {locked ? <form action={reopenJobTicket.bind(null, id)}><button className="text-gray-500 underline">Reopen to change{row.status === 'signed' ? ' (clears the manager signature)' : ''}</button></form> : <span />}
        {!locked && <form action={deleteJobTicket.bind(null, id)}><button className="text-gray-400 hover:text-red-600 underline">Delete this draft</button></form>}
      </div>
    </div>
  )
}
