import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'
import { EmptyState } from '@/components/ui/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { AddPerson, DayActions, DispatchCard, NewDispatch, type CardData, type Choice } from '@/components/construction/dispatch-card'
import { DISPATCH_ALSO_PROFILE_IDS, DISPATCH_CC_ROLES, DISPATCH_COPY_TO, DISPATCH_PEOPLE_ROLES, TRUCK_LOG_MAILBOXES, addressLine, everyone, fmtDispatchDay, isCurrent, siteKey, truckLogVisits, visitText, type Dispatch, type DispatchPerson, type TruckLogLine } from '@/lib/crew-dispatch'
import { canonInitials, crewName, loadRoster } from '@/lib/crew-board'
import { loadSiteAddresses } from '@/lib/crew-dispatch-send'
import { addDays, iso, parseISO } from '@/lib/date'
import { nyDay } from '@/lib/time-clock'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const short = (d: string) => parseISO(d).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })

/** The next working day (Saturday and Sunday roll to Monday). */
function nextWorkDay(from: string): string {
  let d = addDays(parseISO(from), 1)
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1)
  return iso(d)
}

export default async function CrewDispatchPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams
  const { company_id, canWrite } = await requireConstruction()
  const admin = createAdminClient()

  const today = nyDay(new Date())
  const date = sp.date && DATE_RE.test(sp.date) ? sp.date : today
  const tomorrow = nextWorkDay(today)

  const [{ data: rows }, { data: lastDay }, { data: profiles }, { data: options }, { data: jobs }, { data: scheduled }, { data: office }, { data: boardRows }, { data: logBoxes }, roster] = await Promise.all([
    admin.from('con_dispatches').select('*').eq('company_id', company_id).eq('dispatch_date', date).order('sort_order').order('created_at'),
    admin.from('con_dispatches').select('dispatch_date').eq('company_id', company_id).lt('dispatch_date', date).order('dispatch_date', { ascending: false }).limit(1),
    admin.from('profiles').select('id, full_name, email, role').eq('company_id', company_id).eq('is_active', true).or(`role.in.(${DISPATCH_PEOPLE_ROLES.join(',')}),id.in.(${DISPATCH_ALSO_PROFILE_IDS.join(',')})`),
    admin.from('con_dispatch_options').select('id, kind, label, detail, sort_order').eq('company_id', company_id).eq('is_active', true).order('sort_order').order('label'),
    admin.from('con_jobs').select('site_number').eq('company_id', company_id).neq('stage', 'complete').order('site_number'),
    admin.from('con_schedule_entries').select('id, site_number, task_description, crew, entry_type').eq('company_id', company_id).eq('schedule_date', date),
    admin.from('profiles').select('id, full_name, email, role').eq('company_id', company_id).eq('is_active', true).in('role', [...DISPATCH_CC_ROLES]).order('full_name'),
    admin.from('con_crew_assignments').select('site_key, crew').eq('company_id', company_id).eq('work_date', date),
    admin.from('rpmail_mailboxes').select('id').eq('company_id', company_id).in('address', [...TRUCK_LOG_MAILBOXES]),
    loadRoster(admin, company_id),
  ])
  // CC list (Trae, 12/8/26): the office and the managers. The Construction Department mailbox already gets the day's email.
  const ccPeople: Choice[] = (office ?? []).filter(p => p.full_name && p.email && p.email.toLowerCase() !== DISPATCH_COPY_TO)
    .map(p => ({ value: `p:${p.id}`, label: p.full_name as string }))
  const dispatches = (rows ?? []) as Dispatch[]

  // People: the superintendent, the construction techs, Starsky and Trae, then names with no login yet.
  const rank = (r: string | null) => { const i = DISPATCH_PEOPLE_ROLES.indexOf(r ?? ''); return i < 0 ? 99 : i }
  const profileByEmail = new Map((profiles ?? []).filter(p => p.email).map(p => [(p.email as string).toLowerCase(), p.id as string]))
  // A "no login yet" name drops off the list once that person has a login.
  const extras = (options ?? []).filter(o => o.kind === 'person' && !profileByEmail.has((o.detail ?? '').toLowerCase()))
  const people: Choice[] = [
    ...(profiles ?? []).filter(p => p.full_name && p.email !== 'econstruction.rp@gmail.com')
      .sort((a, b) => rank(a.role) - rank(b.role) || (a.full_name ?? '').localeCompare(b.full_name ?? ''))
      .map(p => ({ value: `p:${p.id}`, label: p.full_name as string })),
    ...extras.map(o => ({ value: `x:${o.id}`, label: o.label, hint: 'no login yet' })),
  ]
  const extraByName = new Map(extras.map(o => [o.label.toLowerCase(), `x:${o.id}`]))
  // Someone put on a card before they had a login is matched to their login by email.
  const keyOf = (p: DispatchPerson | null): string => {
    if (!p) return ''
    const id = p.profile_id ?? profileByEmail.get(p.email?.toLowerCase() ?? '')
    return id ? `p:${id}` : extraByName.get(p.name.toLowerCase()) ?? ''
  }
  const pick = (kind: string): Choice[] => (options ?? []).filter(o => o.kind === kind).map(o => ({ value: o.label, label: o.label }))
  const equipment = pick('equipment')
  const tools = pick('tool')
  const sites = ['Shop', ...new Set((jobs ?? []).map(j => j.site_number).filter((x): x is string => !!x))]

  const addresses = await loadSiteAddresses(admin, company_id, dispatches.map(d => d.site_number))
  const clock = (t: string) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  const cards: CardData[] = dispatches.map(d => ({
    id: d.id, dispatch_date: d.dispatch_date, site_number: d.site_number, report_time: d.report_time,
    lead: keyOf(d.lead), crew: (d.crew ?? []).map(keyOf).filter(Boolean),
    cc: (d.cc ?? []).map(p => (p.profile_id ? `p:${p.profile_id}` : '')).filter(Boolean),
    equipment: d.equipment ?? [], tools: d.tools ?? [], instructions: d.instructions ?? '', goals: d.goals ?? '', foreman_reminder: d.foreman_reminder,
    state: !d.dispatched_at ? 'draft' : isCurrent(d) ? 'sent' : 'changed',
    sentText: d.dispatched_at ? `Sent ${clock(d.dispatched_at)}` : undefined,
    address: addressLine(addresses.get(siteKey(d.site_number))),
  }))
  const dueCount = dispatches.filter(d => !isCurrent(d)).length

  // Construction crew members nobody has put on a crew this day.
  const placed = new Set(dispatches.flatMap(d => everyone(d).map(p => p.profile_id ?? profileByEmail.get(p.email?.toLowerCase() ?? ''))).filter(Boolean))
  const unplaced = (profiles ?? []).filter(p => ['construction_tech', 'construction_superintendent'].includes(p.role ?? '') && !placed.has(p.id))
    .sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''))

  // What the master schedule shows for the day, and whether a crew card covers it.
  const covered = new Set(dispatches.map(d => siteKey(d.site_number)))
  // A crew set on the Crew Board covers the site too, and so does a construction person's truck log (Trae, 12/11/26:
  // Drew delivered to 28960 and this still said "no crew yet").
  const boardCrew = new Map((boardRows ?? []).filter(a => (a.crew ?? []).length).map(a => [a.site_key as string, (a.crew as string[]).map(i => crewName(roster, i))]))
  const boxIds = (logBoxes ?? []).map(b => b.id as string)
  const from = iso(addDays(parseISO(date), -1)), to = iso(addDays(parseISO(date), 2))
  const { data: logLines } = boxIds.length
    ? await admin.from('rpmail_messages').select('date, from_addr, site, subject, snippet').in('mailbox_id', boxIds).not('site', 'is', null).gte('date', from).lt('date', to).limit(2000)
    : { data: [] }
  const nameByEmail = new Map((profiles ?? []).filter(p => p.email && p.full_name).map(p => [(p.email as string).toLowerCase(), p.full_name as string]))
  const visits = truckLogVisits((logLines ?? []) as TruckLogLine[], date, nameByEmail)
  const onSchedule = (scheduled ?? []).filter(e => e.entry_type !== 'time_off' && e.site_number)
  const timeOff = (scheduled ?? []).filter(e => e.entry_type === 'time_off')

  const href = (d: string) => `/construction/dispatch?date=${d}`
  const prev = iso(addDays(parseISO(date), -1))
  const next = iso(addDays(parseISO(date), 1))
  // A day whose only cards have nobody on them yet (a job set there tentatively) can still start from the last day's crews.
  const copyFrom = canWrite && dispatches.every(d => everyone(d).length === 0) ? lastDay?.[0]?.dispatch_date : undefined
  const shared = { people, ccPeople, equipment, tools, sites, canWrite }

  return (
    <div>
      <PageHeader
        title="Crew Dispatch"
        description="Who goes where, what time to be at the shop, and what to bring. Dispatch tells the crew on their phone and by email."
        crumbs={[{ label: 'Construction', href: '/construction' }, { label: 'Crew Dispatch' }]}
        actions={<>
          <Link href={`/construction/crew?date=${date}`} className="rp-chip">Crew Board</Link>
          <Link href={href(today)} className="rp-chip" aria-current={date === today ? 'true' : undefined}>Today</Link>
          <Link href={href(tomorrow)} className="rp-chip" aria-current={date === tomorrow ? 'true' : undefined}>{short(tomorrow)}</Link>
        </>}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <Link href={href(prev)} className={buttonVariants({ variant: 'outline', size: 'icon' })} aria-label="Day before"><ChevronLeft /></Link>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-foreground">{fmtDispatchDay(date)}</h2>
          <Link href={href(next)} className={buttonVariants({ variant: 'outline', size: 'icon' })} aria-label="Day after"><ChevronRight /></Link>
          <form action="/construction/dispatch" className="ml-1">
            <input type="date" name="date" defaultValue={date} className="rp-input w-auto" aria-label="Go to a date" />
            <button type="submit" className="sr-only">Go</button>
          </form>
        </div>
        {canWrite && <DayActions date={date} copyFrom={copyFrom} copyLabel={copyFrom ? short(copyFrom) : undefined} dueCount={dueCount} dayLabel={fmtDispatchDay(date)} />}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem] gap-5 items-start">
        <div className="space-y-4 min-w-0">
          {cards.length === 0 && (
            <EmptyState>
              No crews set up for {fmtDispatchDay(date)} yet.{copyFrom ? ` Copy ${short(copyFrom)}'s crews to start from what went out last, or add a crew.` : ' Add a crew to start.'}
            </EmptyState>
          )}
          {cards.map(c => <DispatchCard key={`${c.id}:${c.state}:${c.sentText ?? ''}`} card={c} {...shared} />)}
          <NewDispatch date={date} {...shared} />
        </div>

        <div className="space-y-4">
          <SectionCard title="Not on a crew" hint="Construction crew with no card this day">
            {unplaced.length === 0 ? <p className="text-sm text-muted-foreground">Everyone is on a crew.</p> : (
              <ul className="text-sm text-foreground space-y-1">{unplaced.map(p => <li key={p.id}>{p.full_name}</li>)}</ul>
            )}
            {timeOff.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">Time off on the schedule: {timeOff.map(e => [e.site_number, e.task_description, (e.crew ?? []).join(' ')].filter(Boolean).join(' ')).join('; ')}</p>
            )}
          </SectionCard>

          <SectionCard title="On the schedule" hint="From the master schedule for this day" action={<Link href={`/construction/schedule?view=week&date=${date}`} className="font-medium text-brand hover:underline">Schedule</Link>}>
            {onSchedule.length === 0 ? <p className="text-sm text-muted-foreground">Nothing on the schedule this day.</p> : (
              <ul className="space-y-2">
                {onSchedule.map(e => {
                  const k = siteKey(e.site_number)
                  const board = boardCrew.get(k)
                  const seen = visits.get(k) ?? []
                  const status = covered.has(k) || board ? 'has a crew' : seen.some(v => v.arrived) ? 'on the truck log' : seen.length ? 'on the way' : 'no crew yet'
                  return (
                    <li key={e.id} className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{e.site_number}</span>
                        <span className={status === 'no crew yet' ? 'text-xs text-warning' : 'text-xs text-success'}>{status}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{[e.task_description, (e.crew ?? []).length ? `Crew: ${(e.crew ?? []).map((i: string) => canonInitials(roster, i)).join(', ')}` : ''].filter(Boolean).join(' · ')}</p>
                      {board && !covered.has(k) && <p className="text-xs text-muted-foreground">Crew Board: {board.join(', ')}</p>}
                      {seen.length > 0 && <p className="text-xs text-muted-foreground">Truck log: {seen.map(visitText).join('; ')}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>

          {canWrite && (
            <SectionCard title="New hire" hint="Someone with no login yet">
              <AddPerson />
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  )
}
