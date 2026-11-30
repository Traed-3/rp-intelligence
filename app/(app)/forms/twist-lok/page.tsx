import Link from 'next/link'
import { Package } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type TwistlokRow, DIMS, storeLine, fmtDate, showIn } from '@/lib/twistlok'
import { StartOnSite } from '@/components/forms/form-bits'
import { TitleIcon } from '@/components/ui/title-icon'
import { createSurvey } from './actions'
import { findFormSites } from '../site-search'

export const dynamic = 'force-dynamic'
const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete' }

export default async function TwistlokListPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  // Techs see the surveys they did; the construction office roles see everyone's.
  const q = admin.from('twistlok_surveys').select('*').eq('company_id', profile.company_id)
  const { data } = await (profile.fullAccess ? q : q.eq('created_by', profile.id)).order('survey_date', { ascending: false }).order('created_at', { ascending: false }).limit(100)
  const rows = (data ?? []) as TwistlokRow[]

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Package} tone="gold" />Twist-Lok Survey</h1>
          <p className="text-sm text-gray-500 mt-0.5">Petroleum Containment&apos;s Twist-Lok retrofit kit pre-installation survey. One survey per sump: five measurements, sump type, signature, then the PDF that goes to PCI with the purchase order.</p>
        </div>
        <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← Forms</Link>
      </div>

      <StartOnSite action={createSurvey} search={findFormSites} button="Start a survey" blankHint="Leave it blank to start without a site." />

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{profile.fullAccess ? 'Surveys' : 'My surveys'}</div>
        {!rows.length ? <p className="p-4 text-sm text-gray-400">No surveys yet. Start one above.</p> : (
          <ul className="divide-y divide-gray-100">
            {rows.map(r => (
              <li key={r.id}>
                <Link href={`/forms/twist-lok/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                  <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[r.status] ?? 'bg-gray-200'}`}>{r.status === 'complete' ? 'done' : 'draft'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-900 truncate">{storeLine(r) || '(no store yet)'}{r.sump_id ? ` · ${r.sump_id}` : ''}</span>
                    <span className="block text-xs text-gray-500 truncate">{fmtDate(r.survey_date)} · {r.survey_by ?? 'surveyor'}{DIMS.some(d => r[d.key]) ? ` · ${DIMS.filter(d => r[d.key]).map(d => `${d.letter} ${showIn(r[d.key])}`).join('  ')}` : ''}</span>
                  </span>
                  <span className="text-xs text-blue-600">Open →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
