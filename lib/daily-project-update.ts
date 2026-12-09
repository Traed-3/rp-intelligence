/**
 * Forms -> Daily Project Update: the crew's end-of-day update on a job, saved on the job's Daily Updates tab and
 * emailed to the Construction Department mailbox (econstruction) the way the crews email it by hand today:
 * subject "<site> update <what it was>", the work performed as the message, the photos attached.
 * Pure rules only (no database, no email), so the form, the actions and the tests read the same thing.
 */

/** Where the update goes unless the person changes it. Updates carry no pricing, so this mailbox is safe. */
export const DAILY_UPDATE_EMAIL_TO = 'econstruction.rp@gmail.com'
/** The header the email carries, so the econstruction mail reader knows the update is already on the job. */
export const DAILY_UPDATE_HEADER = 'X-RP-Daily-Update'
export const MAX_UPDATE_PHOTOS = 12
export const MAX_RECIPIENTS = 10
/** Resend takes 40 MB per email; stay well under it. */
export const MAX_ATTACH_BYTES = 22 * 1024 * 1024

export type UpdateTech = { name: string; initials?: string | null; hours: number }

export type UpdateEmailInput = {
  siteNumber: string | null
  jobNumber: string | null
  scope: string | null
  about: string | null
  workDate: string // YYYY-MM-DD
  work: string
  stillToDo: string | null
  returnNeeded: boolean
  techs: UpdateTech[]
  notes: string | null
  sentBy: string | null
  updateNumber: string | null
  photoCount: number
  hasTicket: boolean
  /** Photos that were too big to attach; they are still on the job. */
  leftOff?: number
}

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

/** "12/9/26" from 2026-12-09 (never through Date, which would shift the day by time zone). */
export function shortDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1].slice(2)}` : ymd
}

/**
 * The crews' own subject line: "SU-8001 update day 15", "40305 update". The site comes first so the mailbox sorts by
 * store, and the word "update" stays in it. A word the tech typed is not repeated ("update" typed again is dropped).
 */
export function updateSubject(siteNumber: string | null, jobNumber: string | null, about: string | null): string {
  const site = tidy(siteNumber) || tidy(jobNumber) || 'Job'
  const what = tidy(about).replace(/^update\b[\s:\-]*/i, '').replace(/[\s:\-]*\bupdate$/i, '').slice(0, 80)
  return [site, 'update', what].filter(Boolean).join(' ')
}

/** Addresses typed in the "Email this update to" box: commas, semicolons, spaces or new lines between them. */
export function parseRecipients(raw: string | null | undefined): { to: string[]; bad: string[] } {
  const seen = new Set<string>()
  const to: string[] = []
  const bad: string[] = []
  for (const part of (raw ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean)) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(part)) { bad.push(part); continue }
    const key = part.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    to.push(part)
  }
  return { to: to.slice(0, MAX_RECIPIENTS), bad }
}

/** An update may be emailed this many times (the first send plus a few retries or corrections). */
export const MAX_UPDATE_SENDS = 4

/** One spelling per mailbox: lower case, and for Gmail the dots and anything after a "+" dropped (Gmail ignores both). */
export function mailKey(addr: string): string {
  const x = addr.trim().toLowerCase()
  const at = x.lastIndexOf('@')
  if (at < 1) return x
  const domain = x.slice(at + 1) === 'googlemail.com' ? 'gmail.com' : x.slice(at + 1)
  const local = domain === 'gmail.com' ? x.slice(0, at).split('+')[0]!.replace(/\./g, '') : x.slice(0, at)
  return `${local}@${domain}`
}

/**
 * Updates only go to company mail: the Construction Department mailbox, the company domain, or the email of someone
 * with an active login. Never a naming pattern (anyone can register a look-alike Gmail address). A crew form must not
 * be a way to send mail from the company to anyone at all.
 */
export function outsideAddresses(to: string[], staffEmails: string[]): string[] {
  const known = new Set([DAILY_UPDATE_EMAIL_TO, ...staffEmails].filter(e => e && e.trim()).map(mailKey))
  return to.filter(a => !(a.toLowerCase().endsWith('@rappahannockpetroleum.com') || known.has(mailKey(a))))
}

export function manHours(techs: UpdateTech[]): number {
  return Math.round(techs.reduce((s, t) => s + (Number.isFinite(t.hours) ? t.hours : 0), 0) * 100) / 100
}
const hrs = (n: number) => String(Math.round(n * 100) / 100)

/** The message: what the crew would have typed, then the crew and what is attached. */
export function updateBody(u: UpdateEmailInput): string {
  const lines: string[] = []
  lines.push(u.work.trim() || '(photos only)')
  if (u.returnNeeded || tidy(u.stillToDo)) {
    lines.push('', u.returnNeeded ? 'RETURN TRIP NEEDED' : 'Still to do', ...(tidy(u.stillToDo) ? [u.stillToDo!.trim()] : []))
  } else {
    lines.push('', 'Return trip needed: No')
  }
  if (u.techs.length) {
    lines.push('', `Crew: ${u.techs.map(t => `${t.name}${t.hours ? ` ${hrs(t.hours)} hrs` : ''}`).join(', ')}`)
    const total = manHours(u.techs)
    if (total) lines.push(`Man-hours: ${hrs(total)}`)
  }
  if (tidy(u.notes)) lines.push('', `Notes: ${u.notes!.trim()}`)
  const job = [tidy(u.jobNumber) || tidy(u.siteNumber), tidy(u.scope).slice(0, 120)].filter(Boolean).join(' - ')
  lines.push('', `Date: ${shortDate(u.workDate)}`)
  if (job) lines.push(`Job: ${job}`)
  if (tidy(u.sentBy)) lines.push(`Sent by: ${tidy(u.sentBy)}`)
  const attached = u.photoCount - (u.leftOff ?? 0)
  const att = [attached > 0 ? `${attached} photo${attached === 1 ? '' : 's'}` : '', u.hasTicket ? 'the ticket' : ''].filter(Boolean)
  if (att.length) lines.push(`Attached: ${att.join(' and ')}`)
  if (u.leftOff) lines.push(`${u.leftOff} more photo${u.leftOff === 1 ? ' is' : 's are'} on the job in RP Intelligence (too large to attach).`)
  lines.push('', `Sent from RP Intelligence, Forms > Daily Project Update${u.updateNumber ? ` (${u.updateNumber})` : ''}`)
  return lines.join('\n')
}

/** Attachment names the mailbox can sort: "SU-8001 12-9-26 photo 1.jpg". */
export function attachmentName(siteNumber: string | null, workDate: string, kind: 'photo' | 'ticket', n: number, ext: string): string {
  const site = (tidy(siteNumber) || 'job').replace(/[^A-Za-z0-9-]+/g, ' ').trim()
  const e = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg'
  return `${site} ${shortDate(workDate).replace(/\//g, '-')} ${kind === 'ticket' ? 'ticket' : `photo ${n}`}.${e}`
}

/** What must be there before the update saves. */
export function missingForSave(u: { jobId: string | null; work: string; techCount: number; returnNeeded: boolean; stillToDo: string | null }): string[] {
  const out: string[] = []
  if (!u.jobId) out.push('Pick the job')
  if (!u.work.trim()) out.push('Type what was done today')
  if (u.returnNeeded && !tidy(u.stillToDo)) out.push('Say what the return trip is for')
  return out
}
