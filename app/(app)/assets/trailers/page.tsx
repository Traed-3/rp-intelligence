import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { StatTile } from '@/components/ui/stat-tile'
import { SectionCard } from '@/components/ui/section-card'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusPill, type Tone } from '@/components/ui/status-pill'
import { buttonVariants } from '@/components/ui/button'
import { ClickableRow } from '@/components/clickable-row'
import { Truck } from '@/components/icons/solar'
import { roleMayVisit } from '@/lib/role-access'
import { canEditLog, LONG_OUT_DAYS, unitState, type MoveRow, type UnitState } from '@/lib/equipment-log'
import { loadBoardAssets, loadMoves, splitAssets, type BoardAsset } from '@/lib/equipment-log-data'
import { nyDay, nyTime24 } from '@/lib/time-clock'
import { dismissMove, fixMove, markIn } from './actions'

export const dynamic = 'force-dynamic'

/**
 * Trailers & Equipment (Trae, 12/17/26): who took each trailer and machine, with which truck, to which job, and when.
 * Read from the Trailer Log emails (etrailerlog@gmail.com, lib/equipment-log-sync.ts) and from Check out / Check in here.
 */

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', year: '2-digit' })
const when = (iso: string, today: string) => (nyDay(iso) === today ? `Today ${nyTime24(iso)}` : day(iso))
const first = (name: string | null | undefined) => name?.trim() || 'Unknown'
const what = (a: BoardAsset) => a.name?.trim() || (a.email_aliases ?? []).find(x => /[a-z]{3}/i.test(x) && !/^\d+$/.test(x)) || null

function statusPill(s: UnitState, today: string): { tone: Tone; text: string } {
  if (s.status === 'out' && s.last) {
    if (nyDay(s.last.happened_at) === today) return { tone: 'info', text: 'Out today' }
    if ((s.daysOut ?? 0) >= LONG_OUT_DAYS) return { tone: 'warning', text: `Out ${s.daysOut} days` }
    return { tone: 'neutral', text: 'Out' }
  }
  if (s.status === 'in') return { tone: 'success', text: 'In' }
  return { tone: 'neutral', text: 'No record' }
}

export default async function TrailersPage({ searchParams }: { searchParams: Promise<{ done?: string; units?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user!.id).single()
  if (!profile || !roleMayVisit(profile.role, '/assets/trailers')) redirect('/dashboard')
  const companyId = profile.company_id as string
  const office = canEditLog(profile.role)

  const [assets, moves] = await Promise.all([loadBoardAssets(admin, companyId), loadMoves(admin, companyId, { sinceDays: 180 })])
  const assetById = new Map(assets.map(a => [a.id, a]))
  const { trailers, machines, trucks } = splitAssets(assets)
  const unitOf = (id: string | null) => (id ? assetById.get(id)?.unit_number ?? null : null)
  const today = nyDay(new Date())

  const byAsset = new Map<string, MoveRow[]>()
  for (const m of moves) if (m.asset_id) byAsset.set(m.asset_id, [...(byAsset.get(m.asset_id) ?? []), m])
  const tracked = [...trailers, ...machines].map(a => ({ a, s: unitState(byAsset.get(a.id) ?? []) }))
  const outToday = tracked.filter(t => t.s.status === 'out' && t.s.last && nyDay(t.s.last.happened_at) === today)
  const outNow = tracked.filter(t => t.s.status === 'out')
  const longOut = outNow.filter(t => (t.s.daysOut ?? 0) >= LONG_OUT_DAYS)
  const review = moves.filter(m => m.review && !m.dismissed_at)
  const truckIds = new Set(trucks.map(t => t.id))
  const ptis = moves.filter(m => m.kind === 'pti' && m.asset_id && truckIds.has(m.asset_id) && !m.dismissed_at && nyDay(m.happened_at) === today)

  const emailLink = (m: MoveRow) => office && m.mailbox_id && m.gmail_id
    ? <a href={`/rpmail?open=${m.mailbox_id}.${m.gmail_id}`} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">Email</a>
    : null
  const howLogged = (m: MoveRow) => (m.source === 'email' ? 'Email' : m.source === 'office' ? 'Office' : 'App')
  const done = sp.done === 'in' || sp.done === 'out' ? `${sp.done === 'out' ? 'Checked out' : 'Checked in'} ${(sp.units ?? '').split(',').filter(Boolean).join(', ')}.` : null
  const unitSelect = (preset: string | null) => (
    <select name="asset_id" defaultValue={preset ?? ''} required className="rp-input h-8 w-auto py-0 text-sm">
      <option value="" disabled>Unit…</option>
      <optgroup label="Trailers">{trailers.map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}</optgroup>
      <optgroup label="Machines">{machines.map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}</optgroup>
      <optgroup label="Trucks">{trucks.map(a => <option key={a.id} value={a.id}>{a.unit_number}</option>)}</optgroup>
    </select>
  )

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        icon={<TitleIcon icon={Truck} tone="gold" />}
        title="Trailers & Equipment"
        crumbs={[{ label: 'Assets', href: '/assets' }, { label: 'Trailers & Equipment' }]}
        description="Who took each trailer and machine, with which truck, to which job. Filled in from the PTI emails to the Trailer Log (etrailerlog@gmail.com) and from Check out / Check in."
        actions={<>
          <Link href="/assets/trailers/check" className={buttonVariants({ size: 'lg' })}>Check out</Link>
          <Link href="/assets/trailers/check?kind=in" className={buttonVariants({ variant: 'outline', size: 'lg' })}>Check in</Link>
        </>}
      />
      {done && <p className="rp-card px-4 py-3 text-sm font-semibold text-success">{done}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile value={outToday.length} label="Taken out today" href={outToday.length ? '#today' : undefined} />
        <StatTile value={outNow.length} label="Out, not checked back in" />
        <StatTile value={longOut.length} label={`Out ${LONG_OUT_DAYS}+ days`} tone={longOut.length ? 'warning' : undefined} />
        <StatTile value={review.length} label="Need a look" tone={review.length ? 'warning' : undefined} href={review.length ? '#review' : undefined} />
      </div>

      <div id="today">
        <SectionCard flush title={`Out today (${outToday.length})`} hint="Signed out today and not back in. Also shown on On the Clock and the Crew Board.">
          {outToday.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing signed out yet today.</p> : (
            <DataTable>
              <thead><tr><th>Unit</th><th>Who</th><th>Truck</th><th>Job</th><th>Time</th><th>How</th>{office && <th />}</tr></thead>
              <tbody>
                {outToday.map(({ a, s }) => (
                  <ClickableRow key={a.id} href={`/assets/trailers/${a.id}`}>
                    <td><span className="font-semibold text-foreground">{a.unit_number}</span>{what(a) && <div className="text-xs text-muted-foreground">{what(a)}</div>}</td>
                    <td>{first(s.last!.person_name)}</td>
                    <td>{unitOf(s.last!.with_asset_id) ?? '—'}</td>
                    <td>{s.last!.site ?? '—'}</td>
                    <td className="whitespace-nowrap">{nyTime24(s.last!.happened_at)}</td>
                    <td>{emailLink(s.last!) ?? howLogged(s.last!)}</td>
                    {office && <td className="text-right"><form action={markIn.bind(null, a.id)}><button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Back in</button></form></td>}
                  </ClickableRow>
                ))}
              </tbody>
            </DataTable>
          )}
        </SectionCard>
      </div>

      <SectionCard flush title="Every trailer and machine" hint="The last time each one was signed out or back in. Open one for its history.">
        <DataTable>
          <thead><tr><th>Unit</th><th>Status</th><th>Last taken by</th><th>Truck</th><th>Job</th><th>When</th><th>Last PTI</th>{office && <th />}</tr></thead>
          <tbody>
            {tracked.map(({ a, s }) => {
              const p = statusPill(s, today)
              const last = s.last
              return (
                <ClickableRow key={a.id} href={`/assets/trailers/${a.id}`}>
                  <td><span className="font-semibold text-foreground">{a.unit_number}</span>{what(a) && <div className="text-xs text-muted-foreground">{what(a)}</div>}</td>
                  <td><StatusPill tone={p.tone} dot>{p.text}</StatusPill></td>
                  <td>{last ? first(last.person_name) : '—'}</td>
                  <td>{last ? unitOf(last.with_asset_id) ?? '—' : '—'}</td>
                  <td>{last?.site ?? '—'}</td>
                  <td className="whitespace-nowrap">{last ? when(last.happened_at, today) : '—'}</td>
                  <td className="whitespace-nowrap">{s.lastPti ? when(s.lastPti.happened_at, today) : '—'}</td>
                  {office && <td className="text-right">{s.status === 'out' && <form action={markIn.bind(null, a.id)}><button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Back in</button></form>}</td>}
                </ClickableRow>
              )
            })}
          </tbody>
        </DataTable>
      </SectionCard>

      {review.length > 0 && (
        <div id="review">
          <SectionCard flush title={`Need a look (${review.length})`} hint={office ? 'Emails the reader could not place. Pick the unit and press Fix, or set it aside.' : 'Emails the reader could not place. The office fixes these.'}>
            <DataTable>
              <thead><tr><th>Date</th><th>From</th><th>Subject</th><th>Problem</th>{office && <th>Fix</th>}</tr></thead>
              <tbody>
                {review.slice(0, 200).map(m => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{when(m.happened_at, today)}</td>
                    <td>{first(m.person_name)}</td>
                    <td><span className="text-foreground">{m.subject ?? '—'}</span> {emailLink(m)}</td>
                    <td className="text-xs text-warning">{m.review}</td>
                    {office && (
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <form action={fixMove.bind(null, m.id)} className="flex flex-wrap items-center gap-2">
                            {unitSelect(null)}
                            <select name="kind" defaultValue={m.kind} className="rp-input h-8 w-auto py-0 text-sm">
                              <option value="out">Out</option><option value="in">In</option><option value="pti">PTI</option><option value="note">Note</option>
                            </select>
                            <button type="submit" className={buttonVariants({ size: 'sm' })}>Fix</button>
                          </form>
                          <form action={dismissMove.bind(null, m.id)}><button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Set aside</button></form>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </SectionCard>
        </div>
      )}

      <SectionCard flush title={`Truck PTIs today (${ptis.length})`} hint="Each truck's pre-trip inspection emailed to the Trailer Log this morning.">
        {ptis.length === 0 ? <div className="p-5"><EmptyState>No truck PTIs yet today.</EmptyState></div> : (
          <DataTable>
            <thead><tr><th>Truck</th><th>Who</th><th>Time</th><th>Pulling</th><th>Job</th><th>Photo</th></tr></thead>
            <tbody>
              {ptis.map(m => {
                const pulling = moves.filter(x => x.with_asset_id === m.asset_id && x.gmail_id && x.gmail_id === m.gmail_id).map(x => unitOf(x.asset_id) ?? x.unit_text).filter(Boolean)
                return (
                  <ClickableRow key={m.id} href={`/assets/trailers/${m.asset_id}`}>
                    <td className="font-semibold text-foreground">{unitOf(m.asset_id)}</td>
                    <td>{first(m.person_name)}</td>
                    <td className="whitespace-nowrap">{nyTime24(m.happened_at)}</td>
                    <td>{pulling.join(', ') || '—'}</td>
                    <td>{m.site ?? '—'}</td>
                    <td>{m.has_att ? 'Yes' : '—'}{emailLink(m) && <> · {emailLink(m)}</>}</td>
                  </ClickableRow>
                )
              })}
            </tbody>
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}
