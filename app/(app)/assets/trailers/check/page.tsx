import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { SectionCard } from '@/components/ui/section-card'
import { buttonVariants } from '@/components/ui/button'
import { Truck } from '@/components/icons/solar'
import { roleMayVisit } from '@/lib/role-access'
import { canEditLog, unitState, type MoveRow } from '@/lib/equipment-log'
import { loadBoardAssets, loadMoves, splitAssets, type BoardAsset } from '@/lib/equipment-log-data'
import { nyDay } from '@/lib/time-clock'
import { logMove } from '../actions'

/**
 * Check out / Check in (Trae, 12/17/26): the in-app way to sign a trailer or machine out and back in, built to replace
 * the Trailer Log emails. One screen, made for the phone: out or in, tick the units, the truck pulling them, the job.
 */

const UUID = /^[0-9a-f-]{36}$/i
const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric' })
/** What the unit is, in words: its name, else an alias with words in it ("170 fence trailer", "mini excavator"). */
const what = (a: BoardAsset) => a.name?.trim() || (a.email_aliases ?? []).find(x => /[a-z]{3}/i.test(x) && !/^\d+$/.test(x)) || null

export default async function CheckOutPage({ searchParams }: { searchParams: Promise<{ kind?: string; unit?: string | string[]; error?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role, full_name').eq('id', user!.id).single()
  if (!profile || !roleMayVisit(profile.role, '/assets/trailers')) redirect('/dashboard')
  const companyId = profile.company_id as string
  const office = canEditLog(profile.role)
  const kind = sp.kind === 'in' ? 'in' : 'out'

  const [assets, moves, { data: mine }, { data: jobs }, { data: people }] = await Promise.all([
    loadBoardAssets(admin, companyId),
    loadMoves(admin, companyId, { sinceDays: 90 }),
    admin.from('assets').select('id').eq('company_id', companyId).eq('assigned_profile_id', profile.id).limit(5),
    admin.from('con_jobs').select('site_number').eq('company_id', companyId).neq('stage', 'complete').not('site_number', 'is', null).limit(1000),
    office ? admin.from('profiles').select('id, full_name').eq('company_id', companyId).eq('is_active', true).order('full_name') : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
  ])
  const { trailers, machines, trucks } = splitAssets(assets)
  const byAsset = new Map<string, MoveRow[]>()
  for (const m of moves) if (m.asset_id) byAsset.set(m.asset_id, [...(byAsset.get(m.asset_id) ?? []), m])
  const stateOf = (id: string) => unitState(byAsset.get(id) ?? [])

  // Ticked to start with: units named in the link, or (bringing back) what this person has out.
  const asked = new Set((Array.isArray(sp.unit) ? sp.unit : sp.unit ? [sp.unit] : []).filter(u => UUID.test(u)))
  const mineOut = new Set([...trailers, ...machines].filter(a => { const s = stateOf(a.id); return s.status === 'out' && s.last?.person_id === profile.id }).map(a => a.id))
  const ticked = asked.size ? asked : kind === 'in' ? mineOut : new Set<string>()

  // The truck: the one this person ran a PTI on today, else the one assigned to them.
  const today = nyDay(new Date())
  const truckIds = new Set(trucks.map(t => t.id))
  const ptiToday = moves.find(m => m.person_id === profile.id && m.kind === 'pti' && m.asset_id && truckIds.has(m.asset_id) && nyDay(m.happened_at) === today)
  const myTruck = ptiToday?.asset_id ?? (mine ?? []).map(r => r.id as string).find(id => truckIds.has(id)) ?? ''
  const sites = [...new Set((jobs ?? []).map(j => j.site_number as string))].sort()

  const status = (a: BoardAsset) => {
    const s = stateOf(a.id)
    if (s.status === 'out' && s.last) return `${s.last.person_id === profile.id ? 'You' : (s.last.person_name ?? 'Someone').split(' ')[0]} · ${short(s.last.happened_at)}`
    if (s.status === 'in') return 'In'
    return null
  }
  const chip = (a: BoardAsset) => {
    const w = what(a), st = status(a)
    return (
      <label key={a.id} className="flex cursor-pointer flex-col gap-0.5 rounded-lg border border-hairline px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-primary/10">
        <span className="flex items-center gap-2">
          <input type="checkbox" name="unit" value={a.id} defaultChecked={ticked.has(a.id)} className="size-4 accent-[var(--acc)]" />
          <span className="font-semibold text-foreground">{a.unit_number}</span>
        </span>
        {(w || st) && <span className="truncate text-xs text-muted-foreground">{[w, st].filter(Boolean).join(' · ')}</span>}
      </label>
    )
  }
  const errorText = sp.error === 'unit' ? 'Tick at least one trailer or machine.' : sp.error === 'save' ? 'That did not save. Try again.' : null

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      <PageHeader
        icon={<TitleIcon icon={Truck} tone="gold" />}
        title="Check out / Check in"
        crumbs={[{ label: 'Assets', href: '/assets' }, { label: 'Trailers & Equipment', href: '/assets/trailers' }, { label: 'Check out / in' }]}
        description="Sign a trailer or machine out when you take it, and back in when it is back at the shop. This takes the place of the Trailer Log email."
      />
      {errorText && <p className="rp-card px-4 py-3 text-sm font-semibold text-danger">{errorText}</p>}

      <form action={logMove} className="space-y-5">
        <SectionCard title="Taking it out or bringing it back?">
          <div className="grid grid-cols-2 gap-3">
            {(['out', 'in'] as const).map(k => (
              <label key={k} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-hairline px-4 py-3 text-base font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                <input type="radio" name="kind" value={k} defaultChecked={kind === k} className="size-4 accent-[var(--acc)]" />
                {k === 'out' ? 'Check out' : 'Check in'}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {kind === 'in' && mineOut.size ? 'What you have out is ticked below.' : <Link href={`/assets/trailers/check?kind=${kind === 'in' ? 'out' : 'in'}`} className="text-brand hover:underline">{kind === 'in' ? 'Start over for a check out' : 'Bringing something back? Start a check in'}</Link>}
          </p>
        </SectionCard>

        <SectionCard title="Which ones?" hint="Tick every one: the trailer and the machine on it.">
          <p className="rp-label mb-2">Trailers</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">{trailers.map(chip)}</div>
          {machines.length > 0 && <>
            <p className="rp-label mb-2 mt-4">Machines and equipment</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">{machines.map(chip)}</div>
          </>}
        </SectionCard>

        <SectionCard title="Truck and job" hint="Skip these when checking in.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="rp-label">Truck pulling it</span>
              <select name="truck" defaultValue={myTruck} className="rp-input mt-1">
                <option value="">None / not sure</option>
                {trucks.map(t => <option key={t.id} value={t.id}>{t.unit_number}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="rp-label">Job or store #</span>
              <input name="site" list="trailer-sites" placeholder="e.g. 34516 or SU-8001" className="rp-input mt-1" autoComplete="off" />
              <datalist id="trailer-sites">{sites.map(s => <option key={s} value={s} />)}</datalist>
            </label>
          </div>
          {office && (
            <label className="mt-4 block">
              <span className="rp-label">For (office)</span>
              <select name="person" defaultValue={profile.id} className="rp-input mt-1">
                {(people ?? []).map(p => <option key={p.id} value={p.id}>{p.id === profile.id ? `${p.full_name ?? 'Me'} (me)` : p.full_name ?? 'No name'}</option>)}
              </select>
            </label>
          )}
          <label className="mt-4 block">
            <span className="rp-label">Note (optional)</span>
            <input name="note" maxLength={300} placeholder="Anything wrong with it, where it was left…" className="rp-input mt-1" />
          </label>
        </SectionCard>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonVariants({ size: 'lg' })}>Save</button>
          <Link href="/assets/trailers" className={buttonVariants({ variant: 'outline', size: 'lg' })}>Cancel</Link>
        </div>
      </form>
    </div>
  )
}
