import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { StatusPill } from '@/components/ui/status-pill'
import { buttonVariants } from '@/components/ui/button'
import { AutoRefresh } from '@/components/time/auto-refresh'
import { ClockSyncNow } from '@/components/time/clock-sync-now'
import { addDaysTo, hoursSince, hoursText, canSeeClockBoard, isTimeManager, nyDateLabel, nyDay, nyRange, nyTime } from '@/lib/time-clock'
import { baseOf, buildBoard, doingOf, homeOf, isMoving, type BoardEntry } from '@/lib/clock-board'

export const dynamic = 'force-dynamic'

type Raw = {
  id: string; profile_id: string; clock_in: string; clock_out: string | null; total_minutes: number | null; notes: string | null
  store_number: string | null; needs_review: boolean; con_job_id: string | null
  profiles: { full_name: string | null; role: string | null } | null; con_jobs: { site_number: string | null } | null
}
const COLS = 'id, profile_id, clock_in, clock_out, total_minutes, notes, store_number, needs_review, con_job_id, profiles!time_clock_entries_profile_id_fkey(full_name, role), con_jobs(site_number)'

function Stat({ n, label, tone }: { n: number; label: string; tone: 'success' | 'neutral' | 'warning' }) {
  return (
    <div className="rp-card flex items-center gap-3 px-5 py-4">
      <span className="text-3xl font-bold tabular-nums text-foreground">{n}</span>
      <StatusPill tone={tone} dot>{label}</StatusPill>
    </div>
  )
}

export default async function ClockBoardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user!.id).single()
  if (!profile || !canSeeClockBoard(profile.role)) redirect('/dashboard')

  const now = new Date(), today = nyDay(now)
  const day = nyRange(today, today), lately = nyRange(addDaysTo(today, -14), addDaysTo(today, -1))
  const base = () => admin.from('time_clock_entries').select(COLS).eq('company_id', profile.company_id)
  const [{ data: todays }, { data: stillOpen }, { data: recent }] = await Promise.all([
    base().gte('clock_in', day.from).lt('clock_in', day.before).order('clock_in').limit(500),
    base().is('clock_out', null).lt('clock_in', day.from).order('clock_in').limit(100),
    admin.from('time_clock_entries').select('profile_id, profiles!time_clock_entries_profile_id_fkey(full_name, is_active)')
      .eq('company_id', profile.company_id).gte('clock_in', lately.from).lt('clock_in', lately.before).limit(3000),
  ])
  const rows: BoardEntry[] = ([...(stillOpen ?? []), ...(todays ?? [])] as unknown as Raw[]).map(r => ({
    id: r.id, profile_id: r.profile_id, name: r.profiles?.full_name ?? 'Unknown', clock_in: r.clock_in, clock_out: r.clock_out, total_minutes: r.total_minutes,
    notes: r.notes, store_number: r.store_number, job_site: r.con_jobs?.site_number ?? null, job_id: r.con_job_id, needs_review: r.needs_review,
    home: homeOf(r.profiles?.role), base: baseOf(r.profiles?.role),
  }))
  const regulars = new Map<string, string>()
  for (const r of (recent ?? []) as unknown as { profile_id: string; profiles: { full_name: string | null; is_active: boolean | null } | null }[]) {
    if (r.profiles?.is_active !== false) regulars.set(r.profile_id, r.profiles?.full_name ?? 'Unknown')
  }
  const board = buildBoard(rows, [...regulars].map(([profile_id, name]) => ({ profile_id, name })), now)
  const onCount = board.on.reduce((n, g) => n + g.people.length, 0)


  return (
    <div className="p-6 max-w-6xl mx-auto">
      <AutoRefresh seconds={60} />
      <PageHeader
        title="On the Clock"
        description={`Who is clocked in right now, where they are, and the last thing they logged. ${nyDateLabel(now)}, as of ${nyTime(now)}; refreshes every minute.`}
        crumbs={[{ label: 'Time Entries', href: '/time' }, { label: 'On the Clock' }]}
        actions={<>
          <ClockSyncNow />
          {isTimeManager(profile.role) && <Link href="/time/approvals" className={buttonVariants({ variant: 'outline' })}>Fix &amp; Approve</Link>}
        </>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat n={onCount} label="On the clock" tone="success" />
        <Stat n={board.out.length} label="Clocked out today" tone="neutral" />
        <Stat n={board.absent.length} label="Not in today" tone="warning" />
      </div>

      {onCount === 0 && <p className="rp-card mb-8 px-5 py-6 text-sm text-muted-foreground">Nobody is on the clock right now.</p>}

      {board.on.map(g => (
        <section key={g.place} className="mb-6">
          <h2 className="rp-card-title mb-2">{g.place} ({g.people.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.people.map(e => {
              const d = doingOf(e.notes), hrs = hoursSince(e.clock_in), long = hrs >= 12, old = nyDay(e.clock_in) !== today
              return (
                <div key={e.id} className="rp-card px-5 py-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-foreground">{e.name}</p>
                    <StatusPill tone={long ? 'danger' : 'success'} dot>{hrs.toFixed(1)} h</StatusPill>
                  </div>
                  <p className="text-sm text-muted-foreground">In at {nyTime(e.clock_in)}{old ? `, ${nyDateLabel(e.clock_in)}` : ''}</p>
                  {d ? (
                    <p className="mt-2 text-sm text-foreground">
                      {isMoving(e.notes) && <StatusPill tone="info" className="mr-2">On the way</StatusPill>}
                      {d.text}
                      {d.at && <span className="ml-2 whitespace-nowrap text-xs text-muted-foreground">{d.at}</span>}
                    </p>
                  ) : <p className="mt-2 text-sm text-muted-foreground">Nothing logged since clocking in.</p>}
                  {e.job_id && <Link href={`/construction/jobs/${e.job_id}`} className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">Open the job</Link>}
                </div>
              )
            })}
          </div>
        </section>
      ))}

      {board.out.length > 0 && (
        <section className="mb-6">
          <h2 className="rp-card-title mb-2">Clocked out today ({board.out.length})</h2>
          <div className="rp-card divide-y divide-hairline">
            {board.out.map(e => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <p className="text-sm"><span className="font-semibold text-foreground">{e.name}</span>
                  <span className="ml-2 text-muted-foreground">{nyTime(e.clock_in)} to {nyTime(e.clock_out!)}{(e.job_site ?? e.store_number) ? `, ${e.job_site ?? e.store_number}` : ''}</span></p>
                <StatusPill tone={e.needs_review ? 'warning' : 'neutral'}>{hoursText(e.total_minutes)} h{e.needs_review ? ', needs a look' : ''}</StatusPill>
              </div>
            ))}
          </div>
        </section>
      )}

      {board.absent.length > 0 && (
        <section className="mb-6">
          <h2 className="rp-card-title mb-2">Not in today ({board.absent.length})</h2>
          <p className="rp-card px-5 py-4 text-sm text-muted-foreground">
            {board.absent.map(a => a.name).join(', ')}
            <span className="mt-1 block text-xs">People with time in the last two weeks and nothing today.</span>
          </p>
        </section>
      )}
    </div>
  )
}
