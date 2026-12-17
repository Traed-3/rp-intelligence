/**
 * Receipts emailed to Construction Receipts → Expenses & Receipts.
 *
 * The inbox sync (lib/billing-inbox-sync.ts) files every email with an attachment from the
 * receipts mailbox (inbox key `constructionreceipts`) in billing_inbox_documents. Since 12/14/26 that is read from
 * receipts.rp@gmail.com, which gets a forwarded copy of everything sent to const.receipt.rp.
 * Nothing carried those into `expenses`, so the Expenses & Receipts page only ever showed what
 * was keyed in by hand. This pass turns each emailed receipt into one expense row:
 *
 *   "<amount> <CODE> <truck / site / job> <what it was for>"   e.g. "648.77 TEC 26941 rebar"
 *
 *   - submitted_by / submitter_name / submitter_email: whoever sent the email (lib/receipt-submitter.ts)
 *   - payment_method_code: the code after the amount (TEC, HDP, LWS, NOL, ICN …), linked to
 *     payment_methods when it's one of the company's codes
 *   - asset_id: a truck / unit number in the subject (O15, TT20, NN14, A1 …)
 *   - store_number + con_job_id + project_number: a site number (40013, SU-14765, global 11009)
 *   - receipt_url: the attachment, copied to the public `receipts` bucket like hand-entered receipts
 *
 * Idempotent: an expense remembers its source_document_id (unique), so re-running never duplicates.
 * Skipped: $0 packing slips, emails with no amount anywhere, and "Re:" replies to a receipt already on file.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { EXPENSE_ONLY_INBOXES, INBOX_BUCKET } from '@/lib/billing-inbox-sync'
import { resolveSubmitter, type Submitter } from '@/lib/receipt-submitter'


export const RECEIPT_INBOXES = ['constructionreceipts', 'rpreceipts'] as const
/** The mailbox name a receipt was emailed to, for the expense's notes. */
const INBOX_NAME: Record<string, string> = { constructionreceipts: 'Construction Receipts', rpreceipts: 'RP Receipts' }

export type ReceiptDoc = {
  id: string
  company_id: string
  inbox: string
  gmail_message_id: string
  gmail_thread_id: string | null
  sender: string | null
  sender_email: string | null
  subject: string | null
  received_at: string
  body_preview?: string | null
  kind: string | null
  vendor: string | null
  reference: string | null
  document_date: string | null
  primary_path: string | null
  attachments: { name: string; mime: string; path: string }[] | null
  extracted: { total?: number | null; vendor?: string | null; reference?: string | null; document_date?: string | null } | null
  extract_status: string | null
  /** the job the paperwork was tied to when it was filed (migration job_purchase_links.sql) */
  con_job_id?: string | null
}

export type ParsedReceipt = {
  isReply: boolean
  amount: number | null
  code: string | null
  /** what's left after amount + code: "26941 rebar, studs" */
  rest: string
  unit: string | null       // matched asset unit number (canonical spelling)
  store: string | null      // "40013", "SU-14765"
  description: string
}

const REPLY = /^\s*(?:(?:re|fwd?|fw)\s*:\s*)+/i
// "1,273.06", "105", "-201.75", "636.0O-" (typo'd O for 0, trailing minus = return), "00.00"
const AMOUNT = /^\s*(-?)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2})[oO]?)?\s*(-)?(?=[\s,\-–]|$)/
// Payment / account code right after the amount: TEC, HDP, LWS, NOL, ICN, SPT, J&J, SDSW, SPCO, SOURCE …
const CODE = /^[\s,\-–]*([A-Za-z][A-Za-z&]{1,5})(?=[\s,\-–.]|$)[\s,\-–]*/
// Typed with no spaces at all ("89.47TECPP16", "127.03TECFuel", "160TECRecert"): an amount stuck straight onto a
// three-letter code in capitals. Only tried when AMOUNT finds nothing.
const GLUED = /^\s*(-?)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?=[A-Z]{3})/
// Words crews start a description with when they skip the code ("168.46 UV LIGHT for ELL for A1").
const NOT_A_CODE = /^(for|the|and|of|to|on|re|fwd|shop|hotel|fuel|def|stock|work|paid|uv|light|home|lowes|concrete|global|dispenser|construction|permit|application|mke|husky|tool|tools|office|disposable|sheetz)$/i
const SU = /\bSU[\s-]?(\d{3,6}[A-Z]?)\b/i
const BRANDED = /\b(?:global|bp|sheetz|wawa|cpg|7-?eleven|store|site|job)[\s#:-]*(\d{4,6})\b/i
const FIVE = /(?<![\w./-])(\d{5})(?![\w/])/g
// A whole 5-digit number at the very start, no cents: "40037 TEC 64.84", "26860 Invoice ...".
const SITE_FIRST = /^\s*(\d{5})(?![\d.,])[\s,\-–]+(?=\S)/

const STD_UNIT = /^[A-Z]{1,3}\d{1,3}[A-Z]?$/i
const ODD_UNIT = /^(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{2,15}$/
const SHARED_BOX = /^(receipts\.rp|const\.receipt\.rp|constructionreceipts|maintenancereceipts?\.rp)@gmail\.com$/i
const WEEK_MS = 7 * 86_400_000
/** Inboxes whose sender Gmail confirmed before the email was filed (expenseSenderOk in lib/billing-inbox-sync.ts). Only
 *  there is a forwarded block's From line trusted: it is body text, so it counts only when the forwarder is proven. */
const SENDER_VERIFIED_INBOXES: ReadonlySet<string> = new Set(EXPENSE_ONLY_INBOXES)

/** "---------- Forwarded message --------- From: Austin Renner <arenner.rp@gmail.com>" → the original sender. */
export function forwardedSender(body: string | null | undefined): { name: string | null; email: string } | null {
  const m = (body ?? '').match(/-{3,}\s*Forwarded message\s*-{3,}\s*From:\s*([^<\n]*?)\s*<\s*([^\s<>@]+@[^\s<>]+?)\s*>/i)
  return m ? { name: m[1].replace(/["*]/g, '').trim() || null, email: m[2].toLowerCase() } : null
}

const html = (s: string | null | undefined) => (s ?? '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim()

/** Pulls amount, payment code, truck/unit and site number out of a receipt subject line. */
export function parseReceiptSubject(subject: string | null | undefined, unitNumbers: readonly string[]): ParsedReceipt {
  const raw = html(subject)
  const isReply = REPLY.test(raw)
  let rest = raw.replace(REPLY, '')

  // Site number typed first (Trae, 12/16/26: "40037 TEC 64.84" was imported as $40,037, "42870 TEC 11.35 ..." as $42,870):
  // a whole 5-digit number, then a code, then an amount = site, code, amount. A whole 5-digit number with no cents and
  // no code after it ("26860 Invoice Installed Wire") is a site too, never dollars; the receipt's own total is used.
  let siteFirst: string | null = null
  const lead = rest.match(SITE_FIRST)
  if (lead) {
    const after = rest.slice(lead[0].length)
    const c = after.match(CODE)
    const codeOk = c && !NOT_A_CODE.test(c[1]) && !unitNumbers.some(u => u.toUpperCase() === c[1].toUpperCase())
    // Only when the amount after the code has cents: "12000 TEC 32311 hotel" keeps 12000 as the amount.
    const amt = codeOk ? after.slice(c![0].length).match(AMOUNT) : null
    if (amt && amt[3] != null) { siteFirst = lead[1]; rest = `${amt[0].trim()} ${c![1]} ${lead[1]} ${after.slice(c![0].length + amt[0].length).trim()}`.trim() }
    else if (!codeOk && !/^\s*\$?\d/.test(after)) { siteFirst = lead[1]; rest = `${lead[1]} ${after.trim()}`.trim() }
  }

  let amount: number | null = null
  const noAmount = !!siteFirst && rest.startsWith(siteFirst)   // site first and no amount typed
  let m = noAmount ? null : rest.match(AMOUNT)
  const glued = !m && !noAmount && GLUED.test(rest)
  if (glued) m = rest.match(GLUED)
  if (m) {
    const n = Number(`${m[2].replace(/,/g, '')}.${m[3] ?? '0'}`)
    amount = m[1] === '-' || m[4] === '-' ? -n : n
    rest = rest.slice(m[0].length)
  }

  let code: string | null = null
  if (amount != null && glued) {
    code = rest.slice(0, 3)
    rest = rest.slice(3)
  } else if (amount != null) {
    const c = rest.match(CODE)
    if (c && !NOT_A_CODE.test(c[1]) && !unitNumbers.some(u => u.toUpperCase() === c[1].toUpperCase())) {
      code = c[1].toUpperCase()
      rest = rest.slice(c[0].length)
    }
  }
  rest = rest.replace(/^for\s+/i, '').trim()

  // Truck / unit: the longest unit number that appears as a whole word ("TT20" before "T20"). The shop's named units
  // ("DS F150 hose", "SAD", "FORKLIFT", "Denali") count too, but only spelled exactly as stored or in capitals, so a plain
  // word ("ds", "Fwd:", "grease interceptor") never picks a truck.
  const units = [...unitNumbers].filter(u => STD_UNIT.test(u) || ODD_UNIT.test(u)).sort((a, b) => b.length - a.length)
  let unit: string | null = null
  for (const u of units) {
    const hit = STD_UNIT.test(u)
      ? new RegExp(`(^|[^A-Za-z0-9])${u}([^A-Za-z0-9]|$)`, 'i').test(rest)
      : [u, u.toUpperCase()].some(w => new RegExp(`(^|[^A-Za-z0-9])${w}([^A-Za-z0-9:]|$)`).test(rest))
    if (hit) { unit = u; break }
  }

  let store: string | null = null
  const su = rest.match(SU)
  if (su) store = `SU-${su[1].toUpperCase()}`
  else {
    const b = rest.match(BRANDED)
    if (b) store = b[1]
    else {
      // A bare 5-digit 7-Eleven store number — but not a PO ("PO 24296") or a quantity ("x 40013 ft" never happens).
      for (const f of rest.matchAll(FIVE)) {
        const before = rest.slice(Math.max(0, (f.index ?? 0) - 4), f.index).toLowerCase()
        if (/po\s*#?\s*$/.test(before)) continue
        store = f[1]
        break
      }
    }
  }

  return { isReply, amount, code, rest, unit, store, description: rest }
}

/** What a receipt with no truck or site was for, from the crew's own words. Null = needs a truck/site/job. */
export function overheadBucket(description: string): string | null {
  const t = description.toLowerCase()
  // Disposables first: "Shop towels for disposable" is disposables stock, not shop stock.
  if (/\bdisposables?\b|\bgloves?\b|\bshop towels?\b|\brags\b/.test(t)) return 'Disposables'
  if (/\b(shop|bin|construction|dispenser|tool)\s*stock\b|\bbin restock\b|\brestock\b|\bfor (construction|stock)\s*$|^shop\b/.test(t)) return 'Shop stock'
  if (/\boffice\b|\bprinter\b|\bink\b|\bwrist pad\b|\bpost ?it\b|\bgraph paper\b/.test(t)) return 'Office'
  if (/\bdot\b|\bphysical\b|\bdrug test\b|\bcdl\b|\btraining\b|\bhard ?hat\b|\bapi\b/.test(t)) return 'Training / DOT / certs'
  if (/\bsubscription\b|\bsupabase\b|\banthropic\b|\bsoftware\b/.test(t)) return 'Software'
  if (/\bstorage units?\b/.test(t)) return 'Storage'
  if (/\btraffic\b|\bticket\b|\bcitation\b|\bfine\b/.test(t)) return 'Traffic ticket (policy review)'
  return null
}

const ymd = (iso: string) => {
  // received_at is UTC; the receipt day is Eastern time.
  const d = new Date(iso)
  return new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(0, 10)
}
const validDate = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null)
/** The date read off the receipt, unless it's a misread (after the email arrived, or months before it). */
export const plausibleDate = (read: string | null, receivedAt: string) => {
  const emailed = ymd(receivedAt)
  if (!read) return emailed
  const ok = (iso: string) => { const diff = (Date.parse(emailed) - Date.parse(iso)) / 86_400_000; return diff >= -2 && diff <= 120 }
  if (ok(read)) return read
  // Wrong year read off the paper (2024-09-24 on a receipt emailed 9/24/2026): keep month/day, use the email's year.
  const y = Number(emailed.slice(0, 4))
  for (const yr of [y, y - 1]) { const fixed = `${yr}${read.slice(4, 10)}`; if (ok(fixed)) return fixed }
  return emailed
}

export type ImportResult = { checked: number; imported: number; skipped: Record<string, number>; errors: string[]; rows?: unknown[] }

/**
 * Import emailed receipts into expenses.
 * @param opts.since  only docs received on/after this ISO date (default: 3 days back)
 * @param opts.until  only docs received before this ISO date
 * @param opts.apply  false = dry run (returns the rows it would insert)
 * @param opts.limit  max docs to look at in one call
 * @param opts.inbox  only this receipts inbox (a backfill of one feed leaves the other alone)
 */
export async function importReceiptExpenses(opts: { since?: string; until?: string; apply?: boolean; limit?: number; inbox?: string } = {}): Promise<ImportResult> {
  const admin = createAdminClient()
  const apply = opts.apply ?? true
  const since = opts.since ?? new Date(Date.now() - 3 * 86_400_000).toISOString()
  const out: ImportResult = { checked: 0, imported: 0, skipped: {}, errors: [], rows: apply ? undefined : [] }
  const skip = (why: string) => { out.skipped[why] = (out.skipped[why] ?? 0) + 1 }

  let q = admin.from('billing_inbox_documents')
    .select('id, company_id, inbox, gmail_message_id, gmail_thread_id, sender, sender_email, subject, received_at, kind, vendor, reference, document_date, primary_path, attachments, extracted, extract_status, con_job_id, body_preview')
    .in('inbox', opts.inbox && (RECEIPT_INBOXES as readonly string[]).includes(opts.inbox) ? [opts.inbox] : RECEIPT_INBOXES as unknown as string[])
    .gte('received_at', since)
    .order('received_at')
    .limit(opts.limit ?? 500)
  if (opts.until) q = q.lt('received_at', opts.until)
  const { data: docs, error } = await q
  if (error) throw new Error(error.message)
  if (!docs?.length) return out

  const companyIds = [...new Set(docs.map(d => d.company_id))]
  const ids = docs.map(d => d.id)
  const [{ data: done }, { data: assets }, { data: methods }] = await Promise.all([
    admin.from('expenses').select('source_document_id').in('source_document_id', ids),
    admin.from('assets').select('id, company_id, unit_number').in('company_id', companyIds),
    admin.from('payment_methods').select('id, company_id, code').in('company_id', companyIds),
  ])
  const imported = new Set((done ?? []).map(r => r.source_document_id))
  // Receipts keyed in by hand before this import existed (no source_document_id). A receipt split
  // across several assets is several rows, so compare against each row, each day's total, and any
  // "$123.45" total written in the notes.
  const { data: manual } = await admin.from('expenses').select('expense_date, amount, notes')
    .in('company_id', companyIds).is('source_document_id', null)
  const manualHits = (day: string, amt: number) => {
    const near = (manual ?? []).filter(r => Math.abs(Date.parse(r.expense_date) - Date.parse(day)) <= 4 * 86_400_000)
    const c = Math.round(Math.abs(amt) * 100)
    if (near.some(r => Math.round(Number(r.amount) * 100) === c)) return true
    const byDay = new Map<string, number>()
    for (const r of near) byDay.set(r.expense_date, (byDay.get(r.expense_date) ?? 0) + Math.round(Number(r.amount) * 100))
    if ([...byDay.values()].includes(c)) return true
    return near.some(r => [...(r.notes ?? '').matchAll(/\$(\d[\d,]*\.\d{2})/g)].some(m => Math.round(Number(m[1].replace(/,/g, '')) * 100) === c))
  }
  // Subjects already on file as an original (non-reply) receipt, so "Re: <same subject>" isn't a second charge.
  // Keyed on amount + description, so "Re: 168.46 TEC UV LIGHT…" still matches "168.46 UV LIGHT…".
  const unitList = (assets ?? []).map(a => a.unit_number).filter(Boolean) as string[]
  const subjectKey = (subject: string | null) => { const p = parseReceiptSubject(subject, unitList); return `${p.amount}|${p.rest.toLowerCase().replace(/\s+/g, ' ')}` }
  const originals = new Set(docs.filter(d => !REPLY.test(html(d.subject))).map(d => subjectKey(d.subject)))
  const submitters = new Map<string, Submitter>()
  const jobCache = new Map<string, { id: string; job_number: string | null } | null>()

  for (const d of docs as ReceiptDoc[]) {
    out.checked++
    if (imported.has(d.id)) { skip('already imported'); continue }
    try {
      const units = (assets ?? []).filter(a => a.company_id === d.company_id && a.unit_number).map(a => a.unit_number as string)
      const p = parseReceiptSubject(d.subject, units)
      const ex = d.extracted ?? {}
      const receiptTotal = typeof ex.total === 'number' ? ex.total : null

      if (p.isReply && originals.has(subjectKey(d.subject))) { skip('reply to a receipt on file'); continue }
      // "0.00 NOL bin restock" = a packing slip for an account order, not a charge.
      if (p.amount === 0) { skip('$0 packing slip'); continue }
      // "548.00 SCR 8 dispensers scrap yard - gave money to Peggy" = the scrap yard paying us: money in, not a charge.
      if (p.code === 'SCR') { skip('scrap-yard payment (money in)'); continue }
      const amount = p.amount ?? receiptTotal
      if (amount == null || amount === 0) { skip('no amount'); continue }

      // Who sent it. A forward from a shared receipts box credits whoever sent the original, but only someone on file
      // (an app login, HR record or contact): first the sender named in the forwarded block (verified inboxes only),
      // else the same receipt sent straight in by that person within a week. Anyone else and it stays with the box.
      const lookup = async (email: string | null, name: string | null) => {
        const k = `${d.company_id}|${(email ?? '').toLowerCase()}`
        let w = submitters.get(k)
        if (!w) { w = await resolveSubmitter(admin as never, d.company_id, email, name); submitters.set(k, w) }
        return w
      }
      let who = await lookup(d.sender_email, d.sender)
      if (SHARED_BOX.test(d.sender_email ?? '')) {
        const fwd = SENDER_VERIFIED_INBOXES.has(d.inbox) ? forwardedSender(d.body_preview) : null
        const fwdWho = fwd && !SHARED_BOX.test(fwd.email) ? await lookup(fwd.email, fwd.name) : null
        if (fwdWho?.known) who = fwdWho
        else {
          const base = subjectKey(d.subject), at = Date.parse(d.received_at)
          const orig = (docs as ReceiptDoc[]).find(o => o.id !== d.id && o.company_id === d.company_id && !SHARED_BOX.test(o.sender_email ?? '')
            && subjectKey(o.subject) === base && Math.abs(Date.parse(o.received_at) - at) <= WEEK_MS)
          const origWho = orig ? await lookup(orig.sender_email, orig.sender) : null
          if (origWho?.known) who = origWho
        }
      }
      const senderEmail = who.email ?? d.sender_email, senderName = who.name ?? d.sender

      const unit = p.unit ? (assets ?? []).find(a => a.company_id === d.company_id && a.unit_number?.toUpperCase() === p.unit!.toUpperCase()) : null
      let job: { id: string; job_number: string | null } | null = null
      // The database already worked out the job when the email was filed (site, PO number, the job's year).
      // Use that, so the expense and the paperwork always sit on the same job.
      if (d.con_job_id) {
        const { data: linked } = await admin.from('con_jobs').select('id, job_number').eq('id', d.con_job_id).eq('company_id', d.company_id).maybeSingle()
        job = linked ?? null
      }
      if (!job && p.store) {
        const jk = `${d.company_id}|${p.store}`
        if (!jobCache.has(jk)) {
          const docDay = plausibleDate(validDate(ex.document_date), d.received_at)
          const { data: jobs } = await admin.from('con_jobs')
            .select('id, job_number, date_received, project_start_date, stage')
            .eq('company_id', d.company_id).ilike('site_number', p.store)
            .order('date_received', { ascending: false, nullsFirst: false }).limit(10)
          // The job open on the receipt date: received on/before it, newest first; else the newest one.
          // Never a job that came in more than 45 days after the receipt: it did not exist yet (SU-700-26A, 11/19/26,
          // was collecting receipts from February and March). Such a receipt is charged to the site, not a job.
          const latest = new Date(new Date(`${docDay}T00:00:00Z`).getTime() + 45 * 86400000).toISOString().slice(0, 10)
          const pick = (jobs ?? []).find(j => (j.date_received ?? '0000') <= docDay)
            ?? (jobs ?? []).find(j => (j.date_received ?? '0000') <= latest) ?? null
          jobCache.set(jk, pick ? { id: pick.id, job_number: pick.job_number } : null)
        }
        job = jobCache.get(jk) ?? null
      }
      const bucket = unit || p.store ? null : overheadBucket(p.description)
      const pm = p.code ? (methods ?? []).find(m => m.company_id === d.company_id && m.code?.toUpperCase() === p.code) : null

      const row = {
        company_id: d.company_id,
        submitted_by: who.profileId,
        submitter_name: who.name,
        submitter_email: who.email,
        source_document_id: d.id,
        expense_date: plausibleDate(validDate(ex.document_date) ?? validDate(d.document_date), d.received_at),
        amount,
        description: p.description || html(d.subject) || null,
        vendor: html(ex.vendor ?? d.vendor) || null,
        expense_type: job ? 'project' : p.store ? 'store' : unit ? 'asset' : 'general',
        asset_id: unit?.id ?? null,
        store_number: p.store,
        project_number: job?.job_number ?? null,
        con_job_id: job?.id ?? null,
        payment_method_id: pm?.id ?? null,
        payment_method_code: p.code,
        category_custom: bucket,
        notes: [
          amount < 0 ? 'RETURN / CREDIT (negative amount in the email subject).' : null,
          !unit && !p.store && !bucket ? 'NEEDS A TRUCK, SITE OR JOB # — none in the email subject.' : null,
          `Emailed to ${INBOX_NAME[d.inbox] ?? 'Construction Receipts'} by ${who.name ?? senderName ?? senderEmail}${who.email ? ` <${who.email}>` : ''} on ${ymd(d.received_at)}.`,
          !d.attachments?.length ? 'No receipt photo was attached to the email; the amount is from the subject line.' : null,
          `Subject: ${html(d.subject)}`,
          receiptTotal != null && Math.abs(receiptTotal - amount) > 0.01 ? `Receipt total reads $${receiptTotal.toFixed(2)}.` : null,
          p.code && !pm ? `Code ${p.code} is not in Settings → Payment methods.` : null,
        ].filter(Boolean).join('\n'),
        ai_extracted: { source: 'billing_inbox', billing_doc_id: d.id, gmail_message_id: d.gmail_message_id, subject: html(d.subject), receipt_total: receiptTotal, reference: ex.reference ?? d.reference ?? null },
        receipt_url: null as string | null,
      }

      if (manualHits(row.expense_date, amount)) { skip('already keyed in by hand'); continue }

      if (!apply) { out.rows!.push(row); out.imported++; continue }

      // Copy the receipt image/PDF to the public receipts bucket (where hand-entered receipts live).
      const att = d.attachments?.find(a => a.path === d.primary_path) ?? d.attachments?.[0]
      if (att) {
        const { data: blob, error: dl } = await admin.storage.from(INBOX_BUCKET).download(att.path)
        if (!dl && blob) {
          // Unguessable name (the receipts bucket is public, like hand-entered receipts).
          const ext = (att.path.split('.').pop() ?? 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin'
          const dest = `inbox/${crypto.randomUUID()}.${ext}`
          const { error: up } = await admin.storage.from('receipts').upload(dest, blob, { contentType: att.mime, upsert: false })
          if (!up) row.receipt_url = admin.storage.from('receipts').getPublicUrl(dest).data.publicUrl
        }
      }

      const { error: insErr } = await admin.from('expenses').insert(row)
      if (insErr) {
        if (/duplicate key|unique/i.test(insErr.message)) { skip('already imported'); continue }
        throw new Error(insErr.message)
      }
      out.imported++
    } catch (e) {
      out.errors.push(`${d.id} (${html(d.subject).slice(0, 60)}): ${(e as Error).message}`)
    }
  }
  return out
}
