import Link from 'next/link'
import { HardHat } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type JsaRow, storeLine, fmtDate, workLine } from '@/lib/jsa'
import { StartOnSite } from '@/components/forms/form-bits'
import { TitleIcon } from '@/components/ui/title-icon'
import { createJsa } from './actions'
import { findFormSites } from '../site-search'

export const dynamic = 'force-dynamic'
const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete' }

export default async function JsaListPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  // Techs see the JSAs they started; the construction office roles see everyone's. The list reads crew_count, never the signature images.
  const q = admin.from('jsa_forms').select('id, site_number, store_name, jsa_date, prepared_by, templates, status, crew_count').eq('company_id', profile.company_id)
  const { data } = await (profile.fullAccess ? q : q.eq('created_by', profile.id)).order('jsa_date', { ascending: false }).order('created_at', { ascending: false }).limit(100)
  const rows = (data ?? []) as (Pick<JsaRow, 'id' | 'site_number' | 'store_name' | 'jsa_date' | 'prepared_by' | 'templates' | 'status'> & { crew_count: number | null })[]
  const work = (r: { templates: string[] | null }) => workLine({ sheets: [], templates: r.templates ?? [] })

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={HardHat} tone="gold" />JSA: Job Safety Analysis</h1>
          <p className="text-sm text-gray-500 mt-0.5">One per site per day, before work starts. Pick the JSA sheets that match today&apos;s work, go over the hazards and controls with the crew, and everyone signs on the phone.</p>
        </div>
        <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← Forms</Link>
      </div>

      <StartOnSite action={createJsa} search={findFormSites} button="Start today's JSA" blankHint="Leave it blank to start without a site." />

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{profile.fullAccess ? 'JSAs' : 'My JSAs'}</div>
        {!rows.length ? <p className="p-4 text-sm text-gray-400">No JSAs yet. Start one above.</p> : (
          <ul className="divide-y divide-gray-100">
            {rows.map(r => (
              <li key={r.id}>
                <Link href={`/forms/jsa/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                  <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[r.status] ?? 'bg-gray-200'}`}>{r.status === 'complete' ? 'done' : 'draft'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-900 truncate">{storeLine(r) || '(no site yet)'} · {fmtDate(r.jsa_date)}</span>
                    <span className="block text-xs text-gray-500 truncate">{r.prepared_by ?? 'crew lead'} · {r.crew_count ?? 0} signed{work(r) ? ` · ${work(r)}` : ''}</span>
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
