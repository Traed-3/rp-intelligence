/**
 * Trailer & Equipment Log — the reading pass. Every email RPMail has indexed for the Trailer Log mailbox
 * (etrailerlog@gmail.com, rpmail_messages) that has not been read yet becomes equipment_moves rows (lib/equipment-log.ts
 * says what each subject means). Nothing here calls Gmail or Claude: the subject, sender, date, site and "has a file"
 * are already in the RPMail index, so a pass is a few database reads and one insert.
 *
 * Runs from GET /api/billing/inbox-sync?pass=trailers (pg_cron `equipment-log-sync`, every 5 minutes, two minutes after
 * RPMail's own sync). Idempotent: one row per (message, unit) with a unique source_key, and a message that has any row is
 * never read again. Mail the app sent itself (a PTI finished on /forms/pre-trip) is skipped: the app already logged it.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { resolveSubmitter, type Submitter } from '@/lib/receipt-submitter'
import { NOT_CREW_SENDER, readLogEmail, TRAILER_LOG_ADDRESS, type LogAsset } from '@/lib/equipment-log'

type Admin = ReturnType<typeof createAdminClient>

/** Mail from the app itself (Resend). Those PTIs were logged when they were finished. */
const APP_SENDERS = /@rpintelligence\.app$/i

export type LogSyncResult = { mailbox: string | null; read: number; rows: number; skipped: number; review: number; error?: string }

export async function loadLogAssets(admin: Admin, companyId: string): Promise<LogAsset[]> {
  const { data } = await admin.from('assets').select('id, unit_number, email_aliases, asset_types(name)').eq('company_id', companyId)
  return (data ?? []).filter(a => a.unit_number).map(a => ({
    id: a.id as string, unit_number: a.unit_number as string, email_aliases: (a.email_aliases as string[] | null) ?? null,
    type: (a.asset_types as unknown as { name: string | null } | null)?.name ?? null,
  }))
}

/** Five-digit store numbers on file (con_sites + the 7-Eleven directory), so "40103" in a subject reads as a job. */
export async function loadStoreNumbers(admin: Admin, companyId: string): Promise<Set<string>> {
  const out = new Set<string>()
  const add = (rows: { site_number: string | null }[] | null) => {
    for (const r of rows ?? []) { const n = (r.site_number ?? '').trim(); if (/^\d{5}$/.test(n)) out.add(n) }
  }
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('con_sites').select('site_number').eq('company_id', companyId).range(from, from + 999)
    add(data); if (!data || data.length < 1000) break
  }
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('con_directory_sites').select('site_number').range(from, from + 999)
    add(data); if (!data || data.length < 1000) break
  }
  return out
}

export async function syncEquipmentLog(opts: { limit?: number; budgetMs?: number } = {}): Promise<LogSyncResult> {
  const admin = createAdminClient()
  const started = Date.now()
  const budget = opts.budgetMs ?? 40_000
  const limit = Math.min(opts.limit ?? 600, 2000)
  const out: LogSyncResult = { mailbox: null, read: 0, rows: 0, skipped: 0, review: 0 }

  const { data: box } = await admin.from('rpmail_mailboxes').select('id, company_id').ilike('address', TRAILER_LOG_ADDRESS).maybeSingle()
  if (!box) return { ...out, error: 'The Trailer Log mailbox is not in RPMail' }
  out.mailbox = box.id
  const companyId = box.company_id as string

  // Messages already read (any row for them). A few thousand ids at most.
  const seen = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('equipment_moves').select('gmail_id').eq('mailbox_id', box.id).not('gmail_id', 'is', null).range(from, from + 999)
    for (const r of data ?? []) seen.add(r.gmail_id as string)
    if (!data || data.length < 1000) break
  }

  const [assets, stores] = await Promise.all([loadLogAssets(admin, companyId), loadStoreNumbers(admin, companyId)])
  const isSite = (n: string) => stores.has(n)
  const people = new Map<string, Submitter>()
  const who = async (addr: string | null, name: string | null): Promise<Submitter> => {
    const key = (addr ?? '').toLowerCase()
    if (!people.has(key)) people.set(key, await resolveSubmitter(admin, companyId, addr, name))
    return people.get(key)!
  }

  // Oldest first, so a trailer's rows go in the order they happened.
  for (let from = 0; out.read < limit && Date.now() - started < budget; from += 500) {
    const { data: msgs, error } = await admin.from('rpmail_messages')
      .select('gmail_id, thread_id, date, from_name, from_addr, subject, snippet, has_att, site, sent')
      .eq('mailbox_id', box.id).order('date', { ascending: true }).range(from, from + 499)
    if (error) return { ...out, error: error.message }
    if (!msgs?.length) break
    const rows: Record<string, unknown>[] = []
    for (const m of msgs) {
      if (seen.has(m.gmail_id as string)) continue
      if (out.read >= limit) break
      out.read++
      seen.add(m.gmail_id as string)
      const fromAddr = (m.from_addr as string | null)?.toLowerCase() ?? null
      const base = {
        company_id: companyId, mailbox_id: box.id, gmail_id: m.gmail_id, thread_id: m.thread_id,
        happened_at: m.date, source: 'email', subject: (m.subject as string | null)?.slice(0, 300) ?? null,
        snippet: (m.snippet as string | null)?.slice(0, 300) ?? null, has_att: !!m.has_att, site: (m.site as string | null) ?? null,
      }
      const marker = (why: string) => {
        // Keep one set-aside row so the message is not read again.
        rows.push({ ...base, kind: 'note', asset_id: null, source_key: `gmail:${box.id}:${m.gmail_id}:skip`, dismissed_at: new Date().toISOString(), note: why })
        out.skipped++
      }
      if (fromAddr && APP_SENDERS.test(fromAddr)) { marker('Sent by RP Intelligence (logged when the PTI was finished)'); continue }
      if (fromAddr && NOT_CREW_SENDER.test(fromAddr)) { marker('Not a crew email (Google notice)'); continue }
      const fromMailbox = !!m.sent || fromAddr === TRAILER_LOG_ADDRESS
      const sender = fromMailbox ? { profileId: null, name: (m.from_name as string | null) || 'Trailer Log', email: fromAddr } : await who(fromAddr, m.from_name as string | null)
      const read = readLogEmail({ subject: m.subject as string | null, has_att: !!m.has_att, site: m.site as string | null, fromMailbox }, assets, isSite)
      const keys = new Set<string>()
      for (const r of read) {
        if (r.review) out.review++
        const key = `gmail:${box.id}:${m.gmail_id}:${r.asset_id ?? r.unit_text ?? 'none'}`
        if (keys.has(key)) continue
        keys.add(key)
        rows.push({
          ...base, site: r.site ?? base.site, asset_id: r.asset_id, unit_text: r.unit_text, kind: r.kind, with_asset_id: r.with_asset_id,
          review: r.review, dismissed_at: r.dismiss ? new Date().toISOString() : null, note: r.dismiss,
          person_id: sender.profileId, person_name: sender.name, person_email: sender.email, source_key: key,
        })
      }
    }
    if (rows.length) {
      const { error: insErr } = await admin.from('equipment_moves').upsert(rows, { onConflict: 'source_key', ignoreDuplicates: true })
      if (insErr) return { ...out, error: insErr.message }
      out.rows += rows.length
    }
    if (msgs.length < 500) break
  }
  return out
}
