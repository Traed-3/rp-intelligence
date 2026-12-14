import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { StatTile } from '@/components/ui/stat-tile'
import { SectionCard } from '@/components/ui/section-card'
import { FilterChip } from '@/components/ui/filter-chip'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusPill } from '@/components/ui/status-pill'
import { buttonVariants } from '@/components/ui/button'
import { ClickableRow } from '@/components/clickable-row'
import { Wrench } from '@/components/icons/solar'
import { DEFAULT_REPEAT_WINDOW_MONTHS, findRepeats } from '@/lib/asset-tools'
import { canAssignTools, truckPickerGroups } from '@/lib/truck-tools'
import { isShopOnly } from '@/lib/role-access'
import { acceptSuggestedTrucks, assignToolItem, dismissToolItem, restoreToolItem } from './actions'

/**
 * Truck Tools (Trae, 12/14/26): every tool bought for a truck, read off the receipts emailed to Construction Receipts
 * (lib/truck-tools.ts) plus the ones logged by hand on a truck's Tools & Supplies page. One running list, newest first,
 * a total per truck, and the tools whose email named no truck waiting for the office to place them.
 */

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtDate = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' })
const PERIODS = [
  { key: '30', label: '30 days', days: 30 },
  { key: '90', label: '90 days', days: 90 },
  { key: '365', label: '12 months', days: 365 },
  { key: 'all', label: 'All', days: 0 },
] as const
const LIST_CAP = 400

type Item = {
  id: string; asset_id: string | null; suggested_asset_id: string | null; type_id: string | null; item_name: string
  quantity: number; total_cost: number; purchased_on: string; vendor: string | null; receipt_url: string | null
  source_document_id: string | null; truck_source: string | null; receipt_text: string | null; submitter_name: string | null
  submitter_email: string | null; status: string; notes: string | null; created_at: string
}

const unitSort = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })

export default async function TruckToolsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const period = PERIODS.find(p => p.key === sp.period) ?? PERIODS[2]
  const truck = sp.truck && /^[0-9a-f-]{36}$/i.test(sp.truck) ? sp.truck : null
  const q = (sp.q ?? '').trim().slice(0, 80)
  const show = sp.show === 'set-aside' ? 'set-aside' : null

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user!.id).single()
  const companyId = profile!.company_id as string
  const canAssign = canAssignTools(profile!.role)
  // The shop-only role has no receipts (role lockdown); vendor cost stays, as on every truck page.
  const showReceipts = !isShopOnly(profile!.role)

  const [{ data: assetsRaw }, { data: typesRaw }] = await Promise.all([
    admin.from('assets').select('id, unit_number, name, make, model, status, is_active, assigned_profile_id, profiles:assigned_profile_id(full_name), asset_type:asset_types(name)')
      .eq('company_id', companyId),
    admin.from('asset_tool_types').select('id, repeat_window_months').eq('company_id', companyId),
  ])
  const assets = (assetsRaw ?? []).sort((a, b) => unitSort(a.unit_number, b.unit_number))
  const assetById = new Map(assets.map(a => [a.id, a]))
  const windowByType = new Map((typesRaw ?? []).map(t => [t.id, t.repeat_window_months as number]))

  // Every tool row (paged: the select stops at 1,000 rows).
  const items: Item[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('asset_tool_items')
      .select('id, asset_id, suggested_asset_id, type_id, item_name, quantity, total_cost, purchased_on, vendor, receipt_url, source_document_id, truck_source, receipt_text, submitter_name, submitter_email, status, notes, created_at')
      .eq('company_id', companyId).eq('kind', 'tool')
      .order('purchased_on', { ascending: false }).order('created_at', { ascending: false })
      .range(from, from + 999)
    for (const r of data ?? []) items.push({ ...r, quantity: Number(r.quantity), total_cost: Number(r.total_cost) } as Item)
    if (!data || data.length < 1000) break
  }

  const placed = items.filter(i => i.asset_id)
  const waiting = items.filter(i => !i.asset_id && i.status !== 'removed')
  const setAside = items.filter(i => i.truck_source === 'not_truck')
  const since = period.days ? new Date(Date.now() - period.days * 86_400_000).toISOString().slice(0, 10) : '0000-00-00'

  // Bought again inside the type's watch window, on the same truck.
  const byTruck = new Map<string, Item[]>()
  for (const it of placed) byTruck.set(it.asset_id!, [...(byTruck.get(it.asset_id!) ?? []), it])
  const repeatIds = new Set<string>()
  for (const list of byTruck.values()) {
    for (const it of list) {
      const w = (it.type_id ? windowByType.get(it.type_id) : undefined) ?? DEFAULT_REPEAT_WINDOW_MONTHS
      if (w > 0 && findRepeats(list, it, w).length > 0) repeatIds.add(it.id)
    }
  }

  const inPeriod = placed.filter(i => i.purchased_on >= since)
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (it: Item) => {
    if (!words.length) return true
    const unit = it.asset_id ? assetById.get(it.asset_id)?.unit_number ?? '' : ''
    const hay = [it.item_name, it.vendor, it.submitter_name, it.receipt_text, unit].join(' ').toLowerCase()
    return words.every(w => hay.includes(w))
  }
  const running = inPeriod.filter(i => (!truck || i.asset_id === truck) && matches(i))

  const truckRows = [...byTruck.entries()].map(([assetId, list]) => {
    const a = assetById.get(assetId)
    const p = list.filter(i => i.purchased_on >= since)
    return {
      assetId, unit: a?.unit_number ?? '?', name: [a?.make, a?.model].filter(Boolean).join(' ') || a?.name || '',
      driver: (a?.profiles as { full_name?: string } | null)?.full_name ?? null,
      count: p.length, spent: p.reduce((s, i) => s + i.total_cost, 0),
      onTruck: list.filter(i => i.status === 'on_truck').length,
      allTime: list.reduce((s, i) => s + i.total_cost, 0),
      last: list[0]?.purchased_on ?? null, repeats: list.filter(i => repeatIds.has(i.id)).length,
    }
  }).sort((a, b) => b.spent - a.spent || unitSort(a.unit, b.unit))

  const spent = inPeriod.reduce((s, i) => s + i.total_cost, 0)
  const withSuggestion = waiting.filter(i => i.suggested_asset_id).length
  const href = (over: Record<string, string | null>) => {
    const p = new URLSearchParams()
    const cur: Record<string, string | null> = { period: period.key === '365' ? null : period.key, truck, q: q || null, show, ...over }
    for (const [k, v] of Object.entries(cur)) if (v) p.set(k, v)
    const s = p.toString()
    return `/assets/tools${s ? `?${s}` : ''}`
  }
  const receiptLink = (it: Item) =>
    showReceipts && (it.receipt_url || it.source_document_id)
      ? <a href={`/assets/tools/receipt/${it.id}`} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">Receipt</a>
      : <span className="text-muted-foreground">—</span>
  // 0 on a tool read off a receipt = the receipt printed no price for that line.
  const cost = (it: Item) => (it.total_cost > 0 || !it.source_document_id ? money(it.total_cost) : <span className="text-muted-foreground" title="The receipt printed no price for this line">no price</span>)
  const who = (it: Item) => it.submitter_name ?? it.submitter_email?.split('@')[0] ?? '—'
  const truckSelect = (name: string, preset: string | null) => {
    const { trucks, other } = truckPickerGroups(assets, preset)
    return (
      <select name={name} defaultValue={preset ?? ''} required className="rp-input h-8 py-0 text-sm w-auto">
        <option value="" disabled>Truck…</option>
        <optgroup label="Trucks">{trucks.map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}</optgroup>
        {other.length > 0 && <optgroup label="Trailers, equipment, other">{other.map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}</optgroup>}
      </select>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        icon={<TitleIcon icon={Wrench} tone="gold" />}
        title="Truck Tools"
        crumbs={[{ label: 'Assets', href: '/assets' }, { label: 'Truck Tools' }]}
        description="Every tool bought for a truck. Tools on the receipts emailed to Construction Receipts are added by themselves, filed on the truck named in the email."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile value={inPeriod.length.toLocaleString()} label={`Tools bought, ${period.label.toLowerCase()}`} />
        <StatTile value={money(spent)} label={`Spent on tools, ${period.label.toLowerCase()}`} />
        <StatTile value={truckRows.filter(t => t.count > 0).length} label="Trucks that got tools" />
        <StatTile value={waiting.length} label="Need a truck" tone={waiting.length ? 'warning' : undefined} href={waiting.length ? '#needs-a-truck' : undefined} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map(p => <FilterChip key={p.key} href={href({ period: p.key === '365' ? null : p.key })} active={p.key === period.key}>{p.label}</FilterChip>)}
        <form action="/assets/tools" className="flex flex-wrap items-center gap-2 ml-auto">
          {period.key !== '365' && <input type="hidden" name="period" value={period.key} />}
          <select name="truck" defaultValue={truck ?? ''} className="rp-input h-9 py-0 text-sm w-auto">
            <option value="">Every truck</option>
            {assets.filter(a => byTruck.has(a.id)).map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}
          </select>
          <input name="q" defaultValue={q} placeholder="Search tool, store, who…" className="rp-input h-9 text-sm w-56" />
          <button type="submit" className={buttonVariants({ variant: 'outline' })}>Show</button>
        </form>
      </div>

      {waiting.length > 0 && (
        <div id="needs-a-truck">
          <SectionCard
            flush
            title={`Needs a truck (${waiting.length})`}
            hint="The email for these named no truck. The suggestion is the buyer's own truck, or the one their receipts name most."
            action={canAssign && withSuggestion > 0 ? (
              <form action={acceptSuggestedTrucks}>
                <button type="submit" className={buttonVariants({ size: 'sm' })}>Put {withSuggestion} on the suggested truck</button>
              </form>
            ) : undefined}
          >
            <DataTable>
              <thead>
                <tr><th>Date</th><th>Tool</th><th className="num">Cost</th><th>Bought by</th><th>Store</th><th>Receipt</th><th>Truck</th>{canAssign && <th />}</tr>
              </thead>
              <tbody>
                {waiting.map(it => (
                  <tr key={it.id}>
                    <td className="whitespace-nowrap">{fmtDate(it.purchased_on)}</td>
                    <td>
                      <div className="font-medium text-foreground">{it.item_name}</div>
                      {it.notes && <div className="text-xs text-muted-foreground">{it.notes}</div>}
                    </td>
                    <td className="num">{cost(it)}</td>
                    <td>{who(it)}</td>
                    <td>{it.vendor ?? '—'}</td>
                    <td>{receiptLink(it)}</td>
                    <td>
                      {canAssign ? (
                        <form action={assignToolItem.bind(null, it.id)} className="flex items-center gap-1.5">
                          {truckSelect('asset_id', it.suggested_asset_id)}
                          <button type="submit" className={buttonVariants({ size: 'sm', variant: 'outline' })}>Put on truck</button>
                        </form>
                      ) : it.suggested_asset_id ? `Maybe ${assetById.get(it.suggested_asset_id)?.unit_number ?? ''}` : '—'}
                    </td>
                    {canAssign && (
                      <td>
                        <form action={dismissToolItem.bind(null, it.id)}>
                          <button type="submit" className={buttonVariants({ size: 'sm', variant: 'ghost' })} title="A shop or job purchase, or not a tool">Not a truck tool</button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </SectionCard>
        </div>
      )}

      <SectionCard flush title="By truck" hint={`Tools and dollars ${period.days ? `in the last ${period.label.toLowerCase()}` : 'on record'}. Open a truck for its full list.`}>
        {truckRows.length === 0 ? (
          <EmptyState icon={<Wrench />}>No tools on any truck yet. They show up here as receipts are read.</EmptyState>
        ) : (
          <DataTable>
            <thead>
              <tr><th>Truck</th><th>Assigned to</th><th className="num">Tools</th><th className="num">Spent</th><th className="num">On truck now</th><th className="num">All time</th><th>Last bought</th><th /></tr>
            </thead>
            <tbody>
              {truckRows.map(t => (
                <ClickableRow key={t.assetId} href={`/assets/${t.assetId}/tools`}>
                  <td>
                    <span className="font-semibold text-foreground">{t.unit}</span>
                    {t.name && <span className="ml-2 text-xs text-muted-foreground">{t.name}</span>}
                    {t.repeats > 0 && <StatusPill tone="warning" className="ml-2">{t.repeats} bought again</StatusPill>}
                  </td>
                  <td>{t.driver ?? '—'}</td>
                  <td className="num">{t.count}</td>
                  <td className="num">{money(t.spent)}</td>
                  <td className="num">{t.onTruck}</td>
                  <td className="num">{money(t.allTime)}</td>
                  <td className="whitespace-nowrap">{t.last ? fmtDate(t.last) : '—'}</td>
                  <td className="text-right text-xs text-muted-foreground">View →</td>
                </ClickableRow>
              ))}
            </tbody>
          </DataTable>
        )}
      </SectionCard>

      <SectionCard
        flush
        title="Running list"
        hint={`Newest first${truck ? ` · ${assetById.get(truck)?.unit_number ?? ''} only` : ''}${q ? ` · "${q}"` : ''}. A new receipt shows here within about 15 minutes of being emailed in.`}
        action={(truck || q) ? <Link href={href({ truck: null, q: null })} className="text-brand hover:underline">Clear</Link> : undefined}
      >
        {running.length === 0 ? (
          <EmptyState icon={<Wrench />}>No tools match.</EmptyState>
        ) : (
          <>
            <DataTable>
              <thead>
                <tr><th>Date</th><th>Truck</th><th>Tool</th><th className="num">Qty</th><th className="num">Cost</th><th>Bought by</th><th>Store</th><th>Receipt</th></tr>
              </thead>
              <tbody>
                {running.slice(0, LIST_CAP).map(it => (
                  <tr key={it.id}>
                    <td className="whitespace-nowrap">{fmtDate(it.purchased_on)}</td>
                    <td><Link href={`/assets/${it.asset_id}/tools`} className="font-semibold text-foreground hover:underline">{assetById.get(it.asset_id!)?.unit_number ?? '?'}</Link></td>
                    <td>
                      <span className="font-medium text-foreground">{it.item_name}</span>
                      {repeatIds.has(it.id) && <StatusPill tone="warning" className="ml-2">bought again</StatusPill>}
                      {it.status !== 'on_truck' && <StatusPill tone="muted" className="ml-2">{it.status.replace('_', ' ')}</StatusPill>}
                      {!it.source_document_id && <StatusPill tone="muted" className="ml-2">logged by hand</StatusPill>}
                    </td>
                    <td className="num">{it.quantity}</td>
                    <td className="num">{cost(it)}</td>
                    <td>{who(it)}</td>
                    <td>{it.vendor ?? '—'}</td>
                    <td>{receiptLink(it)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            {running.length > LIST_CAP && (
              <p className="px-5 py-3 text-xs text-muted-foreground">Showing the newest {LIST_CAP} of {running.length}. Pick a truck or search to narrow it.</p>
            )}
          </>
        )}
      </SectionCard>

      {setAside.length > 0 && (
        show === 'set-aside' ? (
          <SectionCard flush title={`Set aside as not a truck tool (${setAside.length})`} action={<Link href={href({ show: null })} className="text-brand hover:underline">Hide</Link>}>
            <DataTable>
              <thead><tr><th>Date</th><th>Tool</th><th className="num">Cost</th><th>Bought by</th><th>Receipt</th>{canAssign && <th />}</tr></thead>
              <tbody>
                {setAside.map(it => (
                  <tr key={it.id}>
                    <td className="whitespace-nowrap">{fmtDate(it.purchased_on)}</td>
                    <td>{it.item_name}</td>
                    <td className="num">{cost(it)}</td>
                    <td>{who(it)}</td>
                    <td>{receiptLink(it)}</td>
                    {canAssign && (
                      <td>
                        <form action={restoreToolItem.bind(null, it.id)}>
                          <button type="submit" className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Put back</button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </SectionCard>
        ) : (
          <p className="text-xs text-muted-foreground">
            {setAside.length} set aside as not a truck tool. <Link href={href({ show: 'set-aside' })} className="text-brand hover:underline">Show them</Link>
          </p>
        )
      )}
    </div>
  )
}
