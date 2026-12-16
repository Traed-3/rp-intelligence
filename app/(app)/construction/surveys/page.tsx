import { OriginBack } from '@/components/origin-back'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { surveyTitle, surveyTypeLabel, SURVEY_TYPES, SUMP_TYPES } from '@/lib/survey'
import { createSurvey } from './actions'
import { ContainmentJobFields } from '@/components/construction/containment-job-fields'
import { resolveJobSites, fullAddress } from '@/lib/containment-test-sites'
import { jobChoices } from '@/lib/job-choice'
import { BRANDS } from '@/lib/service-tickets'
import { ClipboardCheck } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import { PendingButton } from '@/components/expenses/pending-button'

export const dynamic = 'force-dynamic'
const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-card'
const lbl = 'block text-xs font-medium text-gray-600 mb-1'

export default async function SurveysPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const [{ data: surveys }, { data: jobs }, { data: me }] = await Promise.all([
    (() => { const q = admin.from('con_surveys').select('id, site_number, site_name, survey_type, survey_date, tech_name, status, job_id, updated_at').eq('company_id', profile.company_id); return (profile.ownOnly ? q.eq('created_by', profile.id) : q).order('updated_at', { ascending: false }).limit(60) })(),
    admin.from('con_jobs').select('id, site_id, site_number, job_number, gas_brand, facility_address, work_order_number, stage, scope_of_work').eq('company_id', profile.company_id).neq('stage', 'complete').order('site_number').order('job_number'),
    admin.from('profiles').select('full_name, phone, email').eq('id', profile.id).single(),
  ])
  const sites = await resolveJobSites(admin, profile.company_id, jobs ?? [])
  // Two lines per job in the picker: site + WO#, then job #, stage and scope (the outside-surveyor role gets site, job # and brand only).
  const choice = new Map(jobChoices((jobs ?? []).map(j => ({ ...j, state: sites.get(j.id)?.state ?? null })), { limited: profile.surveyOnly }).map(c => [c.id, c]))
  const jobOptions = (jobs ?? []).map(j => { const r = sites.get(j.id); const full = r ? fullAddress(r) : ''; return { ...choice.get(j.id)!, site_number: j.site_number ?? '', facility_name: r?.facility_name ?? '', address: full, city: '', zip: '', full_address: full } })
  const brands = [...new Set([...BRANDS, ...(jobs ?? []).map(j => j.gas_brand), ...(surveys ?? []).map(x => x.site_name)].filter((b): b is string => !!b && !!b.trim()))]
  const counts = new Map<string, number>()
  if (surveys?.length) {
    const { data: sumps } = await admin.from('con_survey_sumps').select('survey_id').in('survey_id', surveys.map(s => s.id))
    for (const r of sumps ?? []) counts.set(r.survey_id, (counts.get(r.survey_id) ?? 0) + 1)
  }
  const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete', sent: 'rp-stage rp-stage-scheduled' }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={ClipboardCheck} tone="gold" />ICON Fittings Survey</h1>
          <p className="text-sm text-gray-500 mt-0.5">ICON sump survey worksheets, filled on the phone, photos through the camera, PDF built here.</p>
        </div>
        {/* No link to the hydro tests here (Trae 12/9/26): the green button sent people to the wrong form. Tests are their own tile on Forms. */}
        <OriginBack construction={profile.fullAccess} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rp-card lg:col-span-2 overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">Surveys</div>
          {!surveys?.length ? <p className="p-4 text-sm text-gray-400">No surveys yet. Start one on the right.</p> : (
            <ul className="divide-y divide-gray-100">
              {surveys.map(sv => (
                <li key={sv.id}>
                  <Link href={`/construction/surveys/${sv.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                    <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[sv.status] ?? 'bg-gray-200'}`}>{sv.status}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 truncate">{surveyTitle(sv)}</span>
                      <span className="block text-xs text-gray-500">{surveyTypeLabel(sv.survey_type)} · {sv.survey_date} · {sv.tech_name ?? 'tech'} · {counts.get(sv.id) ?? 0} sump{(counts.get(sv.id) ?? 0) === 1 ? '' : 's'}</span>
                    </span>
                    <span className="text-xs text-blue-600">Open →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rp-card overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-primary text-primary-foreground">New ICON fittings survey</div>
          <form action={createSurvey} className="p-4 space-y-3">
            <div><label className={lbl}>Survey type</label><select name="survey_type" defaultValue="icon_fittings" className={inp}>{SURVEY_TYPES.map(t => <option key={t.value} value={t.value} disabled={!t.ready}>{t.label}{t.ready ? '' : ' (coming soon)'}</option>)}</select></div>
            <ContainmentJobFields jobs={jobOptions} brands={brands} inp={inp} nameField="site_name" nameLabel="Brand / name" sitePlaceholder="SU-8605" jobLabel="Job (fills site, brand and address)" emptyLabel="— no job yet, type the site —" />
            <div className="grid grid-cols-2 gap-2">
              <div><label className={lbl}>First sump type</label><select name="sump_type" defaultValue="udc" className={inp}>{SUMP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
              <div><label className={lbl}>Number / product</label><input name="sump_number" list="first-sump-num" placeholder="1/2, RUL, Vent sump" className={inp} /><datalist id="first-sump-num">{SUMP_TYPES.flatMap(t => t.numbers).map(n => <option key={n} value={n} />)}</datalist></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={lbl}>Date</label><input name="survey_date" type="date" defaultValue={new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })} className={inp} /></div>
              <div><label className={lbl}>Tech</label><input name="tech_name" defaultValue={me?.full_name ?? ''} className={inp} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={lbl}>Tech phone</label><input name="tech_phone" defaultValue={me?.phone ?? ''} className={inp} /></div>
              <div><label className={lbl}>Tech email</label><input name="tech_email" defaultValue={me?.email ?? ''} className={inp} /></div>
            </div>
            <PendingButton busy="Starting…" className="w-full rounded-lg bg-primary text-primary-foreground py-2.5 text-sm font-semibold hover:bg-primary/90 disabled:opacity-60">Start survey</PendingButton>
          </form>
        </div>
      </div>
    </div>
  )
}
