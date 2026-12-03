import Link from 'next/link'
import { Fuel } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type DroptubeRow, PHOTO_SLOTS, brandLabel, storeLine, fmtDate, showIn } from '@/lib/droptube'
import { StartOnSite } from '@/components/forms/form-bits'
import { TitleIcon } from '@/components/ui/title-icon'
import { createInstall } from './actions'
import { findFormSites } from '../site-search'

export const dynamic = 'force-dynamic'
const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete' }

export default async function DroptubeListPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  // Techs see the installations they did; the construction office roles see everyone's.
  const q = admin.from('droptube_installs').select('*').eq('company_id', profile.company_id)
  const { data } = await (profile.fullAccess ? q : q.eq('created_by', profile.id)).order('install_date', { ascending: false }).order('created_at', { ascending: false }).limit(100)
  const rows = (data ?? []) as DroptubeRow[]

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Fuel} tone="gold" />Droptube Installation</h1>
          <p className="text-sm text-gray-500 mt-0.5">The droptube installation procedure, step by step: measure, tank chart, mark, assemble, verify. One per tank, with the measurements results and the photos management needs.</p>
        </div>
        <div className="flex gap-4 text-sm"><Link href="/forms/tank-charts" className="text-blue-600 hover:underline">Tank charts</Link><Link href="/forms" className="text-gray-500 hover:text-gray-700">← Forms</Link></div>
      </div>

      <StartOnSite action={createInstall} search={findFormSites} button="Start an installation" blankHint="Leave it blank to start without a site." />

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{profile.fullAccess ? 'Installations' : 'My installations'}</div>
        {!rows.length ? <p className="p-4 text-sm text-gray-400">No installations yet. Start one above.</p> : (
          <ul className="divide-y divide-gray-100">
            {rows.map(r => {
              const shots = PHOTO_SLOTS.filter(s => (r.photos ?? []).some(p => p.slot === s.key)).length
              return (
                <li key={r.id}>
                  <Link href={`/forms/droptube/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                    <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[r.status] ?? 'bg-gray-200'}`}>{r.status === 'complete' ? 'done' : 'draft'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 truncate">{storeLine(r) || '(no store yet)'}{r.tank_label ? ` · ${r.tank_label}` : ''}{r.brand ? ` · ${brandLabel(r.brand)}` : ''}</span>
                      <span className="block text-xs text-gray-500 truncate">{fmtDate(r.install_date)} · {r.installed_by ?? 'installer'}{r.dim_a ? ` · A ${showIn(r.dim_a)}` : ''}{r.dim_b ? `  B ${showIn(r.dim_b)}` : ''} · {shots} of {PHOTO_SLOTS.length} photos</span>
                    </span>
                    <span className="text-xs text-blue-600">Open →</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
