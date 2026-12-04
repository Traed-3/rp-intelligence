import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusPill } from '@/components/ui/status-pill'
import { FOREMAN_REMINDER, addressLine, fmtDispatchDay, isOn, siteKey, type Dispatch } from '@/lib/crew-dispatch'
import { loadSiteAddresses } from '@/lib/crew-dispatch-send'
import { nyDay } from '@/lib/time-clock'

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2 border-t border-hairline first:border-t-0">
      <dt className="rp-label pt-0.5">{label}</dt>
      <dd className="text-sm text-foreground whitespace-pre-wrap">{children}</dd>
    </div>
  )
}

/** A person's own dispatches: today and the days ahead. Only what has been dispatched shows. */
export default async function MyDispatchPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: me } = await admin.from('profiles').select('id, company_id, email').eq('id', user.id).single()
  if (!me) redirect('/login')

  const today = nyDay(new Date())
  const { data: rows } = await admin.from('con_dispatches').select('*').eq('company_id', me.company_id)
    .gte('dispatch_date', today).not('dispatched_at', 'is', null).order('dispatch_date').order('sort_order').limit(200)
  const mine = ((rows ?? []) as Dispatch[]).filter(d => isOn(d, me.id, me.email))
  const addresses = await loadSiteAddresses(admin, me.company_id, mine.map(d => d.site_number))

  return (
    <div className="max-w-2xl">
      <PageHeader title="My Dispatch" description="Where you are going, what time to be at the shop, and what to bring." crumbs={[{ label: 'My Plate', href: '/my' }, { label: 'My Dispatch' }]} />
      {mine.length === 0 && <EmptyState>Nothing has been dispatched to you for today or the days ahead.</EmptyState>}
      <div className="space-y-4">
        {mine.map(d => {
          const addr = addressLine(addresses.get(siteKey(d.site_number)))
          return (
            <section key={d.id} className="rp-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="font-display text-xl font-bold uppercase tracking-wide text-foreground">{fmtDispatchDay(d.dispatch_date)}</h2>
                {d.dispatch_date === today && <StatusPill tone="success" dot>Today</StatusPill>}
              </div>
              <p className="text-2xl font-bold text-foreground">{d.site_number}{d.report_time ? <span className="text-muted-foreground font-semibold"> · shop at {d.report_time}</span> : null}</p>
              {addr && <a className="text-sm text-brand hover:underline" href={`https://maps.apple.com/?q=${encodeURIComponent(addr)}`} target="_blank" rel="noreferrer">{addr}</a>}
              <dl className="mt-3">
                <Line label="Lead">{d.lead?.name}</Line>
                <Line label="Team">{(d.crew ?? []).map(p => p.name).join(', ')}</Line>
                <Line label="Trucks / equipment">{(d.equipment ?? []).join(', ')}</Line>
                <Line label="Tools / supplies">{(d.tools ?? []).join(', ')}</Line>
                <Line label="Instructions">{d.instructions}</Line>
                <Line label="Goals">{d.goals}</Line>
                <Line label="Reminder">{d.foreman_reminder ? FOREMAN_REMINDER : ''}</Line>
              </dl>
            </section>
          )
        })}
      </div>
    </div>
  )
}
