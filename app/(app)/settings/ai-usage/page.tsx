import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { Gauge } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import { StatTile } from '@/components/ui/stat-tile'
import { SectionCard } from '@/components/ui/section-card'
import { DataTable } from '@/components/ui/data-table'
import { FilterChip } from '@/components/ui/filter-chip'
import { EmptyState } from '@/components/ui/empty-state'
import { summarizeUsage, type UsageRollupRow } from '@/lib/ai-usage'

// Settings -> AI usage (owners only; Trae, 12/10/26). What each part of the app spent on Claude, from the ai_usage
// rows every Claude call writes (lib/ai-usage.ts). Costs are estimates at list price; the bill itself is on
// platform.claude.com -> Usage.
export const dynamic = 'force-dynamic'

const RANGES = [7, 30, 90] as const

const money = (v: number) => v < 0.01 && v > 0 ? '<$0.01' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const count = (v: number) => v.toLocaleString('en-US')
const tokens = (v: number) => v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `${Math.round(v / 1_000)}K` : String(v)
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })

export default async function AiUsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const q = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('role, company_id').eq('id', user.id).single()
  if (profile?.role !== 'owner' || !profile.company_id) redirect('/settings')

  const days = (RANGES as readonly number[]).includes(Number(q.days)) ? Number(q.days) : 30
  const since = new Date(Date.now() - days * 86_400_000).toISOString()
  const { data, error } = await admin.rpc('ai_usage_rollup', { p_company: profile.company_id, p_since: since })
  const { data: first } = await admin.from('ai_usage').select('created_at').order('created_at', { ascending: true }).limit(1).maybeSingle()
  const s = summarizeUsage((data ?? []) as UsageRollupRow[])
  const top = s.byFeature[0]
  const startedOn = first?.created_at ? new Date(first.created_at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit', timeZone: 'America/New_York' }) : null

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/settings" className="text-sm text-muted-foreground hover:text-foreground">← Settings</Link>
        <span className="text-muted-foreground">/</span>
        <h1 className="rp-title"><TitleIcon icon={Gauge} tone="gold" />AI usage</h1>
      </div>
      <p className="text-sm text-muted-foreground -mt-2">
        What each part of RP Intelligence spent on Claude. Estimates at Anthropic&apos;s list price; the actual bill is on
        platform.claude.com under Usage.{startedOn ? ` Counting since ${startedOn}.` : ''}
      </p>

      <div className="flex flex-wrap gap-2">
        {RANGES.map(r => <FilterChip key={r} href={`/settings/ai-usage?days=${r}`} active={r === days}>Last {r} days</FilterChip>)}
      </div>

      {error ? (
        <EmptyState>Could not load the usage: {error.message}</EmptyState>
      ) : s.total.calls === 0 ? (
        <EmptyState>
          {startedOn ? `No Claude calls in the last ${days} days.` : 'Nothing counted yet. Counting starts with the next Claude call (a ticket read, a receipt photo, an RP Assist answer).'}
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatTile value={money(s.total.cost)} label={`Spent, last ${days} days`} />
            <StatTile value={money(s.total.cost / days)} label="Average per day" />
            <StatTile value={count(s.total.calls)} label="Claude calls" />
            <StatTile value={top ? top.label : '—'} label={top ? `Costs the most (${Math.round(top.share * 100)}%)` : 'Costs the most'} />
          </div>

          <SectionCard title="By part of the app" hint="Biggest spender first" flush>
            <DataTable>
              <thead>
                <tr className="text-left">
                  <th className="px-3 py-2">What</th>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2 num">Calls</th>
                  <th className="px-3 py-2 num">Tokens in</th>
                  <th className="px-3 py-2 num">Tokens out</th>
                  <th className="px-3 py-2 num">Est. cost</th>
                  <th className="px-3 py-2 num">Share</th>
                  <th className="px-3 py-2 num">Per call</th>
                </tr>
              </thead>
              <tbody>
                {s.byFeature.map(f => (
                  <tr key={f.feature}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-foreground">{f.label}</div>
                      {f.desc && <div className="text-xs text-muted-foreground">{f.desc}</div>}
                    </td>
                    <td className="px-3 py-2 text-sm text-muted-foreground">{f.models.join(', ')}</td>
                    <td className="px-3 py-2 num">{count(f.calls)}</td>
                    <td className="px-3 py-2 num" title={f.cacheRead ? `${tokens(f.cacheRead)} more re-read from cache at a tenth of the price` : undefined}>{tokens(f.input)}</td>
                    <td className="px-3 py-2 num">{tokens(f.output)}</td>
                    <td className="px-3 py-2 num font-medium">{money(f.cost)}</td>
                    <td className="px-3 py-2 num">{Math.round(f.share * 100)}%</td>
                    <td className="px-3 py-2 num text-muted-foreground">{money(f.calls ? f.cost / f.calls : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <p className="px-3 py-2 text-xs text-muted-foreground">Tokens are Claude&apos;s unit of text (about three quarters of a word each). A picture or PDF page counts as input.</p>
          </SectionCard>

          <div className="grid gap-5 md:grid-cols-2">
            <SectionCard title="By model" flush>
              <DataTable>
                <thead>
                  <tr className="text-left">
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2 num">Calls</th>
                    <th className="px-3 py-2 num">Est. cost</th>
                  </tr>
                </thead>
                <tbody>
                  {s.byModel.map(m => (
                    <tr key={m.label}>
                      <td className="px-3 py-2">{m.label}</td>
                      <td className="px-3 py-2 num">{count(m.calls)}</td>
                      <td className="px-3 py-2 num">{money(m.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </SectionCard>

            <SectionCard title="By day" hint="Eastern time" flush>
              <DataTable>
                <thead>
                  <tr className="text-left">
                    <th className="px-3 py-2">Day</th>
                    <th className="px-3 py-2 num">Calls</th>
                    <th className="px-3 py-2 num">Est. cost</th>
                  </tr>
                </thead>
                <tbody>
                  {s.byDay.map(d => (
                    <tr key={d.day}>
                      <td className="px-3 py-2">{dayLabel(d.day)}</td>
                      <td className="px-3 py-2 num">{count(d.calls)}</td>
                      <td className="px-3 py-2 num">{money(d.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </SectionCard>
          </div>
        </>
      )}
    </div>
  )
}
