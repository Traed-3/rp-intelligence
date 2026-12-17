import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'
import { StatusPill } from '@/components/ui/status-pill'
import { chargedTo, expenseTypeLabel } from '@/lib/expense-display'
import { canCheckReceipts, money, shortDate } from '@/lib/receipt-report'
import { ChargeEditor, type TruckOption } from '@/components/expenses/charge-editor'
import { loadChargeHints, looksLikeFuel } from '@/lib/charge-suggest'
import { submitterLabel } from '@/lib/receipt-submitter'
import { safeReceiptUrl } from '@/lib/receipt-url'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === '' || children === false) return null
  return (
    <div className="flex items-start justify-between gap-6 py-2.5 border-b border-hairline last:border-0">
      <dt className="rp-label pt-0.5 shrink-0">{label}</dt>
      <dd className="text-sm font-medium text-foreground text-right whitespace-pre-line">{children}</dd>
    </div>
  )
}

export default async function ExpenseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user!.id).single()

  const { data: expense } = await admin
    .from('expenses')
    .select('*, assets(unit_number, make, model), profiles!expenses_submitted_by_fkey(full_name), repair_tickets(ticket_number, title), con_jobs(site_number, work_order_number), expense_categories(name)')
    .eq('id', id)
    .eq('company_id', profile!.company_id)
    .single()

  if (!expense) notFound()

  // The email it came in with (receipts sent to Construction Receipts), so the wording the crew typed is on hand.
  type Reply = { at?: string; from?: string; from_email?: string; text?: string }
  type Attachment = { name?: string; size?: number }
  const { data: email } = expense.source_document_id
    ? await admin.from('billing_inbox_documents')
        .select('sender, sender_email, subject, received_at, body_preview, attachments, thread_replies')
        .eq('id', expense.source_document_id).eq('company_id', profile!.company_id).maybeSingle()
    : { data: null }
  const replies: Reply[] = Array.isArray(email?.thread_replies) ? email.thread_replies : []
  const attachments: Attachment[] = Array.isArray(email?.attachments) ? email.attachments : []
  const when = (iso: string | null | undefined) => iso
    ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : null
  const body = (email?.body_preview ?? '').trim()
  // Only a link into our own receipts storage is opened, framed or shown.
  const receiptUrl = safeReceiptUrl(expense.receipt_url)
  const to = chargedTo(expense)
  const amount = Number(expense.amount)
  const truck = expense.expense_type === 'asset' ? [expense.assets?.make, expense.assets?.model].filter(Boolean).join(' ') : ''
  const category = expense.expense_categories?.name ?? expense.category_custom
  const canEdit = canCheckReceipts(profile!.role)
  const hint = to.kind === 'asset' && !looksLikeFuel(expense)
    ? (await loadChargeHints(admin, profile!.company_id, [{ id: expense.id, date: expense.expense_date, profileId: expense.submitted_by, email: expense.submitter_email }])).get(expense.id)
    : undefined
  let trucks: TruckOption[] = []
  if (canEdit) {
    const { data } = await admin.from('assets').select('id, unit_number').eq('company_id', profile!.company_id).not('unit_number', 'is', null).order('unit_number').limit(500)
    trucks = (data ?? []).map(a => ({ id: a.id as string, unit: a.unit_number as string }))
  }

  return (
    <div className="rp-page max-w-3xl">
      <PageHeader
        crumbs={[{ label: 'Expenses', href: '/expenses' }, { label: 'Receipt' }]}
        title={money(amount)}
        description={`${expense.vendor || expense.description || 'No vendor'} · ${shortDate(expense.expense_date)}`}
        actions={<>
          {amount < 0 && <StatusPill tone="info">Return / credit</StatusPill>}
          {expense.statement_checked_at
            ? <StatusPill tone="success" dot>On the bill</StatusPill>
            : <StatusPill tone="warning" dot>Not checked off</StatusPill>}
          {expense.payment_method_code && <span className="rp-site-tag !text-sm !py-1.5 !px-2.5 font-semibold">{expense.payment_method_code}</span>}
        </>}
      />

      <div className="space-y-5">
        <SectionCard title="Details">
          <dl>
            <Row label="Sent by">{submitterLabel(expense)}</Row>
            <Row label="Email">{expense.submitter_name ? expense.submitter_email : null}</Row>
            <Row label="Charged to">
              <span className="inline-flex items-start gap-2">
                {to.kind !== 'overhead' && <span className="text-xs font-normal text-muted-foreground">{expenseTypeLabel(expense.expense_type)}</span>}
                <ChargeEditor id={expense.id} label={to.label} kind={to.kind} hint={hint} canEdit={canEdit} trucks={trucks} assetId={expense.asset_id} />
              </span>
              {truck && <span className="block text-xs font-normal text-muted-foreground mt-0.5">{truck}</span>}
            </Row>
            <Row label="Category">{to.kind === 'overhead' ? null : category}</Row>
            <Row label="What it was">{expense.description}</Row>
            <Row label="Vendor">{expense.vendor}</Row>
            <Row label="Paid with">{[expense.payment_method_code, expense.card_last4 ? `card …${expense.card_last4}` : null].filter(Boolean).join(' · ')}</Row>
            {expense.is_fuel && <Row label="Fuel">{[expense.gallons != null ? `${Number(expense.gallons).toFixed(2)} gal` : null, expense.odometer != null ? `${Number(expense.odometer).toLocaleString()} miles` : null, expense.oil_level != null ? `oil level ${expense.oil_level}` : null].filter(Boolean).join(' · ') || 'Fuel receipt'}</Row>}
            <Row label="Notes">{expense.notes}</Row>
            {expense.repair_tickets && (
              <Row label="Repair ticket">
                <Link href={`/tickets/${expense.repair_ticket_id}`} className="text-primary hover:underline">{expense.repair_tickets.ticket_number}</Link>
              </Row>
            )}
            {expense.con_jobs && (
              <Row label="Project">
                <Link href={`/construction/jobs/${expense.con_job_id}`} className="text-primary hover:underline">{expense.con_jobs.site_number ?? 'Open the project'}</Link>
              </Row>
            )}
          </dl>
        </SectionCard>

        {email && (
          <SectionCard title="Email it came in with">
            <dl>
              <Row label="From">{[email.sender, email.sender_email ? `<${email.sender_email}>` : null].filter(Boolean).join(' ')}</Row>
              <Row label="Received">{when(email.received_at)}</Row>
              <Row label="Subject">{email.subject}</Row>
              <Row label="Message">{body || <span className="font-normal text-muted-foreground">Nothing typed in the email, only the subject.</span>}</Row>
              <Row label="Attached">{attachments.map(a => a.name).filter(Boolean).join('\n')}</Row>
            </dl>
            {replies.length > 0 && (
              <div className="mt-3 pt-3 border-t border-hairline space-y-2">
                <p className="rp-label">Replies on the email</p>
                {replies.map((r, i) => (
                  <div key={i} className="text-sm">
                    <p className="text-xs text-muted-foreground">{r.from || r.from_email || 'Unknown'}{r.at ? ` · ${when(r.at)}` : ''}</p>
                    <p className="text-foreground whitespace-pre-line">{(r.text ?? '').trim()}</p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        )}

        {receiptUrl && (
          <SectionCard
            title="Receipt"
            action={<a href={receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><ExternalLink className="size-3.5" />Open in a new tab</a>}
          >
            {/\.pdf(\?|$)/i.test(receiptUrl) ? (
              <iframe src={receiptUrl} title="Receipt" referrerPolicy="no-referrer" className="w-full h-[70vh] rounded-lg border border-border" />
            ) : (
              <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={receiptUrl} alt="Receipt" className="max-w-full rounded-lg border border-border" />
              </a>
            )}
          </SectionCard>
        )}
      </div>
    </div>
  )
}
