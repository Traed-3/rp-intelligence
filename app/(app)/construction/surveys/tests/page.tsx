import { OriginBack } from '@/components/origin-back'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { testTitle, ITEM_KINDS, FORMS } from '@/lib/containment-test'
import { createTest } from './actions'
import { PendingButton } from '@/components/expenses/pending-button'
import { ContainmentJobFields } from '@/components/construction/containment-job-fields'
import { resolveJobSites, fullAddress } from '@/lib/containment-test-sites'
import { jobChoices } from '@/lib/job-choice'
import { BRANDS } from '@/lib/service-tickets'
import { Droplets } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'
const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-card'
const lbl = 'block text-xs font-medium text-gray-600 mb-1'
const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete', sent: 'rp-stage rp-stage-scheduled' }

export default async function ContainmentTestsPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  const [{ data: tests }, { data: jobs }] = await Promise.all([
    (() => { const q = admin.from('con_containment_tests').select('id, site_number, facility_name, state, test_date, tester_name, status, updated_at').eq('company_id', profile.company_id); return (profile.ownOnly ? q.eq('created_by', profile.id) : q).order('updated_at', { ascending: false }).limit(80) })(),
    admin.from('con_jobs').select('id, site_id, site_number, job_number, gas_brand, facility_address, work_order_number, stage, scope_of_work').eq('company_id', profile.company_id).neq('stage', 'complete').order('site_number').order('job_number'),
  ])
  const sites = await resolveJobSites(admin, profile.company_id, jobs ?? [])
  // A site that was tested before keeps the facility name used then.
  const priorName = new Map<string, string>()
  for (const t of tests ?? []) if (t.site_number && t.facility_name && !priorName.has(t.site_number.toUpperCase())) priorName.set(t.site_number.toUpperCase(), t.facility_name)
  // Two lines per job in the picker: site + WO#, then job #, stage and scope (the outside-surveyor role gets site, job # and brand only).
  const choice = new Map(jobChoices((jobs ?? []).map(j => ({ ...j, state: sites.get(j.id)?.state ?? null })), { limited: profile.surveyOnly }).map(c => [c.id, c]))
  const jobOptions = (jobs ?? []).map(j => {
    const r = sites.get(j.id)
    const facility = priorName.get((j.site_number ?? '').toUpperCase()) ?? r?.facility_name ?? ''
    return {
      ...choice.get(j.id)!, site_number: j.site_number ?? '', facility_name: facility, address: r?.address ?? '', city: r?.city ?? '', zip: r?.zip ?? '', full_address: r ? fullAddress(r) : '',
    }
  })
  const brands = [...new Set([...BRANDS, ...(jobs ?? []).map(j => j.gas_brand), ...(tests ?? []).map(t => t.facility_name)].filter((b): b is string => !!b && !!b.trim()))]
  const results = new Map<string, { n: number; fail: boolean }>()
  if (tests?.length) {
    const { data: items } = await admin.from('con_containment_test_items').select('test_id, result').in('test_id', tests.map(t => t.id))
    for (const r of items ?? []) { const c = results.get(r.test_id) ?? { n: 0, fail: false }; c.n++; if (r.result === 'fail') c.fail = true; results.set(r.test_id, c) }
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Droplets} tone="gold" />Sump - UDC - Spill Bucket Hydro/Vacuum Test Reports</h1>
          <p className="text-sm text-gray-500 mt-0.5">Filled out at the site. The site&apos;s state picks the form: Maryland → MDE, Virginia → DEQ, West Virginia → WVDEP. Finish makes the PDF and emails it.</p>
        </div>
        <div className="flex items-center gap-3"><OriginBack formsOnly /><Link href="/construction/surveys" className="text-sm text-gray-500 hover:text-gray-700">← ICON Fittings Survey</Link></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rp-card lg:col-span-2 overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">Tests</div>
          {!tests?.length ? <p className="p-4 text-sm text-gray-400">No tests yet. Start one on the right.</p> : (
            <ul className="divide-y divide-gray-100">
              {tests.map(t => { const r = results.get(t.id); return (
                <li key={t.id}>
                  <Link href={`/construction/surveys/tests/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                    <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[t.status] ?? 'bg-gray-200'}`}>{t.status}</span>
                    <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded border border-gray-300 text-gray-700">{t.state === 'MD' ? 'MD · MDE' : `${t.state === 'XX' ? '' : t.state + ' · '}RPS`}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 truncate">{testTitle(t)}</span>
                      <span className="block text-xs text-gray-500">{t.test_date} · {t.tester_name ?? 'tech'} · {r?.n ?? 0} tested{r?.fail ? <span className="text-red-600 font-semibold"> · FAIL</span> : ''}</span>
                    </span>
                    <span className="text-xs text-blue-600">Open →</span>
                  </Link>
                </li>
              ) })}
            </ul>
          )}
        </div>

        <div className="rp-card overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-emerald-600 text-white">New test</div>
          <form action={createTest} className="p-4 space-y-3">
            <ContainmentJobFields jobs={jobOptions} brands={brands} inp={inp} jobLabel="Job (fills site, facility and address)" emptyLabel="— no job, type the site —" />
            <div><label className={lbl}>Form</label><select name="state" defaultValue="" className={inp}><option value="">Auto from the site address (Maryland → MDE, any other state → RPS)</option>{FORMS.map(s => <option key={s.value} value={s.value}>{s.label} — {s.agency} form</option>)}</select></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={lbl}>First item</label><select name="kind" defaultValue="udc" className={inp}>{ITEM_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}</select></div>
              <div><label className={lbl}>Number / product</label><input name="label" list="first-item-num" placeholder="1/2, RUL" className={inp} /><datalist id="first-item-num">{[...new Set(ITEM_KINDS.flatMap(k => k.numbers))].map(n => <option key={n} value={n} />)}</datalist></div>
            </div>
            <div><label className={lbl}>Test date</label><input name="test_date" type="date" defaultValue={new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })} className={inp} /></div>
            <PendingButton busy="Starting…" className="w-full rounded-lg bg-emerald-600 text-white py-2.5 text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">Start test</PendingButton>
          </form>
        </div>
      </div>
    </div>
  )
}
