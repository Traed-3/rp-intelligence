import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'
import { EmptyState } from '@/components/ui/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { CrewTag } from '@/components/construction/crew-tags'
import { CrewPicker, type PickPerson } from '@/components/construction/crew-picker'
import { crewName, loadCrewDay, loadRoster, type CrewStop } from '@/lib/crew-board'
import { fmtDispatchDay } from '@/lib/crew-dispatch'
import { stageMeta } from '@/lib/construction'
import { addDays, iso, mondayOnOrBefore, parseISO } from '@/lib/date'
import { nyDay } from '@/lib/time-clock'
import { equipmentOutOn, outFor, outLine } from '@/lib/equipment-log-data'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Crew Board: where everyone is on one day and who they are with (Trae, 12/08/26). Read-only. */
export default async function CrewBoardPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams
  const { company_id, canWrite } = await requireConstruction()
  const admin = createAdminClient()

  const today = nyDay(new Date())
  const date = sp.date && DATE_RE.test(sp.date) ? sp.date : today
  const roster = await loadRoster(admin, company_id)
  const [day, equipment] = await Promise.all([
    loadCrewDay(admin, company_id, date, roster),
    // Trailers and machines signed out that day, beside the person who took them (Trailer Log; lib/equipment-log-data.ts).
    date <= today ? equipmentOutOn(admin, company_id, date) : Promise.resolve([]),
  ])
  const gearOf = (initials: string) => {
    const p = roster.byInitials.get(initials)
    return p ? outFor(equipment, { email: p.email, name: p.name }) : []
  }
  // Who can be ticked: the construction crew first, then anyone else with initials on file.
  const field = new Set(roster.fieldCrew.map(p => p.initials))
  const pickPeople: PickPerson[] = [
    ...roster.fieldCrew,
    ...roster.people.filter(p => !field.has(p.initials)),
  ].map(p => ({ initials: p.initials, name: p.name }))
  const { data: openJobs } = canWrite
    ? await admin.from('con_jobs').select('site_number').eq('company_id', company_id).neq('stage', 'complete').not('site_number', 'is', null).order('site_number')
    : { data: [] }
  const openSites = [...new Set((openJobs ?? []).map(j => j.site_number as string))]

  const href = (d: string) => `/construction/crew?date=${d}`
  const monday = mondayOnOrBefore(parseISO(date))
  const week = Array.from({ length: 6 }, (_, i) => iso(addDays(monday, i)))
  const working = day.people.filter(p => p.status === 'working')
  const open = day.people.filter(p => p.status === 'open')
  const off = day.people.filter(p => p.status === 'off')

  const Stop = ({ s, n, crew, fixed }: { s: CrewStop; n?: number; crew?: string[]; fixed?: boolean }) => (
    <li className="flex items-start gap-2 text-sm">
      {n != null && <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-bold text-muted-foreground">{n}</span>}
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          {s.jobId
            ? <Link href={`/construction/jobs/${s.jobId}`} className="font-semibold text-foreground hover:underline">{s.site}</Link>
            : <span className="font-semibold text-foreground">{s.site}</span>}
          {s.stage && <span className={`rounded-full border px-2 py-0.5 text-[10px] ${stageMeta(s.stage).className}`}>{stageMeta(s.stage).label}</span>}
        </p>
        {s.address && <p className="text-xs text-muted-foreground">{s.address}</p>}
        {s.task && <p className="text-xs text-muted-foreground line-clamp-2">{s.task}</p>}
        {s.manual && <p className="text-[11px] text-muted-foreground">Crew set here, not from the Master Schedule</p>}
        {canWrite && !fixed && s.key && (
          <CrewPicker key={`${s.key}:${(crew ?? []).join('-')}:${s.manual ? 1 : 0}`} date={date} site={s.site} jobId={s.jobId} current={crew} manual={s.manual} people={pickPeople} />
        )}
      </div>
    </li>
  )

  return (
    <div>
      <PageHeader
        title="Crew Board"
        description="Where everyone is for the day and who they are with. It reads the Crew Dispatch cards first, then the initials on the Master Schedule. Use Set crew or Change crew on a stop to put people on it."
        crumbs={[{ label: 'Construction', href: '/construction' }, { label: 'Crew Board' }]}
        actions={<>
          <Link href={`/construction/schedule?view=week&date=${date}`} className="rp-chip">Schedule</Link>
          <Link href={`/construction/dispatch?date=${date}`} className="rp-chip">Crew Dispatch</Link>
        </>}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={href(iso(addDays(parseISO(date), -1)))} className={buttonVariants({ variant: 'outline', size: 'icon' })} aria-label="Day before"><ChevronLeft /></Link>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-foreground">{fmtDispatchDay(date)}</h2>
          <Link href={href(iso(addDays(parseISO(date), 1)))} className={buttonVariants({ variant: 'outline', size: 'icon' })} aria-label="Day after"><ChevronRight /></Link>
          <form action="/construction/crew" className="ml-1">
            <input type="date" name="date" defaultValue={date} className="rp-input w-auto" aria-label="Go to a date" />
            <button type="submit" className="sr-only">Go</button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={href(today)} className="rp-chip" aria-current={date === today ? 'true' : undefined}>Today</Link>
          {week.map(d => (
            <Link key={d} href={href(d)} className="rp-chip" aria-current={d === date ? 'true' : undefined}>
              {parseISO(d).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        {/* Who is with who */}
        <div className="min-w-0 space-y-4">
          {day.groups.length === 0 && (
            <EmptyState>Nobody is assigned for {fmtDispatchDay(date)} yet. Crews show here once initials are on the Master Schedule or a Crew Dispatch card is made.</EmptyState>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {day.groups.map(g => (
              <section key={g.key} className="rp-card overflow-hidden">
                <div className="rp-card-head">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {g.members.map(m => <CrewTag key={m} initials={m} name={crewName(roster, m)} lead={m === g.lead} className="px-1.5 py-0.5 text-xs" />)}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {g.reportTime ? `Shop ${g.reportTime} · ` : ''}{g.source === 'dispatch' ? 'Crew Dispatch' : g.stops.every(s => s.manual) ? 'Set on the Crew Board' : 'Master Schedule'}
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  <ul className="space-y-2">{g.stops.map((s, i) => <Stop key={i} s={s} n={g.stops.length > 1 ? i + 1 : undefined} crew={g.members} fixed={g.source === 'dispatch'} />)}</ul>
                  {canWrite && g.source === 'dispatch' && (
                    <Link href={`/construction/dispatch?date=${date}`} className="text-xs font-semibold text-primary hover:underline">Change this crew on Crew Dispatch</Link>
                  )}
                  <p className="border-t border-hairline pt-2 text-xs text-muted-foreground">
                    {g.members.map(m => `${crewName(roster, m)}${m === g.lead ? ' (lead)' : ''}`).join(', ')}
                  </p>
                  {g.members.some(m => gearOf(m).length > 0) && (
                    <ul className="space-y-0.5 text-xs">
                      {g.members.filter(m => gearOf(m).length > 0).map(m => (
                        <li key={m}><Link href="/assets/trailers" className="text-foreground hover:underline"><span className="font-semibold">{outLine(gearOf(m))}</span></Link> <span className="text-muted-foreground">signed out by {crewName(roster, m).split(' ')[0]}</span></li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ))}
          </div>

          {day.noCrew.length > 0 && (
            <SectionCard title="On the schedule, no crew yet" hint="Rows on the Master Schedule for this day with no initials on them">
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{day.noCrew.map((s, i) => <Stop key={i} s={s} />)}</ul>
            </SectionCard>
          )}
        </div>

        {/* Everyone, one line each */}
        <div className="space-y-5">
        {canWrite && (
          <SectionCard title="Put a crew on a job" hint="For a job that is not on the schedule this day. To change a crew already on the board, use Change crew on its stop.">
            <CrewPicker date={date} people={pickPeople} sites={openSites} />
          </SectionCard>
        )}
        <SectionCard title="Everyone" hint={`${working.length} out${open.length ? ` · ${open.length} not assigned` : ''}${off.length ? ` · ${off.length} off` : ''}`} flush>
          {day.people.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No crew on file yet.</p> : (
            <table className="rp-table w-full text-sm">
              <tbody className="divide-y divide-hairline">
                {day.people.map(p => (
                  <tr key={p.initials} className={p.status === 'working' ? undefined : 'opacity-70'}>
                    <td className="w-12 py-2.5 pl-4 pr-1 align-top"><CrewTag initials={p.initials} className="px-1.5 py-0.5 text-xs" /></td>
                    <td className="px-2 py-2.5 align-top">
                      <p className="font-semibold text-foreground">{p.name === p.initials ? 'Initials not on file' : p.name}</p>
                      {p.status === 'working' && p.with.length > 0 && (
                        <p className="mt-0.5 text-xs text-muted-foreground">with {p.with.map(w => crewName(roster, w).split(' ')[0]).join(', ')}</p>
                      )}
                      {gearOf(p.initials).length > 0 && (
                        <p className="mt-0.5 text-xs text-foreground">Has {outLine(gearOf(p.initials))}</p>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right align-top">
                      {p.status === 'working' ? <span className="font-semibold text-foreground">{p.sites.join(' → ')}</span>
                        : p.status === 'off' ? <span className="text-muted-foreground">Off</span>
                        : <span className="text-warning">Not assigned</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {day.off.some(o => o.note) && (
            <p className="border-t border-hairline px-4 py-3 text-xs text-muted-foreground">Time off: {day.off.map(o => [o.who.join(' / '), o.note].filter(Boolean).join(' · ')).join('; ')}</p>
          )}
        </SectionCard>
        </div>
      </div>
    </div>
  )
}
