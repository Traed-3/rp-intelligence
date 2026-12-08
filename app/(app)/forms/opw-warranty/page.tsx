import Link from 'next/link'
import { FileBadge } from '@/components/icons/solar'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { type OpwWarrantyRow, storeLine, fmtDate, sectionsUsed } from '@/lib/opw-warranty'
import { StartOnSite } from '@/components/forms/form-bits'
import { TitleIcon } from '@/components/ui/title-icon'
import { createWarranty } from './actions'
import { findFormSites } from '../site-search'

export const dynamic = 'force-dynamic'
const STATUS: Record<string, string> = { draft: 'rp-stage rp-stage-needs-scheduled', complete: 'rp-stage rp-stage-complete' }
const COLS = 'id, site_number, store_name, install_date, contractor_name, status, answers, tfa_count, pipe_sizes, pipe_types, fittings, fuels, pipe_date_code'
type ListRow = Pick<OpwWarrantyRow, 'id' | 'site_number' | 'store_name' | 'install_date' | 'contractor_name' | 'status' | 'answers' | 'tfa_count' | 'pipe_sizes' | 'pipe_types' | 'fittings' | 'fuels' | 'pipe_date_code'>

export default async function OpwWarrantyListPage() {
  const profile = await requireFieldSurveys()
  const admin = createAdminClient()
  // Techs see the registrations they started; the construction office roles see everyone's. The list never reads the signature images.
  const q = admin.from('opw_warranty_forms').select(COLS).eq('company_id', profile.company_id)
  const { data } = await (profile.fullAccess ? q : q.eq('created_by', profile.id)).order('install_date', { ascending: false }).order('created_at', { ascending: false }).limit(100)
  const rows = (data ?? []) as ListRow[]

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={FileBadge} tone="gold" />OPW Warranty Registration</h1>
          <p className="text-sm text-gray-500 mt-0.5">OPW&apos;s FlexWorks warranty registration for sumps, entry seals and flexible piping. Answer the sections that were part of the job, sign, and the PDF prints on OPW&apos;s own form for the close-out package.</p>
        </div>
        <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← Forms</Link>
      </div>

      <StartOnSite action={createWarranty} search={findFormSites} button="Start a registration" blankHint="Leave it blank to start without a site." />

      <div className="rp-card overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">{profile.fullAccess ? 'Registrations' : 'My registrations'}</div>
        {!rows.length ? <p className="p-4 text-sm text-gray-400">No registrations yet. Start one above.</p> : (
          <ul className="divide-y divide-gray-100">
            {rows.map(r => {
              const used = sectionsUsed({ ...r, answers: r.answers ?? {}, pipe_sizes: r.pipe_sizes ?? [], pipe_types: r.pipe_types ?? [], fittings: r.fittings ?? [], fuels: r.fuels ?? [] })
              return (
                <li key={r.id}>
                  <Link href={`/forms/opw-warranty/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                    <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS[r.status] ?? 'bg-gray-200'}`}>{r.status === 'complete' ? 'done' : 'draft'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 truncate">{storeLine(r) || '(no site yet)'} · installed {fmtDate(r.install_date)}</span>
                      <span className="block text-xs text-gray-500 truncate">{used.length ? used.join(' · ') : 'Nothing answered yet'}</span>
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
