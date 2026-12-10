import { isShopWorkRole } from '@/lib/role-access'
import { canPostDailyUpdate, canUseConcreteLookup, PROJECT_RECEIVED_TECH_ROLES } from '@/lib/construction'
import { canWriteServiceTickets } from '@/lib/service-tickets'
import Link from 'next/link'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import { canUseFieldSurveys, isSurveyOnly, SURVEY_ONLY_HOME } from '@/lib/field-surveys'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { ShareAppButton } from '@/components/mobile/share-app-button'
import { SignOutLink } from '@/components/mobile/sign-out-link'
import { Truck, ChevronRight } from 'lucide-react'
import { Boxes, Package, ClipboardCheck, ClipboardList, Clock, HardHat, Hourglass, ListChecks, ReceiptText, SlidersHorizontal, TriangleAlert, Wrench, type AppIcon } from '@/components/icons/solar'
import { buildNav, byNavGroup, flatNav } from '@/lib/nav-items'
import { visible, loadUiPrefs, textSizeOf } from '@/lib/ui-prefs'
import { TextSizePicker } from '@/components/mobile/text-size-picker'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { hasRpmail } from '@/lib/rpmail/has'
import { fmtDispatchDay, isOn, type Dispatch } from '@/lib/crew-dispatch'
import { nyDay } from '@/lib/time-clock'

const STATUS_LABELS: Record<string, string> = {
  clocked_out: 'Clocked Out', at_shop: 'At Shop',
  working_on_ticket: 'Working on Ticket', waiting_parts: 'Waiting on Parts',
  parts_run: 'Parts Run', cleaning_shop: 'Cleaning Shop',
  helping_employee: 'Helping Someone', general_maintenance: 'General Maintenance',
  break: 'On Break', lunch: 'At Lunch', meeting: 'In a Meeting',
  off_site: 'Off Site', other: 'Other',
}

/** A home-screen square: the navy chip with the gold icon, the same one the desktop pages and menu use. */
function Tile({ href, icon: Icon, label, count }: { href: string; icon: AppIcon; label: string; count?: number }) {
  return (
    <Link href={href} className="rp-card rp-card-link relative px-3 py-4 flex flex-col items-center gap-2.5 text-center">
      <span className="rp-icon-navy inline-flex items-center justify-center size-12 rounded-xl"><Icon className="size-6" /></span>
      <span className="text-sm font-semibold text-foreground leading-tight">{label}</span>
      {(count ?? 0) > 0 && (
        <span className="absolute top-2.5 right-2.5 min-w-5 h-5 px-1 bg-amber-brand text-[var(--acc-ink)] text-xs font-bold rounded-full flex items-center justify-center">
          {count}
        </span>
      )}
    </Link>
  )
}

export default async function MobilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()

  const { data: profile } = await admin
    .from('profiles')
    .select('id, company_id, full_name, role')
    .eq('id', user!.id)
    .single()

  const { data: empStatus } = await admin
    .from('employee_statuses')
    .select('clock_status, current_status, current_ticket_id, status_updated_at, repair_tickets(id, ticket_number, title)')
    .eq('profile_id', profile!.id)
    .maybeSingle()

  // Today's hours
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
  const { data: todayEntries } = await admin
    .from('time_clock_entries')
    .select('clock_in, clock_out, total_minutes')
    .eq('profile_id', profile!.id)
    .gte('clock_in', todayStart.toISOString())

  const now = Date.now()
  const todayMins = (todayEntries ?? []).reduce((sum, e) => {
    return sum + (e.clock_out ? (e.total_minutes ?? 0) : Math.round((now - new Date(e.clock_in).getTime()) / 60000))
  }, 0)

  // The Field Survey Only login has no use for this home screen: straight to its one page.
  if (isSurveyOnly(profile?.role)) redirect(SURVEY_ONLY_HOME)
  const canSurvey = canUseFieldSurveys({ id: profile?.id, role: profile?.role })
  const { count: plateCount } = await admin.from('con_tasks').select('id', { count: 'exact', head: true }).eq('owner_id', profile!.id).in('status', ['open', 'waiting'])
  const shopWork = isShopWorkRole(profile?.role)   // shop employees, mechanics, shop manager: their shop squares stay up front
  const isClockedIn = empStatus?.clock_status === 'clocked_in'
  const activeTicket = (empStatus as any)?.repair_tickets
  const isWorkingTicket = isClockedIn && empStatus?.current_status === 'working_on_ticket' && !!activeTicket?.id

  // The person's own menu, exactly as the computer's side menu builds it (same access rules, same order, same hidden
  // entries), minus what already has a big button above. So the phone can never offer something the computer does not.
  const [{ data: blocks }, complianceGranted, rpmail, prefs] = await Promise.all([
    admin.from('profile_module_blocks').select('module').eq('profile_id', profile!.id),
    hasComplianceGrant(admin, profile?.company_id, profile!.id),
    hasRpmail(admin, profile!.id),
    loadUiPrefs(admin, profile!.id),
  ])
  const { sidebar } = buildNav({ role: profile?.role, userId: profile!.id, blockedModules: (blocks ?? []).map(b => b.module), complianceGranted, hasRpmail: !!rpmail })
  const onTop = ['/my', '/forms']
  const menu = flatNav(byNavGroup(visible(sidebar, prefs?.nav, ['/settings']))).filter(m => !onTop.includes(m.href))

  // Assigned tickets count
  const { count: myTaskCount } = await admin
    .from('repair_tickets')
    .select('*', { count: 'exact', head: true })
    .eq('assigned_to', profile!.id)
    .not('status', 'in', '(completed,closed,deferred)')

  // Today's (or the next) crew dispatch for this person, if the office sent one.
  const todayNy = nyDay(new Date())
  const { data: dispatchRows } = await admin.from('con_dispatches').select('id, dispatch_date, site_number, report_time, lead, crew')
    .eq('company_id', profile!.company_id).gte('dispatch_date', todayNy).not('dispatched_at', 'is', null).order('dispatch_date').limit(100)
  const myDispatch = (dispatchRows ?? []).find(d => isOn(d as Pick<Dispatch, 'lead' | 'crew'>, profile!.id, user!.email))

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="relative overflow-hidden text-white px-6 pt-10 pb-8 rounded-b-3xl shadow-lg border-b-[3px] border-[var(--acc)]"
        data-hero>
        <div className="pointer-events-none absolute -top-16 -right-10 w-52 h-52 rounded-full bg-blue-300/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-8 w-52 h-52 rounded-full bg-green-400/10 blur-3xl" />
        <div className="relative">
        <div className="flex items-center gap-2 mb-4">
          <span className="inline-flex items-center justify-center bg-card rounded-lg p-1">
            <Image src="/logo-mark-v2.png" alt="" width={32} height={32} className="h-7 w-7" />
          </span>
          <span className="font-display text-xl font-bold uppercase tracking-wider text-white">RP Intelligence</span>
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-200/70">{greeting}</p>
        <h1 className="text-3xl font-bold tracking-tight mt-1">{firstName}</h1>

        {/* Status pill — tap to open the active ticket when working one */}
        {isWorkingTicket ? (
          <Link
            href={`/tickets/${activeTicket.id}`}
            className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-full text-sm font-semibold bg-green-500/30 text-green-100 hover:bg-green-500/45 transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-green-300" />
            {STATUS_LABELS['working_on_ticket']}
            <span className="opacity-80">→</span>
          </Link>
        ) : (
          <div className={cn(
            'inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-full text-sm font-semibold',
            isClockedIn ? 'bg-green-500/30 text-green-100' : 'bg-white/20 text-white/80'
          )}>
            <span className={cn('w-2 h-2 rounded-full', isClockedIn ? 'bg-green-300' : 'bg-white/50')} />
            {isClockedIn
              ? STATUS_LABELS[empStatus?.current_status ?? ''] ?? 'Clocked In'
              : 'Clocked Out'}
          </div>
        )}

        {todayMins > 0 && (
          <p className="text-white/60 text-xs mt-2">
            {Math.floor(todayMins / 60)}h {todayMins % 60}m today
          </p>
        )}
        </div>
      </div>

      {/* Active ticket banner */}
      {isClockedIn && (empStatus as any)?.repair_tickets && (
        <Link
          href={`/tickets/${(empStatus as any).repair_tickets.id}`}
          className="mx-4 -mt-4 bg-card rounded-xl border border-success/30 shadow-sm px-4 py-3 flex items-center justify-between"
        >
          <div>
            <p className="rp-label !text-success">Active Ticket</p>
            <p className="text-sm font-semibold text-foreground mt-0.5">
              {(empStatus as any).repair_tickets.ticket_number} — {(empStatus as any).repair_tickets.title?.slice(0, 40)}
            </p>
          </div>
          <ChevronRight className="size-5 text-success" aria-hidden />
        </Link>
      )}

      {myDispatch && (
        <Link href="/my/dispatch" className="mx-4 mt-4 bg-card rounded-xl border border-hairline shadow-sm px-4 py-3 flex items-center justify-between">
          <div>
            <p className="rp-label">{myDispatch.dispatch_date === todayNy ? "Today's dispatch" : `Dispatch ${fmtDispatchDay(myDispatch.dispatch_date)}`}</p>
            <p className="text-base font-semibold text-foreground mt-0.5">{myDispatch.site_number}{myDispatch.report_time ? ` · shop at ${myDispatch.report_time}` : ''}</p>
          </div>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
      )}

      {/* Main actions */}
      <div className="flex-1 px-4 py-6 space-y-3">

        {/* My Plate first: what a manager assigned this person and what they added themselves. */}
        <Link href="/my" className="rp-round-button rp-round-gold flex items-center justify-between w-full rounded-2xl px-5 py-4 font-bold text-lg">
          <span className="inline-flex items-center gap-3"><ListChecks className="size-7" aria-hidden />My Plate{(plateCount ?? 0) > 0 ? ` (${plateCount})` : ''}</span>
          <ChevronRight className="size-6 opacity-70" aria-hidden />
        </Link>

        {/* Primary action — clock */}
        <Link
          href="/shop/clock"
          className={cn('rp-round-button flex items-center justify-between w-full rounded-2xl px-5 py-4 font-bold text-lg', isClockedIn ? 'rp-round-red' : 'rp-round-green')}
        >
          <span className="inline-flex items-center gap-3"><Clock className="size-7" aria-hidden />{isClockedIn ? 'Clock Out' : 'Clock In'}</span>
          <ChevronRight className="size-6 opacity-80" aria-hidden />
        </Link>

        {/* Forms: surveys and test reports (service techs, construction techs and the construction roles). */}
        {canSurvey && (
          <Link href="/forms" className="rp-round-button rp-round-navy flex items-center justify-between w-full rounded-2xl px-5 py-4 font-bold text-lg border-b-[3px] !border-b-[var(--acc)]">
            <span className="inline-flex items-center gap-3"><ClipboardCheck className="size-7 text-[var(--acc-icon)]" aria-hidden />Forms</span>
            <ChevronRight className="size-6 opacity-70" aria-hidden />
          </Link>
        )}

        {/* Field service ticket — sign on the phone, invoice from the office */}
        {canWriteServiceTickets(profile?.role) && <Link
          href="/mobile/service-ticket"
          className="rp-card rp-card-link flex items-center justify-between w-full px-4 py-3 font-semibold text-foreground"
        >
          <span className="inline-flex items-center gap-3"><span className="rp-icon-navy inline-flex items-center justify-center size-10 rounded-xl"><ReceiptText className="size-5" /></span>Service Ticket</span>
          <ChevronRight className="size-5 text-gray-400" aria-hidden />
        </Link>}

        {/* The same entries as the computer's side menu, in the person's own order, one square each. */}
        <div className="grid grid-cols-2 gap-3">
          {/* Phone-only field tool. Log Mileage was taken off (Trae, 11/30/26: "we will never use that"). */}
          {canPostDailyUpdate({ id: profile?.id, role: profile?.role }) && <Tile href="/mobile/daily-update" icon={HardHat} label="Daily Update" />}
          {/* What was bought and what has come in for each project (Trae 12/9/26: the crews can look inside a project). */}
          {/* the office roles already get it as a menu square below */}
          {PROJECT_RECEIVED_TECH_ROLES.includes(profile?.role ?? '') && <Tile href="/construction/received" icon={Package} label="Purchased & Received" />}
          {/* Concrete vendor lookup: who pours near a site (Trae 12/8/26, for Ernie, the construction techs, Trae and Starsky). */}
          {canUseConcreteLookup({ id: profile?.id, role: profile?.role }) && <Tile href="/construction/vendors/concrete" icon={Boxes} label="Concrete Lookup" />}
          {canUseConcreteLookup({ id: profile?.id, role: profile?.role }) && <Tile href="/construction/vendors/vac-trucks" icon={Truck} label="Vac Truck Lookup" />}
          {/* Shop screens, for the people whose work is the shop. Everyone else reaches them under Maintenance. */}
          {shopWork && <Tile href="/shop/my-tasks" icon={ClipboardList} label="My Tasks" count={myTaskCount ?? 0} />}
          {shopWork && <Tile href="/mobile/report-issue" icon={TriangleAlert} label="Report Issue" />}
          {shopWork && <Tile href="/shop/status" icon={SlidersHorizontal} label="Set Status" />}
          {shopWork && <Tile href="/shop/general-time" icon={Hourglass} label="Log Shop Time" />}
          {shopWork && <Tile href="/tickets" icon={Wrench} label="Repair Tickets" />}
          {menu.map(m => <Tile key={m.href} href={m.href} icon={m.icon} label={m.label} />)}
        </div>
      </div>

      {/* Install hint + share + sign out */}
      <div className="px-6 pb-24 text-center space-y-3">
        <TextSizePicker value={textSizeOf(prefs)} />
        <p className="text-xs text-gray-400">
          Add to Home Screen for quick access:{' '}
          <Link href="/help/home-screen" className="font-medium underline">show me how</Link>
        </p>
        <div className="flex items-center justify-center gap-6">
          <ShareAppButton />
          <SignOutLink />
        </div>
      </div>
    </div>
  )
}
