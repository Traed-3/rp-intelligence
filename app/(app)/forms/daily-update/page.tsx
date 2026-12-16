import Link from 'next/link'
import { CalendarCheck } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { canPostDailyUpdate, canWriteConstruction, DAILY_UPDATE_ACTIVE_STAGES } from '@/lib/construction'
import { DAILY_UPDATE_EMAIL_TO, shortDate } from '@/lib/daily-project-update'
import { TitleIcon } from '@/components/ui/title-icon'
import { DailyProjectUpdateForm, type UpdateJob } from '@/components/forms/daily-project-update-form'
import { saveProjectUpdate, addUpdateFile, emailProjectUpdate } from './actions'
import { jobChoices } from '@/lib/job-choice'

export const dynamic = 'force-dynamic'

type Recent = {
  id: string; job_id: string; update_number: string | null; work_date: string; work_description: string
  source_refs: { emailed_to?: string; email_error?: string | null; subject?: string } | null
  con_jobs: { site_number: string | null; job_number: string | null } | null
}

// Forms -> Daily Project Update (Trae, 12/9/26): the crew's end-of-day update, saved on the job and emailed to the
// Construction Department mailbox at the end. Same people as the phone's Daily Update, which now opens this page.
export default async function DailyProjectUpdatePage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const profile = await requireFieldSurveys()
  const { job: startJob } = await searchParams
  const admin = createAdminClient()
  const mayPost = canPostDailyUpdate(profile)
  const office = canWriteConstruction(profile)

  const head = (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="rp-title"><TitleIcon icon={CalendarCheck} tone="gold" />Daily Project Update</h1>
        <p className="text-sm text-gray-500 mt-0.5">End of the day on a job: what was done, what is left, the crew and hours, and the photos. It saves on the job and emails the Construction Department.</p>
      </div>
      <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← Forms</Link>
    </div>
  )

  if (!mayPost) {
    return (
      <div className="p-4 sm:p-6 max-w-3xl mx-auto">
        {head}
        <p className="rp-card p-5 text-sm text-gray-500">Daily project updates are for the construction crews. Ask the office to turn it on for you.</p>
      </div>
    )
  }

  const [{ data: me }, { data: jobRows }, { data: peopleRows }, { data: recentRows }] = await Promise.all([
    admin.from('profiles').select('full_name').eq('id', profile.id).single(),
    admin.from('con_jobs').select('id, site_number, job_number, work_order_number, gas_brand, scope_of_work, stage')
      .eq('company_id', profile.company_id).in('stage', DAILY_UPDATE_ACTIVE_STAGES as string[]).order('site_number').order('job_number'),
    admin.from('profiles').select('full_name').eq('company_id', profile.company_id).eq('is_active', true).order('full_name'),
    (() => {
      const q = admin.from('con_daily_updates')
        .select('id, job_id, update_number, work_date, work_description, source_refs, con_jobs(site_number, job_number)')
        .eq('company_id', profile.company_id).eq('source', 'manual').contains('source_refs', { form: 'daily_project_update' })
      return (office ? q : q.eq('submitted_by', profile.id)).order('created_at', { ascending: false }).limit(15)
    })(),
  ])

  // Two lines per job in the picker (Trae 12/16/26): site + WO#, then job #, brand, stage and scope.
  const choice = new Map(jobChoices(jobRows ?? []).map(c => [c.id, c]))
  const jobs: UpdateJob[] = (jobRows ?? []).map(j => ({ ...choice.get(j.id)!, site: j.site_number, number: j.job_number, scope: j.scope_of_work }))
  const people = [...new Set((peopleRows ?? []).map(p => (p.full_name ?? '').trim()).filter(Boolean))]
  const recent = (recentRows ?? []) as unknown as Recent[]

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto overflow-x-hidden">
      {head}
      {jobs.length === 0 ? (
        <p className="rp-card p-5 text-sm text-gray-500">No active jobs right now. A job shows up here once the office moves it to Scheduled or In Progress.</p>
      ) : (
        <DailyProjectUpdateForm jobs={jobs} me={(me?.full_name ?? '').trim()} people={people} defaultTo={DAILY_UPDATE_EMAIL_TO} startJob={startJob}
          save={saveProjectUpdate} addFile={addUpdateFile} send={emailProjectUpdate} />
      )}

      <div className="rp-card overflow-hidden mt-6">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{office ? 'Updates sent from this form' : 'My updates'}</div>
        {!recent.length ? <p className="p-4 text-sm text-gray-400">None yet.</p> : (
          <ul className="divide-y divide-gray-100">
            {recent.map(r => {
              const title = `${r.con_jobs?.site_number || r.con_jobs?.job_number || 'Job'} · ${shortDate(r.work_date)}`
              const mail = r.source_refs?.emailed_to ? `Emailed to ${r.source_refs.emailed_to}` : r.source_refs?.email_error ? 'Email did not go' : 'Not emailed'
              const inner = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-900 truncate">{title}</span>
                    <span className="block text-xs text-gray-500 truncate">{r.work_description.replace(/\s+/g, ' ').slice(0, 110)}</span>
                    <span className={`block text-xs truncate ${r.source_refs?.emailed_to ? 'text-emerald-700' : r.source_refs?.email_error ? 'text-red-600' : 'text-gray-400'}`}>{mail}</span>
                  </span>
                  {office && <span className="text-xs text-blue-600 shrink-0">Job →</span>}
                </>
              )
              return (
                <li key={r.id}>
                  {office
                    ? <Link href={`/construction/jobs/${r.job_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">{inner}</Link>
                    : <div className="flex items-center gap-3 px-4 py-3">{inner}</div>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
