import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { PageHeader } from '@/components/ui/page-header'
import { StatTile } from '@/components/ui/stat-tile'
import { FilterChip } from '@/components/ui/filter-chip'
import { SectionCard } from '@/components/ui/section-card'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ClickableRow } from '@/components/clickable-row'
import { nyDay } from '@/lib/time-clock'
import { loadTruckPartsReport } from '@/lib/truck-parts-data'
import {
  HOW_LABEL, ISSUE_LABEL, ISSUE_ORDER, NOBODY, RANGES, canSeeTruckParts, money, normName, normTruck, rangeFor,
  type How, type Issue, type Row,
} from '@/lib/truck-parts'

export const metadata = { title: 'Truck Parts by Person' }
export const maxDuration = 60

/** The shared table has no cell padding of its own; every page adds it (as Receipts by payment type does). */
const CELLS = 'text-left [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top'

type SP = { view?: string; person?: string; issue?: string; range?: string; from?: string; to?: string; all?: string }

const fmt = (day: string) => `${day.slice(5, 7)}/${day.slice(8, 10)}/${day.slice(2, 4)}`
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const FROM: Record<string, string> = { back: 'Back', front: 'Front', tag: 'Tag', packing_list: 'Packing list', office: 'Office' }

function chip(i: Issue) {
  return <span key={i} className={`inline-block text-[11px] rounded px-1.5 py-0.5 mr-1 mb-0.5 ${i === 'no_pn' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-800'}`}>{ISSUE_LABEL[i]}</span>
}

export default async function TruckPartsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
  if (!profile || !canSeeTruckParts(profile.role)) redirect('/reports')

  const range = rangeFor(sp.range, sp.from, sp.to, nyDay(new Date()))
  const { report } = await loadTruckPartsReport(profile.company_id, range)
  const view = sp.view === 'fix' || sp.view === 'person' ? sp.view : 'people'

  // Keep the range when moving between views.
  const keep = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams()
    if (range.key === 'custom') { if (range.from) q.set('from', range.from); if (range.to) q.set('to', range.to) }
    else if (range.key !== 'all') q.set('range', range.key)
    for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v)
    const s = q.toString()
    return `/reports/truck-parts${s ? `?${s}` : ''}`
  }
  const ticketHref = (id: string) => `/service/tickets/inbox/${id}?from=parts#parts`
  const t = report.totals

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        title="Truck Parts by Person"
        crumbs={[{ label: 'Reports', href: '/reports' }, { label: 'Truck Parts' }]}
        description="Every part written on the tickets emailed in to invoicing, counted for the tech who turned the ticket in."
        actions={
          <a href={`/api/reports/truck-parts-csv?${new URLSearchParams({ ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) })}`} className="rp-chip">
            Download every line (CSV)
          </a>
        }
      />

      <div className="flex flex-wrap items-end gap-2 mb-5">
        {RANGES.map(r => (
          <FilterChip key={r.key} href={`/reports/truck-parts?${new URLSearchParams({ ...(r.key !== 'all' ? { range: r.key } : {}), ...(view !== 'people' ? { view } : {}), ...(sp.person ? { person: sp.person } : {}) })}`} active={range.key === r.key}>
            {r.label}
          </FilterChip>
        ))}
        <form className="flex items-end gap-2 ml-2" action="/reports/truck-parts">
          {view !== 'people' && <input type="hidden" name="view" value={view} />}
          {sp.person && <input type="hidden" name="person" value={sp.person} />}
          <label className="rp-label text-xs">From<input type="date" name="from" defaultValue={range.from ?? ''} className="rp-input block mt-1" /></label>
          <label className="rp-label text-xs">To<input type="date" name="to" defaultValue={range.to ?? ''} className="rp-input block mt-1" /></label>
          <button type="submit" className="rp-chip">Show</button>
        </form>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <StatTile value={num(t.tickets)} label="Tickets turned in" />
        <StatTile value={num(t.withParts)} label="Tickets with parts" />
        <StatTile value={num(t.lines)} label="Part lines" />
        <StatTile value={money(t.value)} label={`Sell value (${num(t.priced)} of ${num(t.lines)} lines priced)`} />
        <StatTile value={num(t.problemTickets)} label="Tickets that need fixing" tone={t.problemTickets ? 'warning' : undefined} href={keep({ view: 'fix' })} />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <FilterChip href={keep({})} active={view === 'people'}>By person</FilterChip>
        <FilterChip href={keep({ view: 'fix' })} active={view === 'fix'} count={t.problemTickets}>Needs fixing</FilterChip>
        {view === 'person' && <FilterChip href={keep({ view: 'person', person: sp.person })} active>{report.people.find(p => p.key === sp.person)?.name ?? 'Person'}</FilterChip>}
      </div>

      {view === 'people' && <People report={report} keep={keep} />}
      {view === 'person' && <PersonView report={report} personKey={sp.person ?? ''} ticketHref={ticketHref} keep={keep} />}
      {view === 'fix' && <Fix report={report} issue={sp.issue} all={sp.all === '1'} ticketHref={ticketHref} keep={keep} />}

      <p className="text-xs text-muted-foreground mt-6 leading-relaxed">
        A ticket counts for the person whose own mailbox emailed it in. Tickets the office forwarded go by the truck number, then by the
        name on the ticket; a person picked on the ticket wins. A blank quantity counts as 1, and wire and pipe are in feet, so pieces
        mix feet and each. Prices are the parts list&apos;s sell price; a part that is not in the parts list is left out of the dollars.
        Handwriting can be misread: open the ticket and check the scan before acting on one line.
        {report.doubles > 0 && <> {num(report.doubles)} ticket{report.doubles === 1 ? ' was' : 's were'} sent in twice (same person, day, work order and parts; usually the tech's email and the office's forward of it) and {report.doubles === 1 ? 'is' : 'are'} counted once.</>}
        {' '}Tickets emailed in the last day that are still waiting to be read are not on the Needs fixing list yet.
      </p>
    </div>
  )
}

type Report = Awaited<ReturnType<typeof loadTruckPartsReport>>['report']
type Keep = (extra: Record<string, string | undefined>) => string

function People({ report, keep }: { report: Report; keep: Keep }) {
  if (!report.people.length) return <EmptyState>No tickets in these dates.</EmptyState>
  const how = (Object.keys(HOW_LABEL) as How[]).filter(h => report.byHow[h] > 0)
  return (
    <>
      <SectionCard title="By person" flush>
        <DataTable className={CELLS}>
          <thead>
            <tr>
              <th>Person</th><th className="text-right">Tickets</th><th className="text-right">With parts</th><th className="text-right">Part lines</th>
              <th className="text-right">Different parts</th><th className="text-right">Pieces</th><th className="text-right">Lines priced</th>
              <th className="text-right">Sell value</th><th>Trucks on tickets</th><th className="text-right">Needs fixing</th><th />
            </tr>
          </thead>
          <tbody>
            {report.people.map(p => (
              <ClickableRow key={p.key} href={keep({ view: 'person', person: p.key })}>
                <td className={p.key === NOBODY ? 'text-danger font-medium' : 'font-medium'}>{p.name}</td>
                <td className="text-right tabular-nums">{num(p.tickets)}</td>
                <td className="text-right tabular-nums">{num(p.withParts)}</td>
                <td className="text-right tabular-nums">{num(p.lines)}</td>
                <td className="text-right tabular-nums">{num(p.different)}</td>
                <td className="text-right tabular-nums">{num(p.pieces)}</td>
                <td className="text-right tabular-nums">{num(p.priced)}</td>
                <td className="text-right tabular-nums">{money(p.value)}</td>
                <td className="text-xs">{p.trucks.join(', ') || '—'}</td>
                <td className="text-right tabular-nums">{p.problems ? <span className="text-warning">{num(p.problems)}</span> : '—'}</td>
                <td className="text-xs text-muted-foreground">View →</td>
              </ClickableRow>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td>Total</td>
              <td className="text-right tabular-nums">{num(report.totals.tickets)}</td>
              <td className="text-right tabular-nums">{num(report.totals.withParts)}</td>
              <td className="text-right tabular-nums">{num(report.totals.lines)}</td>
              <td /><td className="text-right tabular-nums">{num(report.people.reduce((s, p) => s + p.pieces, 0))}</td>
              <td className="text-right tabular-nums">{num(report.totals.priced)}</td>
              <td className="text-right tabular-nums">{money(report.totals.value)}</td>
              <td /><td className="text-right tabular-nums">{num(report.totals.problemTickets)}</td><td />
            </tr>
          </tfoot>
        </DataTable>
      </SectionCard>
      <p className="text-xs text-muted-foreground mt-3">
        How each ticket&apos;s person was found: {how.map(h => `${HOW_LABEL[h]} ${num(report.byHow[h])}`).join(' · ')}.
      </p>
    </>
  )
}

function PersonView({ report, personKey, ticketHref, keep }: { report: Report; personKey: string; ticketHref: (id: string) => string; keep: Keep }) {
  const p = report.people.find(x => x.key === personKey)
  if (!p) return <EmptyState action={<Link href={keep({})} className="rp-chip">Back to everyone</Link>}>Nobody by that name has tickets in these dates.</EmptyState>
  const rows = report.rows.filter(r => (r.who.person?.key ?? NOBODY) === personKey)
  const lines = rows.flatMap(r => r.lines.map(l => ({ r, l })))
  // The parts this person used most.
  const top = new Map<string, { label: string; pn: string | null; times: number; pieces: number; value: number }>()
  for (const { l } of lines) {
    const k = l.part_id ?? (l.part_number ? `pn:${normTruck(l.part_number)}` : `d:${normName(l.description)}`)
    const e = top.get(k) ?? { label: l.cat_description ?? l.description ?? '—', pn: l.cat_part_number ?? l.part_number, times: 0, pieces: 0, value: 0 }
    e.times++; e.pieces += l.pieces; e.value += l.value ?? 0
    top.set(k, e)
  }
  const most = [...top.values()].sort((a, b) => b.times - a.times || b.pieces - a.pieces).slice(0, 15)
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatTile value={num(p.tickets)} label="Tickets turned in" />
        <StatTile value={num(p.withParts)} label="Tickets with parts" />
        <StatTile value={num(p.lines)} label="Part lines" />
        <StatTile value={money(p.value)} label={`Sell value (${num(p.priced)} lines priced)`} />
        <StatTile value={p.trucks.join(', ') || '—'} label="Trucks on tickets" />
      </div>
      {most.length > 0 && (
        <SectionCard title="Parts used most" flush>
          <DataTable className={CELLS}>
            <thead><tr><th>Part</th><th>Part #</th><th className="text-right">Tickets</th><th className="text-right">Pieces</th><th className="text-right">Sell value</th></tr></thead>
            <tbody>
              {most.map((m, i) => (
                <tr key={i}>
                  <td>{m.label}</td><td className="font-mono text-xs">{m.pn ?? '—'}</td>
                  <td className="text-right tabular-nums">{m.times}</td><td className="text-right tabular-nums">{num(m.pieces)}</td>
                  <td className="text-right tabular-nums">{m.value ? money(m.value) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </SectionCard>
      )}
      <SectionCard title={`Every part line (${num(lines.length)})`} hint="Click a line to open the ticket and its scan." flush>
        {lines.length === 0 ? <EmptyState>No parts on {p.name}&apos;s tickets in these dates.</EmptyState> : (
          <DataTable className={CELLS}>
            <thead>
              <tr><th>Date</th><th>Site</th><th>WO / job</th><th>Truck</th><th className="text-right">Qty</th><th>Part #</th><th>Description</th><th>From</th><th className="text-right">Price ea</th><th className="text-right">Value</th><th>Problem</th></tr>
            </thead>
            <tbody>
              {lines.map(({ r, l }) => (
                <ClickableRow key={`${r.doc.id}-${l.line_no}`} href={ticketHref(r.doc.id)}>
                  <td className="whitespace-nowrap">{fmt(r.day)}</td>
                  <td>{r.doc.site ?? '—'}</td>
                  <td className="font-mono text-xs">{r.doc.wo ?? '—'}</td>
                  <td>{r.doc.truck ?? '—'}</td>
                  <td className="text-right tabular-nums">{l.qty ?? <span className="text-muted-foreground">1?</span>}</td>
                  <td className="font-mono text-xs">{l.part_number ?? l.cat_part_number ?? '—'}</td>
                  <td>{l.description ?? '—'}</td>
                  <td className="text-xs">{FROM[l.source ?? ''] ?? '—'}</td>
                  <td className="text-right tabular-nums">{money(l.sell_price)}</td>
                  <td className="text-right tabular-nums">{money(l.value)}</td>
                  <td>{l.issues.map(chip)}</td>
                </ClickableRow>
              ))}
            </tbody>
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}

const SHOW = 150

function Fix({ report, issue, all, ticketHref, keep }: { report: Report; issue?: string; all: boolean; ticketHref: (id: string) => string; keep: Keep }) {
  const pick: Issue | 'needs' = (ISSUE_ORDER as string[]).includes(issue ?? '') ? (issue as Issue) : 'needs'
  const match = (r: Row) => (pick === 'needs' ? r.issues.some(i => i !== 'no_pn') : r.issues.includes(pick))
  const rows = report.rows.filter(match)
  const shown = all ? rows : rows.slice(0, SHOW)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <FilterChip href={keep({ view: 'fix' })} active={pick === 'needs'} count={report.totals.problemTickets}>Needs a look</FilterChip>
        {ISSUE_ORDER.filter(i => report.issueCounts[i] > 0).map(i => (
          <FilterChip key={i} href={keep({ view: 'fix', issue: i })} active={pick === i} count={report.issueCounts[i]}>{ISSUE_LABEL[i]}</FilterChip>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Open a ticket to fix it: the scan is on the left, the parts are under &quot;Parts used&quot;. Pick the part from the parts list to price it,
        set whose parts they are, or press &quot;Parts are right&quot; when the ticket is fine as it is. &quot;No part #&quot; (gloves, brackets, fittings
        written by name) is kept apart from Needs a look.
      </p>
      {rows.length === 0 ? <EmptyState>Nothing to fix here.</EmptyState> : (
        <SectionCard title={`${num(rows.length)} ticket${rows.length === 1 ? '' : 's'}`} flush>
          <DataTable className={CELLS}>
            <thead><tr><th>Date</th><th>Person</th><th>Site</th><th>WO / job</th><th>What is wrong</th><th>Lines to look at</th><th /></tr></thead>
            <tbody>
              {shown.map(r => {
                const bad = r.lines.filter(l => (pick === 'needs' ? l.issues.some(i => i !== 'no_pn') : l.issues.includes(pick)))
                return (
                  <ClickableRow key={r.doc.id} href={ticketHref(r.doc.id)}>
                    <td className="whitespace-nowrap">{fmt(r.day)}</td>
                    <td className={r.who.person ? '' : 'text-danger'}>{r.who.person?.name ?? 'Not identified'}{!r.who.person && r.doc.technician && <span className="block text-xs text-muted-foreground">Ticket says: {r.doc.technician}</span>}</td>
                    <td>{r.doc.site ?? '—'}</td>
                    <td className="font-mono text-xs">{r.doc.wo ?? '—'}</td>
                    <td>{r.issues.map(chip)}</td>
                    <td className="text-xs">
                      {bad.slice(0, 4).map(l => (
                        <span key={l.line_no} className="block">{l.qty ?? '?'} × {l.description || '—'}{l.part_number && <span className="font-mono text-muted-foreground"> [{l.part_number}]</span>}</span>
                      ))}
                      {bad.length > 4 && <span className="text-muted-foreground">and {bad.length - 4} more</span>}
                    </td>
                    <td className="text-xs text-muted-foreground whitespace-nowrap">Fix →</td>
                  </ClickableRow>
                )
              })}
            </tbody>
          </DataTable>
        </SectionCard>
      )}
      {!all && rows.length > SHOW && <Link href={keep({ view: 'fix', issue: pick === 'needs' ? undefined : pick, all: '1' })} className="rp-chip">Show all {num(rows.length)}</Link>}
    </div>
  )
}
