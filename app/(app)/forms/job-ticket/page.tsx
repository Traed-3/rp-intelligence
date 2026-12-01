import Link from 'next/link'
import { ClipboardList } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type JobTicketRow, STATUS_LABEL, STATUS_CLASS, fmtDate, crewHours, seesAllJobTickets, canSignAsManager } from '@/lib/job-tickets'
import { createJobTicket } from './actions'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'

function List({ items, empty }: { items: JobTicketRow[]; empty: string }) {
  return !items.length ? <p className="p-4 text-sm text-gray-400">{empty}</p> : (
    <ul className="divide-y divide-gray-100">
      {items.map(r => {
        const hrs = crewHours(r)
        return (
          <li key={r.id}>
            <Link href={`/forms/job-ticket/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
              <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900 truncate">{r.job_label ?? '(no job yet)'}{r.customer ? ` · ${r.customer}` : ''}</span>
                <span className="block text-xs text-gray-500 truncate">{fmtDate(r.ticket_date)} · {r.tech_name ?? 'tech'}{hrs ? ` · ${hrs} hrs` : ''}{r.work_performed ? ` · ${r.work_performed.slice(0, 60)}` : ''}</span>
              </span>
              <span className="text-xs text-blue-600">Open →</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default async function JobTicketListPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const all = seesAllJobTickets(profile)
  // Techs see their own tickets; managers and the office see everyone's. Newest first.
  const q = admin.from('job_tickets').select('*').eq('company_id', profile.company_id)
  const { data } = await (all ? q : q.eq('created_by', profile.id)).order('ticket_date', { ascending: false }).order('created_at', { ascending: false }).limit(150)
  const rows = (data ?? []) as JobTicketRow[]
  const waiting = canSignAsManager(profile) ? rows.filter(r => r.status === 'submitted' && r.created_by !== profile.id) : []
  const rest = rows.filter(r => !waiting.includes(r))

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={ClipboardList} tone="gold" />Job Ticket</h1>
          <p className="text-sm text-gray-500 mt-0.5">The day&apos;s work on a job. Fill it out, sign it, then the manager signs on your phone or theirs.</p>
        </div>
        <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← Forms</Link>
      </div>

      <form action={createJobTicket} className="mb-5">
        <button className="rp-card rp-card-link w-full sm:w-auto p-4 flex items-center gap-3 text-left">
          <span className="rounded-lg p-2 rp-icon-navy"><ClipboardList className="w-5 h-5" /></span>
          <span><span className="block font-semibold text-gray-900">New job ticket</span><span className="block text-xs text-gray-500">Job, work performed, crew hours, materials, two signatures</span></span>
        </button>
      </form>

      {waiting.length > 0 && (
        <div className="rp-card overflow-hidden mb-5 border-amber-300">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-amber-500 text-white">Waiting on your signature ({waiting.length})</div>
          <List items={waiting} empty="" />
        </div>
      )}

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{all ? 'Job tickets' : 'My job tickets'}</div>
        <List items={rest} empty="No job tickets yet. Start one above." />
      </div>
    </div>
  )
}
