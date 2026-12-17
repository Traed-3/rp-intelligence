import Link from 'next/link'
import { Plus } from 'lucide-react'
import { BarChart3, CreditCard, FileText, ReceiptText, Search } from '@/components/icons/solar'
import { ClickableRow } from '@/components/clickable-row'
import { buttonVariants } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterChip } from '@/components/ui/filter-chip'
import { PageHeader } from '@/components/ui/page-header'
import { SiteTag } from '@/components/ui/site-tag'
import { StatTile } from '@/components/ui/stat-tile'
import { StatusPill } from '@/components/ui/status-pill'
import { canAuditCards } from '@/lib/card-audit'
import { chargedTo, EXPENSE_TYPE_LABEL, DISPOSABLES_STOCK, DISPOSABLES_CATEGORY } from '@/lib/expense-display'
import { dollars, money, monthBounds, shortDate } from '@/lib/receipt-report'
import { safeReceiptUrl } from '@/lib/receipt-url'
import { submitterLabel } from '@/lib/receipt-submitter'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { SectionCard } from '@/components/ui/section-card'
import { SpendDonut, YearBars } from '@/components/expenses/expense-charts'
import { groupSpend, niceMax, pctChange, topCharged, yearCompare, type MonthTotal, type SpendRow } from '@/lib/expense-dashboard'
import { nyDay } from '@/lib/time-clock'

const PAGE = 100
// 'disposables' is not an expense_type: it is the Shop Stock (general) receipts filed under Disposables.
const TYPES = ['asset', 'project', 'store', 'general', 'disposables'] as const
const TYPE_LABEL: Record<string, string> = { ...EXPENSE_TYPE_LABEL, disposables: DISPOSABLES_STOCK }

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; q?: string; month?: string }>
}) {
  const sp = await searchParams
  const type = TYPES.includes(sp.type as (typeof TYPES)[number]) ? sp.type! : ''
  // The search box feeds a PostgREST filter, so keep it to plain words and numbers.
  const q = (sp.q ?? '').replace(/[^\w\s.&'#-]/g, ' ').trim().slice(0, 60)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user!.id).single()
  const companyId = profile!.company_id

  let query = admin
    .from('expenses')
    .select('id, expense_date, amount, expense_type, vendor, description, payment_method_code, receipt_url, store_number, project_number, category_custom, submitter_name, submitter_email, statement_checked_at, assets(unit_number), con_jobs(site_number), expense_categories(name), profiles!expenses_submitted_by_fkey(full_name)', { count: 'exact' })
    .eq('company_id', companyId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(PAGE)
  if (type === 'disposables') query = query.eq('expense_type', 'general').ilike('category_custom', `${DISPOSABLES_CATEGORY}%`)
  else if (type === 'general') query = query.eq('expense_type', 'general').or(`category_custom.is.null,category_custom.not.ilike.${DISPOSABLES_CATEGORY}*`)
  else if (type) query = query.eq('expense_type', type)
  if (q) query = query.or(`vendor.ilike.%${q}%,description.ilike.%${q}%,store_number.ilike.%${q}%,project_number.ilike.%${q}%,submitter_name.ilike.%${q}%`)
  const { data: expenses, count } = await query

  // ── Dashboard (Trae, 12/16/26): one month at a time (?month=YYYY-MM, this month by default, Eastern time). ──
  const todayYm = nyDay(new Date()).slice(0, 7)
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? '') && sp.month! <= todayYm ? sp.month! : todayYm
  const shift = (k: string, n: number) => { const [y, m] = k.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7) }
  const month = monthBounds(ym), prevYm = shift(ym, -1), lastYearYm = shift(ym, -12)
  const monthHref = (k: string) => `/expenses${k === todayYm && !type && !q ? '' : '?'}${new URLSearchParams({ ...(k === todayYm ? {} : { month: k }), ...(type ? { type } : {}), ...(q ? { q } : {}) })}`

  // The month's receipts, for the donut and the biggest charges.
  const monthRows: SpendRow[] = []
  for (let page = 0; page < 5; page++) {
    const { data } = await admin.from('expenses')
      .select('amount, expense_type, is_fuel, store_number, project_number, category_custom, assets(unit_number), con_jobs(site_number), expense_categories(name)')
      .eq('company_id', companyId).gte('expense_date', month.from).lte('expense_date', month.to)
      .order('id').range(page * 1000, page * 1000 + 999)
    monthRows.push(...((data ?? []) as unknown as SpendRow[]))
    if ((data ?? []).length < 1000) break
  }
  const groups = groupSpend(monthRows)
  const top = topCharged(monthRows, 8)

  // Every month back to three years before the one shown, summed in the database (expense_month_totals).
  const thisYear = Number(ym.slice(0, 4))
  const { data: totals } = await admin.rpc('expense_month_totals', { p_company: companyId, p_since: `${thisYear - 2}-01-01` })
  const monthTotals = (totals ?? []) as MonthTotal[]
  const totalOf = (k: string) => { const t = monthTotals.find(m => m.ym === k); return t ? { total: Number(t.total), receipts: Number(t.receipts) } : null }
  const cur = totalOf(ym) ?? { total: 0, receipts: 0 }
  const prev = totalOf(prevYm), lastYear = totalOf(lastYearYm)
  const compare = yearCompare(monthTotals.filter(m => m.ym <= `${thisYear}-12`), thisYear, 3)
  const axis = niceMax(compare.max)
  const vsPrev = pctChange(cur.total, prev?.total), vsLastYear = pctChange(cur.total, lastYear?.total)
  const monthName = (k: string) => monthBounds(k).label

  // Receipts not checked off against a bill: the month before the one shown.
  const { count: lastOpen } = await admin.from('expenses').select('id', { count: 'exact', head: true })
    .eq('company_id', companyId).gte('expense_date', monthBounds(prevYm).from).lte('expense_date', monthBounds(prevYm).to).is('statement_checked_at', null)
  const topMax = Math.max(1, ...top.map(t => t.total))

  const shownTotal = (expenses ?? []).reduce((s, e) => s + Number(e.amount), 0)
  const href = (t: string) => `/expenses${t || q ? '?' : ''}${new URLSearchParams({ ...(t ? { type: t } : {}), ...(q ? { q } : {}) })}`
  const filtered = !!(type || q)

  return (
    <div className="rp-page">
      <PageHeader
        title="Expenses & Receipts"
        description="Every receipt turned in by email or through the app: who sent it, what it was for and how it was paid."
        actions={<>
          <Link href="/expenses/new" className={buttonVariants()}><Plus />Add Receipt</Link>
        </>}
      />

      {/* Month picker */}
      <div className="mb-4 flex items-center gap-2">
        <Link href={monthHref(prevYm)} className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-label={`Show ${monthName(prevYm)}`}>‹ {monthName(prevYm).split(' ')[0].slice(0, 3)}</Link>
        <h2 className="min-w-40 text-center text-lg font-semibold text-foreground">{month.label}</h2>
        {ym < todayYm
          ? <Link href={monthHref(shift(ym, 1))} className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-label={`Show ${monthName(shift(ym, 1))}`}>{monthName(shift(ym, 1)).split(' ')[0].slice(0, 3)} ›</Link>
          : <span className="w-14" />}
        {ym !== todayYm && <Link href={monthHref(todayYm)} className="ml-1 text-xs font-medium text-primary hover:underline">Back to this month</Link>}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatTile className="[&_.rp-stat-value]:text-[1.75rem] max-sm:[&_.rp-stat-value]:text-2xl" value={dollars(cur.total)} label={`Spent in ${month.label.split(' ')[0]} · ${cur.receipts} receipts`} href={`/expenses/receipts?month=${ym}`} />
        <StatTile className="[&_.rp-stat-value]:text-[1.75rem] max-sm:[&_.rp-stat-value]:text-2xl"
          value={vsPrev == null ? '—' : `${vsPrev > 0 ? '+' : ''}${vsPrev}%`}
          label={prev ? `vs ${monthName(prevYm).split(' ')[0]} (${dollars(prev.total)})` : `No receipts on file for ${monthName(prevYm)}`} href={`/expenses/receipts?month=${prevYm}`} />
        <StatTile className="[&_.rp-stat-value]:text-[1.75rem] max-sm:[&_.rp-stat-value]:text-2xl"
          value={vsLastYear == null ? '—' : `${vsLastYear > 0 ? '+' : ''}${vsLastYear}%`}
          label={lastYear ? `vs ${monthName(lastYearYm)} (${dollars(lastYear.total)})` : `No receipts on file for ${monthName(lastYearYm)} yet`} href={lastYear ? `/expenses/receipts?month=${lastYearYm}` : undefined} />
        <StatTile className="[&_.rp-stat-value]:text-[1.75rem] max-sm:[&_.rp-stat-value]:text-2xl" value={lastOpen ?? 0} tone={lastOpen ? 'warning' : 'success'} label={`${monthName(prevYm).split(' ')[0]} receipts not checked off against a bill`} href={`/expenses/receipts?month=${prevYm}&show=open`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <SectionCard title={`Where it went · ${month.label}`} hint="Hover a slice or a line for its total">
          {groups.length ? <SpendDonut groups={groups} monthLabel={month.label} /> : <p className="py-8 text-center text-sm text-muted-foreground">No receipts on file for {month.label}.</p>}
        </SectionCard>
        <SectionCard title={`Biggest charges · ${month.label}`} hint="Job sites, trucks and overhead, largest first" action={<Link href={`/expenses/report`} className="font-medium text-primary hover:underline">Spending report</Link>}>
          {top.length ? (
            <ul className="rp-viz space-y-2">
              {top.map(t => (
                <li key={`${t.kind}|${t.label}`} className="grid grid-cols-[7rem_1fr_6rem] items-center gap-3 text-sm">
                  <span className="truncate">{t.kind === 'site' ? <SiteTag site={t.label} /> : t.kind === 'asset' ? <StatusPill tone="info">{t.label}</StatusPill> : <span className="text-foreground">{t.label}</span>}</span>
                  <span className="h-2.5 rounded-r-[4px] rounded-l-none" style={{ width: `${Math.max(2, (t.total / topMax) * 100)}%`, background: 'var(--viz-1)' }} aria-hidden />
                  <span className="text-right font-semibold tabular-nums text-foreground">{money(t.total)}<span className="ml-1 text-xs font-normal text-muted-foreground">·{t.count}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">Nothing charged yet.</p>}
        </SectionCard>
      </div>

      <SectionCard className="mb-6" title="Month by month" hint={compare.years.length > 1 ? `Each month next to the same month in ${compare.years.slice(0, -1).join(' and ')}` : 'Each month of the year; earlier years appear beside it as their receipts come in'}>
        <YearBars rows={compare.rows} years={compare.years} top={axis.top} step={axis.step} thisYear={thisYear} thisMonth={Number(ym.slice(5))} />
      </SectionCard>

      {/* Where to go from here */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {[
          { href: '/expenses/receipts', icon: ReceiptText, title: 'Receipts by payment type', body: 'TEC, Home Depot and vendor accounts by month. Check each receipt off against the bill.', show: true },
          { href: '/expenses/report', icon: BarChart3, title: 'Spending report', body: 'Totals by person, payment method, truck and type.', show: true },
          { href: '/expenses/cards', icon: CreditCard, title: 'Card & account audit', body: 'Any card or vendor account: duplicates, refunds and receipts that do not match the amount in the email.', show: canAuditCards(profile!.role) },
        ].filter(t => t.show).map(t => (
          <Link key={t.href} href={t.href} className="rp-card rp-card-link p-4 flex items-start gap-3">
            <span className="rounded-lg p-2 rp-icon-navy shrink-0"><t.icon className="size-5" /></span>
            <span>
              <span className="block font-semibold text-foreground">{t.title}</span>
              <span className="block text-xs text-muted-foreground mt-0.5">{t.body}</span>
            </span>
          </Link>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <FilterChip href={href('')} active={!type}>All</FilterChip>
        {TYPES.map(t => <FilterChip key={t} href={href(t)} active={type === t}>{TYPE_LABEL[t]}</FilterChip>)}
        <form method="GET" className="ml-auto flex w-full sm:w-auto gap-2">
          {type && <input type="hidden" name="type" value={type} />}
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <input name="q" defaultValue={q} placeholder="Vendor, job, person, what it was" className="rp-input !pl-8" />
          </div>
          <button type="submit" className={buttonVariants({ variant: 'outline' })}>Search</button>
        </form>
      </div>

      {!expenses?.length ? (
        <EmptyState icon={<ReceiptText />} action={filtered ? <Link href="/expenses" className="text-sm font-medium text-primary hover:underline">Clear the filter</Link> : undefined}>
          {filtered ? 'No receipts match that filter.' : 'No receipts yet. They show up here as crews email them in or add them in the app.'}
        </EmptyState>
      ) : (
        <div className="rp-card overflow-hidden">
          <DataTable>
            <thead>
              <tr>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Vendor / what it was</th>
                <th className="text-left px-4 py-2.5 hidden lg:table-cell">Sent by</th>
                <th className="text-left px-4 py-2.5">Charged to</th>
                <th className="text-left px-4 py-2.5 hidden sm:table-cell">Paid with</th>
                <th className="px-4 py-2.5 num">Amount</th>
                <th className="px-4 py-2.5 hidden md:table-cell">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map(e => {
                const to = chargedTo(e as never)
                const receipt = safeReceiptUrl(e.receipt_url)
                const amount = Number(e.amount)
                return (
                  <ClickableRow key={e.id} href={`/expenses/${e.id}`}>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{shortDate(e.expense_date)}</td>
                    <td className="px-4 py-3 min-w-48">
                      {/* Emailed receipts often have no vendor read yet: lead with what it was instead of a dash. */}
                      <p className="font-medium text-foreground">{e.vendor || e.description || 'No description'}</p>
                      {e.vendor && e.description && <p className="text-xs text-muted-foreground line-clamp-1">{e.description}</p>}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell whitespace-nowrap text-gray-700">{submitterLabel(e as never) ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {to.kind === 'site' ? <SiteTag site={to.label} />
                        : to.kind === 'asset' ? <StatusPill tone="info">{to.label}</StatusPill>
                        : <StatusPill>{to.label}</StatusPill>}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      {e.payment_method_code
                        ? <span className="font-mono text-xs font-semibold text-foreground">{e.payment_method_code}</span>
                        : <span className="text-xs text-muted-foreground">none</span>}
                      {e.statement_checked_at && <StatusPill tone="success" className="ml-2">On bill</StatusPill>}
                    </td>
                    <td className={`px-4 py-3 num font-semibold whitespace-nowrap ${amount < 0 ? 'text-info' : 'text-foreground'}`}>{money(amount)}</td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {receipt
                        ? <a href={receipt} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><FileText className="size-4" />Open</a>
                        : <span className="text-xs text-muted-foreground">none</span>}
                    </td>
                  </ClickableRow>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="bg-raised">
                <td colSpan={5} className="px-4 py-2.5 text-sm font-semibold text-gray-700 border-t border-border">
                  {(count ?? 0) > expenses.length
                    ? <>Newest {expenses.length} of {count}. <Link href="/expenses/receipts" className="text-primary hover:underline">Pick a month to see them all</Link></>
                    : `${expenses.length} receipt${expenses.length === 1 ? '' : 's'}`}
                </td>
                <td className="px-4 py-2.5 num font-bold text-foreground border-t border-border whitespace-nowrap">{money(shownTotal)}</td>
                <td className="hidden md:table-cell border-t border-border" />
              </tr>
            </tfoot>
          </DataTable>
        </div>
      )}
    </div>
  )
}
