'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { receiptReportViewer } from '@/lib/receipt-report'
import { chargedTo } from '@/lib/expense-display'
import { siteKey } from '@/lib/tank-charts'

/** Tick (or un-tick) receipts as found on the bill / statement. */
export async function setStatementChecked(ids: string[], checked: boolean): Promise<{ error?: string }> {
  const viewer = await receiptReportViewer()
  if (!viewer?.allowed || !viewer.canCheck) return { error: 'Only owners, managers and office staff can check receipts off.' }
  const clean = (Array.isArray(ids) ? ids : []).filter(v => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)).slice(0, 2000)
  if (!clean.length) return {}
  const patch = checked
    ? { statement_checked_at: new Date().toISOString(), statement_checked_by: viewer.id }
    : { statement_checked_at: null, statement_checked_by: null }
  const admin = createAdminClient()
  for (let i = 0; i < clean.length; i += 200) {
    const { error } = await admin.from('expenses').update(patch).eq('company_id', viewer.company_id).in('id', clean.slice(i, i + 200))
    if (error) return { error: error.message }
  }
  revalidatePath('/expenses/receipts')
  return {}
}

// ── Change what a receipt was charged to ─────────────────────────────────────
// Trae, 12/16/26: a tech puts his truck number on blades bought for a job; the office moves it to the job.
// Same people who tick receipts off (RECEIPT_CHECK_ROLES). A site with a job on file goes on that job
// (so it shows in the job's Cost Summary); a site with no job is kept as a store number.

export type ChargeChoice =
  | { kind: 'site'; site: string }
  | { kind: 'asset'; assetId: string }
  | { kind: 'shop' }

const CLOSED_STAGE = /closed|complete|cancel|lost|void|dead|archive/i

export async function setExpenseCharge(id: string, choice: ChargeChoice): Promise<{ error?: string; label?: string }> {
  const viewer = await receiptReportViewer()
  if (!viewer?.allowed || !viewer.canCheck) return { error: 'Only owners, managers and office staff can change what a receipt is charged to.' }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return { error: 'That receipt was not found.' }
  const admin = createAdminClient()
  const { data: exp } = await admin.from('expenses')
    .select('id, expense_date, expense_type, asset_id, store_number, project_number, con_job_id, category_custom, assets(unit_number), con_jobs(site_number)')
    .eq('id', id).eq('company_id', viewer.company_id).maybeSingle()
  if (!exp) return { error: 'That receipt was not found.' }

  const clear = { asset_id: null, store_number: null, project_number: null, con_job_id: null }
  let patch: Record<string, unknown>
  let label: string

  if (choice?.kind === 'asset') {
    if (typeof choice.assetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(choice.assetId)) return { error: 'Pick a truck.' }
    const { data: asset } = await admin.from('assets').select('id, unit_number').eq('id', choice.assetId).eq('company_id', viewer.company_id).maybeSingle()
    if (!asset) return { error: 'That truck was not found.' }
    patch = { ...clear, expense_type: 'asset', asset_id: asset.id }
    label = asset.unit_number ?? 'truck'
  } else if (choice?.kind === 'site') {
    const site = String(choice.site ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const key = siteKey(site)
    if (!site || !key) return { error: 'Type the site or store number.' }
    // Jobs at that site: the receipt's year first, then a job still open, then the newest.
    const digits = key.replace(/\D/g, '')
    const { data: jobs } = await admin.from('con_jobs')
      .select('id, site_number, stage, job_number, created_at, project_start_date, date_received')
      .eq('company_id', viewer.company_id).ilike('site_number', `%${digits || key}%`).limit(200)
    const year = String(exp.expense_date).slice(0, 4)
    const yearOf = (j: { project_start_date: string | null; date_received: string | null; created_at: string }) =>
      String(j.project_start_date ?? j.date_received ?? j.created_at).slice(0, 4)
    const job = (jobs ?? [])
      .filter(j => siteKey(j.site_number) === key)
      .sort((a, b) =>
        Number(yearOf(b) === year) - Number(yearOf(a) === year)
        || Number(!CLOSED_STAGE.test(b.stage ?? '')) - Number(!CLOSED_STAGE.test(a.stage ?? ''))
        || String(b.created_at).localeCompare(String(a.created_at)))[0]
    patch = job
      ? { ...clear, expense_type: 'project', con_job_id: job.id, project_number: job.job_number ?? job.site_number }
      : { ...clear, expense_type: 'store', store_number: site }
    label = job?.site_number ?? site
  } else if (choice?.kind === 'shop') {
    patch = { ...clear, expense_type: 'general' }
    label = 'Shop Stock'
  } else {
    return { error: 'Pick what it was charged to.' }
  }

  const { error } = await admin.from('expenses').update(patch).eq('id', id).eq('company_id', viewer.company_id)
  if (error) return { error: error.message }
  const before = chargedTo(exp as never).label
  await admin.from('activity_log').insert({
    company_id: viewer.company_id,
    actor_id: viewer.id,
    action: 'expense_charge_changed',
    entity_type: 'expense',
    entity_id: id,
    details: { from: before, to: label },
  })
  revalidatePath('/expenses/receipts')
  revalidatePath('/expenses')
  revalidatePath(`/expenses/${id}`)
  return { label }
}
