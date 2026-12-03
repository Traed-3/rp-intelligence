import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type PickOption, daysAgoIso, loadJobTicket, seesAllJobTickets, canSignAsManager, STATUS_LABEL, STATUS_CLASS, fmtDate, fmtStamp } from '@/lib/job-tickets'
import { JobTicketForm, TechSignature, ManagerSignature, JobTicketEmail } from '@/components/forms/job-ticket-form'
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

  // Everything a ticket can be pulled from: every open project plus ones finished in the last 60 days, and every open
  // service work order plus ones completed in the last 30 days. Searched on the phone, so only what the picker shows.
  const since60 = daysAgoIso(60)
  const since30 = daysAgoIso(30)
  const [{ data: jobs }, { data: wos }] = locked ? [{ data: [] }, { data: [] }] : await Promise.all([
    admin.from('con_jobs').select('id, job_number, site_number, work_order_number, scope_of_work, gas_brand, facility_address, stage, updated_at')
      .eq('company_id', profile.company_id).or(`stage.neq.complete,updated_at.gte.${since60}`).order('updated_at', { ascending: false }).limit(400),
    admin.from('svc_work_orders').select('id, portal_wo_number, site_number, client_name, site_address, site_city, priority_raw, status, dispatched_at')
      .eq('company_id', profile.company_id).eq('archived', false).or(`status.neq.completed,dispatched_at.gte.${since30}`).order('dispatched_at', { ascending: false }).limit(400),
  ])
  const options: PickOption[] = [
    ...(jobs ?? []).map(j => ({
      kind: 'job' as const, id: j.id as string,
      title: [j.job_number || j.site_number || 'Project', j.work_order_number].filter(Boolean).join(' · '),
      sub: [j.gas_brand, j.scope_of_work?.slice(0, 60), j.facility_address].filter(Boolean).join(' · '),
      jobLabel: (j.job_number || j.site_number || null) as string | null, customer: (j.gas_brand ?? null) as string | null,
      location: (j.facility_address ?? null) as string | null, wo: (j.work_order_number ?? null) as string | null,
    })),
    ...(wos ?? []).map(w => {
      const loc = [w.site_address, w.site_city].filter(Boolean).join(', ') || null
      return {
        kind: 'wo' as const, id: w.id as string,
        title: [w.portal_wo_number, w.site_number].filter(Boolean).join(' · ') || 'Work order',
        sub: [w.client_name, w.priority_raw, loc, w.status].filter(Boolean).join(' · '),
        jobLabel: (w.site_number ?? null) as string | null, customer: (w.client_name ?? null) as string | null, location: loc, wo: (w.portal_wo_number ?? null) as string | null,
      }
    }),
  ]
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

      <JobTicketForm key={row.status} row={row} options={options} locked={locked} techSigned={!!row.tech_signature} action={saveJobTicket.bind(null, id)} />

      <TechSignature existing={row.tech_signature} signedLabel={row.tech_signed_at ? `${row.tech_name ?? ''} · ${fmtStamp(row.tech_signed_at)}` : null} locked={locked} save={saveTechSignature.bind(null, id)} />
      <ManagerSignature existing={row.manager_signature} ready={row.status === 'submitted'} askName={!signsAsSelf}
        signedLabel={row.manager_signed_at ? `${[row.manager_name, row.manager_title].filter(Boolean).join(', ')} · ${fmtStamp(row.manager_signed_at)}` : null}
        save={saveManagerSignature.bind(null, id)} />

      {/* Kept on the left, clear of the RP Assist button in the bottom-right corner. */}
      <div className="pb-16 text-xs">
        {locked
          ? <form action={reopenJobTicket.bind(null, id)}><button className="text-gray-500 underline">Reopen to change{row.status === 'signed' ? ' (clears the manager signature)' : ''}</button></form>
          : <form action={deleteJobTicket.bind(null, id)}><button className="text-gray-400 hover:text-red-600 underline">Delete this draft</button></form>}
      </div>
    </div>
  )
}
