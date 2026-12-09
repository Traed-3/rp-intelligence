import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireProjectPurchases } from '@/lib/construction-guard'
import { loadJobCosts, type Purchase } from '@/lib/job-costs'
import { PurchaseRow } from '@/components/construction/job-costs-view'
import { StageBadge } from '@/components/construction/badges'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'

// One project's purchases, split by where they stand (Trae, 12/9/26):
//   Received         a packing slip came in for it (with the day), or it was typed in as received
//   Bought in hand   a store receipt: the crew walked out with it
//   Not in yet       a vendor invoice or order with no packing slip yet
// Each purchase shows its own vendor, price and lines. There is no job total on this page: techs do not see those.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function bucket(p: Purchase): 'received' | 'bought' | 'waiting' | 'needed' {
  if (p.received) return 'received'
  if (p.source === 'manual') return p.amount == null ? 'needed' : 'waiting'
  if (p.source === 'vendor_invoice') return 'waiting'
  return 'bought'
}

export default async function ProjectPurchases({ params }: { params: Promise<{ id: string }> }) {
  const { company_id, fullAccess } = await requireProjectPurchases()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const admin = createAdminClient()
  const { data: job } = await admin.from('con_jobs')
    .select('id, site_number, job_number, work_order_number, po_number, stage, status_detail, scope_of_work, gas_brand, facility_address, con_customers(name)')
    .eq('company_id', company_id).eq('id', id).maybeSingle()
  if (!job) notFound()

  const costs = await loadJobCosts(admin, company_id, {
    id: job.id, site_number: job.site_number, po_number: job.po_number, gas_brand: job.gas_brand,
    customer: (job as { con_customers?: { name?: string | null } | null }).con_customers?.name ?? null,
  })
  const all = costs.purchases
  const by = (b: ReturnType<typeof bucket>) => all.filter(p => bucket(p) === b)
  const received = by('received').sort((a, b) => (b.receivedOn ?? b.date ?? '').localeCompare(a.receivedOn ?? a.date ?? ''))
  const waiting = by('waiting'), bought = by('bought'), needed = by('needed')

  // Other projects at this site, so nothing looks missing when a site runs two jobs.
  const { data: others } = job.site_number
    ? await admin.from('con_jobs').select('id, job_number, stage').eq('company_id', company_id).eq('site_number', job.site_number).neq('id', job.id).order('created_at', { ascending: false }).limit(8)
    : { data: [] as { id: string; job_number: string | null; stage: string }[] }

  const section = (title: string, hint: string, rows: Purchase[], empty?: string) => (rows.length > 0 || empty) && (
    <SectionCard flush className="mb-4" title={`${title} (${rows.length})`} hint={hint}>
      {rows.length === 0
        ? <p className="px-5 py-5 text-sm text-muted-foreground">{empty}</p>
        : <ul className="divide-y divide-hairline">{rows.map(p => <PurchaseRow key={p.key} p={p} showLabel={p.group === 'other'} noLinks={!fullAccess} />)}</ul>}
    </SectionCard>
  )

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <PageHeader
        title={<>{job.site_number ?? job.job_number}{job.gas_brand ? <span className="ml-2 text-base font-normal text-muted-foreground">{job.gas_brand}</span> : null}</>}
        description={[job.work_order_number, job.facility_address].filter(Boolean).join(' · ') || undefined}
        crumbs={[{ label: 'Purchased & Received', href: '/construction/received' }, { label: job.job_number ?? job.site_number ?? 'Project' }]}
        actions={fullAccess ? <Link href={`/construction/jobs/${job.id}?tab=materials`} className="text-sm text-info hover:underline">Open the job →</Link> : undefined}
      />

      <div className="rp-card px-5 py-4 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <StageBadge stage={job.stage} />
          {job.status_detail && <span className="text-sm text-muted-foreground">{job.status_detail}</span>}
        </div>
        {job.scope_of_work && <p className="text-sm text-foreground mt-2 whitespace-pre-line">{job.scope_of_work}</p>}
        <p className="text-xs text-muted-foreground mt-3">
          {all.length === 0 ? 'Nothing has been bought or received for this project yet.'
            : `${all.length} purchase${all.length === 1 ? '' : 's'}: ${received.length} received, ${bought.length} bought in hand, ${waiting.length + needed.length} not in yet.`}
        </p>
      </div>

      {section('Not in yet', 'Ordered or billed by the vendor, and no packing slip has come in for it.', waiting)}
      {section('Still needed', 'Typed in on the job as needed; not ordered yet.', needed)}
      {section('Received', 'A packing slip came in for these. The date is the day it arrived.', received, all.length ? 'No packing slip has come in for this project yet.' : undefined)}
      {section('Bought in hand', 'Store receipts and other purchases the crew turned in.', bought)}

      {costs.unpricedOrders > 0 && (
        <p className="text-xs text-muted-foreground px-1 mb-3">
          {costs.unpricedOrders} packing slip{costs.unpricedOrders === 1 ? ' has' : 's have'} no invoice with a price yet, so {costs.unpricedOrders === 1 ? 'it shows' : 'they show'} &quot;no total yet&quot;.
        </p>
      )}
      {(others ?? []).length > 0 && (
        <p className="text-xs text-muted-foreground px-1">
          Other projects at this site:{' '}
          {(others ?? []).map((o, i) => (
            <span key={o.id}>{i > 0 && ', '}<Link href={`/construction/received/${o.id}`} className="text-info hover:underline">{o.job_number ?? 'project'}</Link></span>
          ))}. A purchase goes to the project that was open on its date.
        </p>
      )}
    </div>
  )
}
