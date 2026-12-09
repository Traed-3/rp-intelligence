import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireProjectPurchases } from '@/lib/construction-guard'
import { stageMeta } from '@/lib/construction'
import { StageBadge } from '@/components/construction/badges'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'

// Purchased & Received: pick a project, see what was bought for it and what has come in (Trae, 12/9/26).
// Open to the construction roles and the construction techs. Read-only.

type JobRow = {
  id: string; site_number: string | null; job_number: string | null; work_order_number: string | null; stage: string
  scope_of_work: string | null; gas_brand: string | null; facility_address: string | null; updated_at: string | null
}
const COLS = 'id, site_number, job_number, work_order_number, stage, scope_of_work, gas_brand, facility_address, updated_at'
// Crews are on these first; then what is coming up; quotes last.
const ORDER = ['in_progress', 'return_needed', 'scheduled', 'needs_scheduled', 'material_ordering', 'on_hold', 'close_out', 'invoicing', 'permitting', 'quoting', 'survey', 'complete']

export default async function ProjectPurchasesList({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { company_id, fullAccess } = await requireProjectPurchases()
  const q = ((await searchParams).q ?? '').trim().slice(0, 60)
  const admin = createAdminClient()

  let query = admin.from('con_jobs').select(COLS).eq('company_id', company_id)
  if (q) {
    // Finished projects are found by searching; every word must be in the site, job number or work order.
    for (const w of q.split(/\s+/).filter(Boolean).slice(0, 4)) {
      const t = w.replace(/[%,()*\\]/g, '')
      if (t) query = query.or(`site_number.ilike.%${t}%,job_number.ilike.%${t}%,work_order_number.ilike.%${t}%,facility_address.ilike.%${t}%`)
    }
    query = query.order('updated_at', { ascending: false }).limit(60)
  } else {
    query = query.neq('stage', 'complete').limit(500)
  }
  const jobs = ((await query).data ?? []) as JobRow[]
  const ids = jobs.map(j => j.id)

  // How much paper is on each project: vendor invoices, packing slips and receipts emailed in, plus receipts keyed in.
  const papers = new Map<string, { n: number; slips: number }>()
  if (ids.length) {
    const [{ data: docs }, { data: exps }] = await Promise.all([
      admin.from('billing_inbox_documents').select('con_job_id, kind').eq('company_id', company_id).in('con_job_id', ids)
        .in('kind', ['vendor_invoice', 'receipt', 'packing_slip']).neq('status', 'dismissed').limit(5000),
      admin.from('expenses').select('con_job_id').eq('company_id', company_id).in('con_job_id', ids).is('source_document_id', null).limit(5000),
    ])
    const bump = (id: string | null, slip: boolean) => {
      if (!id) return
      const p = papers.get(id) ?? { n: 0, slips: 0 }
      p.n += 1; if (slip) p.slips += 1
      papers.set(id, p)
    }
    for (const d of docs ?? []) bump(d.con_job_id as string | null, d.kind === 'packing_slip')
    for (const e of exps ?? []) bump(e.con_job_id as string | null, false)
  }

  const sorted = [...jobs].sort((a, b) =>
    (q ? 0 : ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage)) || (a.site_number ?? '').localeCompare(b.site_number ?? '', undefined, { numeric: true }))
  const groups = q ? [{ stage: '', rows: sorted }] : ORDER.map(stage => ({ stage, rows: sorted.filter(j => j.stage === stage) })).filter(g => g.rows.length)

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <PageHeader
        title="Purchased & Received"
        description="Pick a project to see everything bought for it and what has come in."
        crumbs={fullAccess ? [{ label: 'Construction', href: '/construction' }, { label: 'Purchased & Received' }] : [{ label: 'Home', href: '/mobile' }, { label: 'Purchased & Received' }]}
      />

      <form className="mb-5 flex gap-2" action="/construction/received">
        <input name="q" defaultValue={q} placeholder="Site number, job number, work order or street" className="rp-input flex-1" />
        <button type="submit" className="rounded-lg bg-primary text-primary-foreground px-4 text-sm font-semibold">Search</button>
        {q && <Link href="/construction/received" className="self-center text-sm text-muted-foreground hover:text-foreground">Clear</Link>}
      </form>

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">{q ? `No project matches "${q}".` : 'No open projects.'}</p>
      ) : groups.map(g => (
        <SectionCard key={g.stage || 'found'} flush className="mb-4" title={g.stage ? `${stageMeta(g.stage).label} (${g.rows.length})` : `Found (${g.rows.length})`} hint={q ? 'Finished projects are included when you search.' : undefined}>
          <ul className="divide-y divide-hairline">
            {g.rows.map(j => {
              const p = papers.get(j.id)
              return (
                <li key={j.id}>
                  <Link href={`/construction/received/${j.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-raised">
                    <span className="min-w-0">
                      <span className="block font-semibold text-foreground truncate">
                        {j.site_number ?? j.job_number ?? '—'}
                        {j.gas_brand && <span className="ml-2 text-xs font-normal text-muted-foreground">{j.gas_brand}</span>}
                        {q && <span className="ml-2 align-middle"><StageBadge stage={j.stage} /></span>}
                      </span>
                      <span className="block text-xs text-muted-foreground truncate">{[j.work_order_number, j.scope_of_work].filter(Boolean).join(' · ') || j.job_number}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs">
                      {p ? <>
                        <span className="block font-semibold text-foreground tabular-nums">{p.n} purchase{p.n === 1 ? '' : 's'}</span>
                        {p.slips > 0 && <span className="block text-success">{p.slips} packing slip{p.slips === 1 ? '' : 's'}</span>}
                      </> : <span className="text-muted-foreground">nothing yet</span>}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </SectionCard>
      ))}
    </div>
  )
}
