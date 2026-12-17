import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireInventory } from '@/lib/inventory-guard'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { SectionCard } from '@/components/ui/section-card'
import { StatusPill } from '@/components/ui/status-pill'
import { DataTable } from '@/components/ui/data-table'
import { ClickableRow } from '@/components/clickable-row'
import { Boxes } from '@/components/icons/solar'
import { ItemForm, MoveForm } from '@/components/inventory/customer-supplied-forms'
import { CsiDelete, CsiPhotos } from '@/components/inventory/customer-supplied-photos'
import { csiSuggestions, loadCsiItems, loadCsiJobs, openJobChoices } from '@/lib/customer-supplied-data'
import { canReadConstruction } from '@/lib/construction'
import { canDeleteCsi, canWriteCsi, CSI_COLS, CSI_PATH, CSI_STATUSES, fmtDay, itemTitle, statusMeta, typeLabel, type CsiItem, type CsiStatus } from '@/lib/customer-supplied'
import { addPhotos, deleteItem, findCsiSites, moveItems, removePhoto, updateItem } from '../actions'

const NEXT: Record<CsiStatus, CsiStatus> = { expected: 'at_rps', at_rps: 'at_site', at_site: 'installed', installed: 'installed', returned: 'at_rps' }

export default async function CustomerSuppliedItemPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>>
}) {
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const who = await requireInventory()
  const canWrite = canWriteCsi(who.role)
  const admin = createAdminClient()
  const { data: raw } = await admin.from('customer_supplied_items').select(CSI_COLS).eq('id', id).eq('company_id', who.company_id).maybeSingle()
  if (!raw) notFound()
  const item = { ...(raw as unknown as CsiItem), photos: Array.isArray(raw.photos) ? raw.photos : [] } as CsiItem

  const [{ data: events }, batch, jobMap, { data: me }] = await Promise.all([
    admin.from('customer_supplied_events').select('id, action, detail, by_name, at').eq('item_id', id).order('at', { ascending: false }).limit(100),
    item.batch_id ? loadCsiItems(admin, who.company_id, { batchId: item.batch_id }) : Promise.resolve([] as CsiItem[]),
    loadCsiJobs(admin, who.company_id, [item.con_job_id]),
    admin.from('profiles').select('full_name, email').eq('id', who.id).single(),
  ])
  const job = item.con_job_id ? jobMap.get(item.con_job_id) ?? null : null
  const [jobs, suggestions] = canWrite
    ? await Promise.all([openJobChoices(admin, who.company_id, item.con_job_id), csiSuggestions(admin, who.company_id)])
    : [[], { people: [], places: [], shippers: [] }]
  const myName = me?.full_name || (me?.email ?? '').split('@')[0] || ''
  const meta = statusMeta(item.status)
  const logged = Number(sp.logged ?? 0)
  const siteLink = item.site_number && canReadConstruction({ role: who.role }) ? `/construction/sites/${encodeURIComponent(item.site_number)}` : null

  const steps: { key: CsiStatus; label: string; date: string | null; by?: string | null; extra?: string | null }[] = [
    { key: 'expected', label: 'Expected', date: item.expected_date },
    { key: 'at_rps', label: 'Received at RPS', date: item.received_date, by: item.received_by, extra: item.storage_location ? `Kept: ${item.storage_location}` : null },
    { key: 'at_site', label: 'Delivered to the site', date: item.delivered_date, by: item.delivered_by },
    { key: 'installed', label: 'Installed', date: item.installed_date },
    { key: 'returned', label: 'Returned', date: item.returned_date },
  ]
  const fact = (label: string, value: React.ReactNode) => (
    <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm text-foreground">{value || <span className="text-muted-foreground">—</span>}</dd></div>
  )

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      <PageHeader
        icon={<TitleIcon icon={Boxes} tone="gold" />}
        title={itemTitle(item)}
        crumbs={[{ label: 'Inventory', href: '/inventory' }, { label: 'Customer Supplied', href: CSI_PATH }, { label: item.serial_number ?? typeLabel(item.item_type) }]}
        description={[typeLabel(item.item_type), item.customer, item.site_number].filter(Boolean).join(' · ')}
        actions={<StatusPill tone={meta.tone} dot>{meta.label}</StatusPill>}
      />

      {logged > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Logged {logged === 1 ? 'it' : `${logged} lines`}. Add a photo of the packing slip or serial plate below{logged > 1 ? '; the others are listed under "Logged together"' : ''}.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <SectionCard title="The item">
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {fact('Serial #', item.serial_number && <span className="font-mono">{item.serial_number}</span>)}
            {fact('Make / model', [item.manufacturer, item.model].filter(Boolean).join(' '))}
            {fact('Description', item.description)}
            {fact('Quantity', item.quantity)}
            {fact('Customer (owner)', item.customer)}
            {fact('Site #', item.site_number && (siteLink ? <Link href={siteLink} className="text-brand hover:underline">{item.site_number}</Link> : item.site_number))}
            {fact('Job', job && <Link href={`/construction/jobs/${job.id}`} className="text-brand hover:underline">{[job.job_number, job.work_order_number].filter(Boolean).join(' · ') || 'Open job'}</Link>)}
            {fact('Brought by', item.shipped_by)}
            {fact('Packing slip / BOL #', item.reference)}
            {fact('Condition', item.condition === 'damaged' ? <span className="text-danger font-medium">Damaged{item.damage_notes ? `: ${item.damage_notes}` : ''}</span> : 'Good')}
            {fact('Logged', `${fmtDay(item.created_at.slice(0, 10))}${item.created_by_name ? ` by ${item.created_by_name}` : ''}`)}
          </dl>
          {item.notes && <p className="mt-4 whitespace-pre-wrap text-sm text-foreground border-t border-hairline pt-3">{item.notes}</p>}
        </SectionCard>

        <SectionCard title="Where it has been">
          <ol className="space-y-3">
            {steps.filter(s => s.date || s.key === item.status).map(s => (
              <li key={s.key} className="flex gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${s.key === item.status ? 'bg-primary' : 'bg-gray-300'}`} />
                <div>
                  <div className="text-sm font-medium text-foreground">{s.label}{s.date ? ` · ${fmtDay(s.date)}` : ''}</div>
                  {(s.by || s.extra) && <div className="text-xs text-muted-foreground">{[s.by, s.extra].filter(Boolean).join(' · ')}</div>}
                </div>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>

      {canWrite && (
        <SectionCard title="Move it" hint={`Now: ${meta.long}.`}>
          <MoveForm key={item.status} ids={[item.id]} action={moveItems} findSites={findCsiSites} jobs={jobs} suggestions={suggestions} me={myName} initial={NEXT[item.status]} />
        </SectionCard>
      )}

      <SectionCard title={`Photos (${item.photos.length})`}>
        <CsiPhotos itemId={item.id} photos={item.photos} canWrite={canWrite} add={addPhotos.bind(null, item.id)} remove={removePhoto.bind(null, item.id)} />
      </SectionCard>

      {batch.length > 1 && (
        <SectionCard flush title={`Logged together (${batch.length})`} hint="Came in on the same delivery.">
          <DataTable>
            <thead><tr><th>Item</th><th>Serial #</th><th>Site</th><th>Where it is</th></tr></thead>
            <tbody>
              {batch.map(b => (
                <ClickableRow key={b.id} href={`${CSI_PATH}/${b.id}`} className={b.id === item.id ? 'bg-raised' : undefined}>
                  <td>{itemTitle(b)}{b.id === item.id && <span className="ml-2 text-xs text-muted-foreground">(this one)</span>}</td>
                  <td className="font-mono text-sm">{b.serial_number ?? '—'}</td>
                  <td>{b.site_number ?? '—'}</td>
                  <td><StatusPill tone={statusMeta(b.status).tone} dot>{statusMeta(b.status).label}</StatusPill></td>
                </ClickableRow>
              ))}
            </tbody>
          </DataTable>
        </SectionCard>
      )}

      {canWrite && (
        <details className="rp-card p-4" open={sp.edit === '1'}>
          <summary className="cursor-pointer font-semibold text-foreground">Change the details</summary>
          <div className="mt-4">
            <ItemForm item={item} action={updateItem.bind(null, item.id)} findSites={findCsiSites} jobs={jobs} suggestions={suggestions} />
          </div>
        </details>
      )}

      <SectionCard title="History">
        {!events?.length ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
          <ul className="space-y-2">
            {events.map(e => (
              <li key={e.id} className="text-sm">
                <span className="text-muted-foreground">{new Date(e.at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                {' · '}<span className="text-foreground">{e.detail ?? e.action}</span>
                {e.by_name && <span className="text-muted-foreground"> · {e.by_name}</span>}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {canDeleteCsi(who.role) && (
        <div className="flex justify-end"><CsiDelete remove={deleteItem.bind(null, item.id)} /></div>
      )}
      <p className="text-xs text-muted-foreground">Steps: {CSI_STATUSES.map(s => s.label).join(' → ')}.</p>
    </div>
  )
}
