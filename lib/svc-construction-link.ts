/**
 * Service call ↔ construction job link.
 *
 * A service call that needs construction work (a quote, a repair project) is handed to
 * econstruction.rp, becomes a con_jobs row, and from then on construction — not the tech's
 * "COMPLETE" email — is the source of truth for whether the work is done. The link is the
 * WO# on the job (con_jobs.work_order_number, set by "Start construction job" on a call or
 * by the master-schedule import).
 *
 * Pure DB reads — no Gmail — so it is cheap enough to run on every sync tick.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { CON_DONE_STAGES, CON_ACTIVE_STAGES, CON_STAGE_LABEL } from '@/lib/con-stage'

type Admin = ReturnType<typeof createAdminClient>

export { CON_DONE_STAGES, CON_ACTIVE_STAGES, CON_STAGE_LABEL }

export type ConstructionLink = {
  jobId: string
  jobNumber: string | null
  siteNumber: string | null
  stage: string
  statusDetail: string | null
  /** When the job reached its current done stage (stage history), else its last update. Only meaningful for done stages. */
  doneAt: string | null
  updatedAt: string | null
}

const WO_TOKEN = /\b(?:WOT|FWKD)\d+\b/gi

/** Every WO# written in a free-text work-order field ("WOT0061857-WOT0059119", "WOT1407564 New"). */
export function woTokens(text: string | null | undefined): string[] {
  return Array.from(new Set((text ?? '').match(WO_TOKEN)?.map(t => t.toUpperCase()) ?? []))
}

/**
 * WO# → the construction job carrying it (most recently updated wins if two jobs share one).
 * Only jobs with a WO# in `work_order_number` can link; the rest of the 1,500 construction jobs
 * were never tied to a service call.
 */
export async function loadConstructionLinks(admin: Admin, companyId: string): Promise<Map<string, ConstructionLink>> {
  const { data: jobs } = await admin
    .from('con_jobs')
    .select('id, job_number, site_number, stage, status_detail, work_order_number, updated_at')
    .eq('company_id', companyId)
    .not('work_order_number', 'is', null)

  const out = new Map<string, ConstructionLink>()
  const rows = (jobs ?? []).filter(j => woTokens(j.work_order_number).length)
  if (!rows.length) return out

  const doneIds = rows.filter(j => (CON_DONE_STAGES as readonly string[]).includes(j.stage)).map(j => j.id)
  const doneAtByJob = new Map<string, string>()
  if (doneIds.length) {
    const { data: hist } = await admin
      .from('con_job_stage_history')
      .select('job_id, to_stage, changed_at')
      .in('job_id', doneIds)
      .in('to_stage', CON_DONE_STAGES as unknown as string[])
      .order('changed_at', { ascending: true })
    // earliest move into any done stage = when the work was finished
    for (const h of hist ?? []) if (!doneAtByJob.has(h.job_id)) doneAtByJob.set(h.job_id, h.changed_at)
  }

  for (const j of rows) {
    const link: ConstructionLink = {
      jobId: j.id,
      jobNumber: j.job_number,
      siteNumber: j.site_number,
      stage: j.stage,
      statusDetail: j.status_detail,
      doneAt: (CON_DONE_STAGES as readonly string[]).includes(j.stage) ? (doneAtByJob.get(j.id) ?? j.updated_at) : null,
      updatedAt: j.updated_at,
    }
    for (const wo of woTokens(j.work_order_number)) {
      const prev = out.get(wo)
      if (!prev || (link.updatedAt ?? '') > (prev.updatedAt ?? '')) out.set(wo, link)
    }
  }
  return out
}

// ── Calls emailed to construction ───────────────────────────────────────────────

/**
 * A call emailed to econstruction.rp (a service manager forwarding the dispatch, construction replying on it)
 * is in construction's hands before any job carries its WO#; some never get a job at all. Trae, 12/15/26:
 * "make sure the dashboard shows the calls to construction".
 */
export type EmailHandoff = {
  /** First company email in econstruction with this WO# in the subject = when it was handed over. */
  firstAt: string
  lastAt: string
  /** Who sent that first email (display name, else the address). */
  sentBy: string | null
  emails: number
}

export const ECONSTRUCTION_ADDRESS = 'econstruction.rp@gmail.com'
/** Company mailboxes that are not anyone's login. */
const COMPANY_MAILBOXES = new Set(['rpdispatcher@gmail.com', 'rpinvoicing@gmail.com'])

export type HandoffMessage = {
  subject: string | null; from_addr: string | null; from_name: string | null; date: string | null
  /** econstruction sent it itself (Gmail's own SENT label, so it cannot be faked by a From line). */
  sent?: boolean | null
  labels?: string[] | null
}

/**
 * Only mail econstruction sent itself, or mail from a staff address on file (logins, employee contact cards, service
 * techs) or a company mailbox. A look-alike address ("anyone.rp@gmail.com" is free to sign up for) or a customer or
 * vendor writing about a WO# is not a hand-off. Spam and trash never count.
 */
export function isTrustedHandoff(m: HandoffMessage, staff: ReadonlySet<string>): boolean {
  if ((m.labels ?? []).some(l => l === 'SPAM' || l === 'TRASH')) return false
  if (m.sent) return true
  const a = (m.from_addr ?? '').trim().toLowerCase()
  return a !== ECONSTRUCTION_ADDRESS && (COMPANY_MAILBOXES.has(a) || staff.has(a))
}

/** WO# → hand-off, from econstruction messages (any order). Pure, so it is tested on its own. */
export function handoffsFrom(messages: HandoffMessage[], staff: ReadonlySet<string>): Map<string, EmailHandoff> {
  const out = new Map<string, EmailHandoff>()
  const sorted = messages.filter(m => m.date && isTrustedHandoff(m, staff)).sort((a, b) => a.date!.localeCompare(b.date!))
  for (const m of sorted) {
    for (const wo of woTokens(m.subject)) {
      const prev = out.get(wo)
      if (prev) { prev.lastAt = m.date!; prev.emails++; continue }
      out.set(wo, { firstAt: m.date!, lastAt: m.date!, sentBy: m.from_name?.trim() || m.from_addr?.trim().toLowerCase() || null, emails: 1 })
    }
  }
  return out
}

/** Every staff address on file: logins, employee contact cards and service techs (former ones too: their old mail still counts). */
export async function loadStaffAddresses(admin: Admin, companyId: string): Promise<Set<string>> {
  const [{ data: logins }, { data: cards }, { data: techs }] = await Promise.all([
    admin.from('profiles').select('email').eq('company_id', companyId),
    admin.from('con_contacts').select('email').eq('company_id', companyId).eq('kind', 'employee'),
    admin.from('svc_technicians').select('personal_email').eq('company_id', companyId),
  ])
  const out = new Set<string>()
  for (const e of [...(logins ?? []).map(r => r.email), ...(cards ?? []).map(r => r.email), ...(techs ?? []).map(r => r.personal_email)]) {
    const a = String(e ?? '').trim().toLowerCase()
    if (a.includes('@')) out.add(a)
  }
  return out
}

/**
 * Calls emailed to econstruction, read from RPMail's index of that mailbox (`rpmail_messages`, kept current
 * every 5 minutes; no Gmail call). `wo` narrows it to one call (the call page); otherwise the last `days` days.
 * Empty when the mailbox is not connected to RPMail.
 */
export async function loadEmailHandoffs(admin: Admin, companyId: string, opts: { wo?: string; days?: number } = {}): Promise<Map<string, EmailHandoff>> {
  const wo = opts.wo ? woTokens(opts.wo)[0] : undefined
  if (opts.wo && !wo) return new Map()
  const { data: boxes } = await admin.from('rpmail_mailboxes').select('id').eq('company_id', companyId).eq('address', ECONSTRUCTION_ADDRESS)
  const ids = (boxes ?? []).map(b => b.id as string)
  if (!ids.length) return new Map()

  const since = new Date(Date.now() - (opts.days ?? 365) * 24 * 60 * 60 * 1000).toISOString()
  const staffPromise = loadStaffAddresses(admin, companyId)
  const rows: HandoffMessage[] = []
  const PAGE = 1000
  for (let from = 0; from < 20 * PAGE; from += PAGE) {
    let q = admin.from('rpmail_messages').select('subject, from_addr, from_name, date, sent, labels').in('mailbox_id', ids)
    q = wo ? q.ilike('subject', `%${wo}%`) : q.or('subject.ilike.%WOT%,subject.ilike.%FWKD%').gte('date', since)
    const { data, error } = await q.order('date', { ascending: true }).range(from, from + PAGE - 1)
    if (error || !data?.length) break
    rows.push(...(data as HandoffMessage[]))
    if (data.length < PAGE) break
  }
  const all = handoffsFrom(rows, await staffPromise)
  if (!wo) return all
  const one = all.get(wo)
  return one ? new Map([[wo, one]]) : new Map()
}
