import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { SectionCard } from '@/components/ui/section-card'
import { DataTable } from '@/components/ui/data-table'
import { StatusPill, type Tone } from '@/components/ui/status-pill'
import { buttonVariants } from '@/components/ui/button'
import { Truck } from '@/components/icons/solar'
import { roleMayVisit } from '@/lib/role-access'
import { canEditLog, isTracked, kindLabel, unitState, type MoveKind } from '@/lib/equipment-log'
import { loadBoardAssets, loadMoves } from '@/lib/equipment-log-data'
import { nyDateLabel, nyTime24 } from '@/lib/time-clock'
import { dismissMove, markIn, restoreMove } from '../actions'

export const dynamic = 'force-dynamic'

const KIND_TONE: Record<MoveKind, Tone> = { out: 'info', in: 'success', pti: 'neutral', note: 'neutral' }

/** One trailer, machine or truck in the Trailer Log: every time it went out, came back, or had a PTI. */
export default async function TrailerHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user!.id).single()
  if (!profile || !roleMayVisit(profile.role, '/assets/trailers')) redirect('/dashboard')
  const companyId = profile.company_id as string
  const office = canEditLog(profile.role)

  const assets = await loadBoardAssets(admin, companyId)
  const asset = assets.find(a => a.id === id)
  if (!asset) notFound()
  const unitOf = new Map(assets.map(a => [a.id, a.unit_number]))
  const moves = await loadMoves(admin, companyId, { assetId: id, limit: 1000 })
  const own = moves.filter(m => m.asset_id === id)
  const s = unitState(own)
  const tracked = isTracked(asset)

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <PageHeader
        icon={<TitleIcon icon={Truck} tone="gold" />}
        title={`${asset.unit_number} — Trailer Log`}
        crumbs={[{ label: 'Assets', href: '/assets' }, { label: 'Trailers & Equipment', href: '/assets/trailers' }, { label: asset.unit_number }]}
        description={tracked
          ? s.status === 'out' && s.last ? `Out with ${s.last.person_name ?? 'someone'} since ${nyDateLabel(s.last.happened_at)}${s.last.site ? `, job ${s.last.site}` : ''}.` : s.status === 'in' ? 'Checked back in.' : 'No check out on file yet.'
          : 'A truck: its PTIs and the trailers and machines it pulled.'}
        actions={<>
          {tracked && <Link href={`/assets/trailers/check?unit=${id}`} className={buttonVariants()}>Check out</Link>}
          {tracked && <Link href={`/assets/trailers/check?kind=in&unit=${id}`} className={buttonVariants({ variant: 'outline' })}>Check in</Link>}
          {office && tracked && s.status === 'out' && <form action={markIn.bind(null, id)}><button type="submit" className={buttonVariants({ variant: 'outline' })}>Mark back in</button></form>}
          <Link href={`/assets/${id}`} className="rp-chip">Asset page</Link>
        </>}
      />

      <SectionCard flush title={`History (${moves.length})`} hint="Newest first. Rows set aside are struck through and do not count.">
        {moves.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing in the Trailer Log for {asset.unit_number} yet.</p> : (
          <DataTable>
            <thead><tr><th>When</th><th>What</th><th>Who</th><th>{tracked ? 'Truck' : 'Pulling'}</th><th>Job</th><th>From</th>{office && <th />}</tr></thead>
            <tbody>
              {moves.map(m => {
                const mine = m.asset_id === id
                const kind = m.kind
                const other = mine ? (m.with_asset_id ? unitOf.get(m.with_asset_id) : null) : (m.asset_id ? unitOf.get(m.asset_id) : m.unit_text)
                return (
                  <tr key={m.id} className={m.dismissed_at ? 'line-through opacity-60' : undefined}>
                    <td className="whitespace-nowrap">{nyDateLabel(m.happened_at, { year: true })} {nyTime24(m.happened_at)}</td>
                    <td><StatusPill tone={KIND_TONE[kind]}>{mine ? kindLabel(kind) : `Pulled (${kindLabel(kind).toLowerCase()})`}</StatusPill></td>
                    <td>{m.person_name ?? '—'}</td>
                    <td>{other ?? '—'}</td>
                    <td>{m.site ?? '—'}</td>
                    <td className="max-w-xs">
                      <div className="truncate">{m.source === 'email' ? m.subject ?? 'Email' : m.source === 'office' ? 'Office' : 'App'}</div>
                      {m.note && <div className="text-xs text-muted-foreground">{m.note}</div>}
                      {m.review && !m.dismissed_at && <div className="text-xs text-warning">{m.review}</div>}
                      {office && m.mailbox_id && m.gmail_id && <a href={`/rpmail?open=${m.mailbox_id}.${m.gmail_id}`} target="_blank" rel="noopener noreferrer" className="text-xs text-brand hover:underline">Open the email</a>}
                    </td>
                    {office && (
                      <td className="text-right">
                        {m.dismissed_at
                          ? <form action={restoreMove.bind(null, m.id)}><button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Put back</button></form>
                          : <form action={dismissMove.bind(null, m.id)}><button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Set aside</button></form>}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}
