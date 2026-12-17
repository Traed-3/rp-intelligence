import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireInventory } from '@/lib/inventory-guard'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { StatTile } from '@/components/ui/stat-tile'
import { FilterChip } from '@/components/ui/filter-chip'
import { EmptyState } from '@/components/ui/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { Boxes } from '@/components/icons/solar'
import { CsiTable, type CsiRow } from '@/components/inventory/customer-supplied-table'
import { csiSuggestions, loadCsiItems, loadCsiJobs, openJobChoices } from '@/lib/customer-supplied-data'
import {
  CSI_PATH, CSI_STATUSES, CSI_TYPES, fmtDay, isCsiType, itemTitle, matchesSearch, statusDate, statusMeta, typeLabel,
  type CsiItem, canWriteCsi, todayET,
} from '@/lib/customer-supplied'
import { findCsiSites, moveItems } from './actions'

/**
 * Customer Supplied (Trae, 12/17/26): equipment the customer owns and sends us to install, dispensers above all. Where each
 * one is (coming, at RPS, at the site, installed, returned), which site and job, its serial number and who moved it.
 */

const SHOWS = [
  { key: 'open', label: 'Not installed yet' },
  ...CSI_STATUSES.map(s => ({ key: s.key as string, label: s.label })),
  { key: 'all', label: 'All' },
]
const OPEN = new Set(['expected', 'at_rps', 'at_site'])
const ORDER = CSI_STATUSES.map(s => s.key as string)

export default async function CustomerSuppliedPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const { id: meId, company_id, role } = await requireInventory()
  const canWrite = canWriteCsi(role)
  const show = SHOWS.some(s => s.key === sp.show) ? sp.show! : 'open'
  const type = isCsiType(sp.type) ? sp.type : null
  const q = (sp.q ?? '').trim().slice(0, 80)
  const admin = createAdminClient()

  const [items, { data: me }] = await Promise.all([
    loadCsiItems(admin, company_id),
    admin.from('profiles').select('full_name, email').eq('id', meId).single(),
  ])
  const jobs = await loadCsiJobs(admin, company_id, items.map(i => i.con_job_id))
  const jobText = (i: CsiItem) => { const j = i.con_job_id ? jobs.get(i.con_job_id) : null; return j ? [j.job_number, j.work_order_number].filter(Boolean).join(' ') : '' }

  const count = (f: (i: CsiItem) => boolean) => items.filter(f).reduce((n, i) => n + i.quantity, 0)
  const disp = (i: CsiItem) => i.item_type === 'dispenser'
  const [ty, tm, td] = todayET().split('-').map(Number)
  const since90 = new Date(Date.UTC(ty, tm - 1, td - 90)).toISOString().slice(0, 10)
  const tiles = {
    atRps: count(i => i.status === 'at_rps'), atRpsDisp: count(i => i.status === 'at_rps' && disp(i)),
    expected: count(i => i.status === 'expected'), atSite: count(i => i.status === 'at_site'),
    installed90: count(i => i.status === 'installed' && (i.installed_date ?? '') >= since90),
    damaged: items.filter(i => i.condition === 'damaged' && OPEN.has(i.status)).length,
  }

  const shown = items
    .filter(i => (show === 'all' ? true : show === 'open' ? OPEN.has(i.status) : i.status === show))
    .filter(i => !type || i.item_type === type)
    .filter(i => matchesSearch(i, q, jobText(i)))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)
      || (a.site_number ?? '~').localeCompare(b.site_number ?? '~', undefined, { numeric: true })
      || (b.received_date ?? b.created_at).localeCompare(a.received_date ?? a.created_at)
      || (a.serial_number ?? '').localeCompare(b.serial_number ?? ''))
    .slice(0, 1000)

  const rows: CsiRow[] = shown.map(i => {
    const j = i.con_job_id ? jobs.get(i.con_job_id) : null
    const m = statusMeta(i.status)
    const d = statusDate(i)
    return {
      id: i.id, title: itemTitle(i), type: typeLabel(i.item_type), serial: i.serial_number, customer: i.customer,
      site: i.site_number, job: j ? { label: [j.job_number, j.work_order_number].filter(Boolean).join(' · ') || 'Job', href: `/construction/jobs/${j.id}` } : null,
      status: i.status, statusLabel: m.label, tone: m.tone, date: d ? fmtDay(d) : '',
      where: i.status === 'at_rps' ? i.storage_location : i.status === 'at_site' ? i.delivered_by : null,
      photos: i.photos.length, damaged: i.condition === 'damaged', reference: i.reference,
    }
  })

  const href = (over: Record<string, string | null>) => {
    const p = new URLSearchParams()
    const cur: Record<string, string | null> = { show: show === 'open' ? null : show, type, q: q || null, ...over }
    for (const [k, v] of Object.entries(cur)) if (v) p.set(k, v)
    const s = p.toString()
    return `${CSI_PATH}${s ? `?${s}` : ''}`
  }

  const [jobChoices, suggestions] = canWrite
    ? await Promise.all([openJobChoices(admin, company_id), csiSuggestions(admin, company_id)])
    : [[], { people: [], places: [], shippers: [] }]

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        icon={<TitleIcon icon={Boxes} tone="gold" />}
        title="Customer Supplied"
        crumbs={[{ label: 'Inventory', href: '/inventory' }, { label: 'Customer Supplied' }]}
        description="Dispensers and other equipment the customer sends us to install. Log it when it comes in, then mark it when it goes to the site and when it is set."
        actions={canWrite ? <Link href={`${CSI_PATH}/new`} className={buttonVariants({})}>Log a delivery</Link> : undefined}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile value={tiles.atRps} label={`At RPS now${tiles.atRpsDisp ? ` · ${tiles.atRpsDisp} dispenser${tiles.atRpsDisp === 1 ? '' : 's'}` : ''}`} href={href({ show: 'at_rps' })} tone={tiles.atRps ? 'warning' : undefined} />
        <StatTile value={tiles.expected} label="Coming, not here yet" href={href({ show: 'expected' })} />
        <StatTile value={tiles.atSite} label="At the site, not set yet" href={href({ show: 'at_site' })} />
        <StatTile value={tiles.installed90} label="Installed, last 90 days" href={href({ show: 'installed' })} tone={tiles.installed90 ? 'success' : undefined} />
      </div>
      {tiles.damaged > 0 && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {tiles.damaged} item{tiles.damaged === 1 ? '' : 's'} not installed yet came in damaged. Search &quot;damaged&quot; or look for the red tag.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {SHOWS.map(s => <FilterChip key={s.key} href={href({ show: s.key === 'open' ? null : s.key })} active={show === s.key}>{s.label}</FilterChip>)}
        <form action={CSI_PATH} className="flex flex-wrap items-center gap-2 ml-auto">
          {show !== 'open' && <input type="hidden" name="show" value={show} />}
          <select name="type" defaultValue={type ?? ''} className="rp-input h-9 py-0 text-sm w-auto">
            <option value="">Everything</option>
            {CSI_TYPES.map(t => <option key={t.key} value={t.key}>{t.plural}</option>)}
          </select>
          <input name="q" defaultValue={q} placeholder="Site, serial #, model, slip #…" className="rp-input h-9 text-sm w-56" />
          <button type="submit" className={buttonVariants({ variant: 'outline' })}>Show</button>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Boxes />} action={canWrite ? <Link href={`${CSI_PATH}/new`} className={buttonVariants({})}>Log a delivery</Link> : undefined}>
          {items.length === 0 ? 'Nothing logged yet. When a customer’s dispensers come in, log them here.' : q || type ? 'Nothing matches.' : 'Nothing here.'}
        </EmptyState>
      ) : (
        <CsiTable rows={rows} canWrite={canWrite} move={moveItems} findSites={findCsiSites} jobs={jobChoices} suggestions={suggestions}
          me={me?.full_name || (me?.email ?? '').split('@')[0] || ''} />
      )}
      {shown.length >= 1000 && <p className="text-xs text-muted-foreground">Showing the first 1,000. Search to narrow it.</p>}
    </div>
  )
}

export const metadata = { title: 'Customer Supplied' }
