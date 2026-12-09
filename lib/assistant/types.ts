import type Anthropic from '@anthropic-ai/sdk'
import type { createAdminClient } from '@/lib/supabase/admin'
import type { AssistantArea, AssistantWho } from './access'
import type { AttachInfo } from './attachments'

/** Everything a look-up gets to work with. `admin` bypasses row security, so every query MUST filter on companyId. */
export type AssistantCtx = AssistantWho & {
  admin: ReturnType<typeof createAdminClient>
  companyId: string
  fullName: string
  /** The page the person had open when they asked ("this job" = the job on that page). */
  page: string | null
  /** RPMail is on screen: the mailbox (and message) open there, as the browser reported it. Never trusted for access. */
  mailOpen?: { mailbox?: string; id?: string } | null
  /**
   * Set once a mail look-up has run in this question: what was looked at ('list' for an update or a list, or the id of
   * a message read in full). Mail is other people's writing, so from then on, for the rest of this question:
   *   - no change tool runs (registry.ts runTool), and
   *   - a new email may only go to an address the person typed or that find_email_address returned (tools/mail.ts).
   */
  mailSeen?: Set<string>
  /** Everything the person typed in this chat, lower case: the addresses they gave themselves. */
  said?: string
  /** Addresses find_email_address returned in this question. */
  foundAddrs?: Set<string>
  /**
   * Documents the person attached in this chat that are still waiting in their own folder (route.ts, loadAttachments).
   * Only these can be filed (tools/dqf-file.ts), and one is taken off the moment it is filed.
   */
  attachments?: Map<string, AttachInfo>
  /**
   * An attached document was shown to Claude in this question. A document is other people's writing, so (like mail) no
   * change tool except file_dqf_document runs (registry.ts runTool).
   */
  docSeen?: boolean
  /** Attachments on the person's LATEST message: while there are any, file_dqf_document files nothing with confirm. */
  attachedNow?: Set<string>
  /** RP Assist's answer just before the person's latest message (what they said yes to). file_dqf_document checks it named the filing. */
  lastAnswer?: string
  /** Buttons and cards a tool wants shown under the answer (see ChatCard). The route sends them to the chat box. */
  cards: ChatCard[]
}

/**
 * Something the chat box shows under an answer for the PERSON to press. RP Assist never prints or sends by itself:
 *   open  = a page or a PDF to open (print: true adds a Print button that brings up the print window).
 *   email = a message written out and ready, with a Send button. It only goes out when the person presses Send and
 *           confirms, through RPMail's own send (/api/rpmail/send), so every RPMail rule still applies. Save draft
 *           puts it in that mailbox's Gmail Drafts through the same route.
 *   mail  = a message that is already in one of the person's mailboxes: Open shows it in RPMail.
 */
export type ChatCard =
  | { kind: 'open'; label: string; href: string; print?: boolean; note?: string }
  | { kind: 'email'; mailbox: string; from: string; to: string; cc: string; subject: string; body: string; card: boolean; sent?: string
      /** A reply: the id of the message being answered (in `mailbox`). RPMail quotes it underneath and keeps the conversation. */
      reply?: string
      /** Written after other mail was read in the same question: the card asks the person to check it before sending. */
      caution?: boolean }
  /** A message already in a mailbox, with a button that opens it in RPMail. */
  | { kind: 'mail'; mailbox: string; id: string; label: string; note?: string }

export type ToolDef = {
  /** Unique across every area. */
  name: string
  area: AssistantArea
  description: string
  input_schema: Anthropic.Tool['input_schema']
  /** Extra check on top of the area (for example: only roles that may change tickets). */
  allowed?: (ctx: AssistantCtx) => boolean
  /** Changes something. These always preview first and need confirm:true. */
  writes?: boolean
  run: (input: Record<string, unknown>, ctx: AssistantCtx) => Promise<string>
}

/** The answer a look-up gives back. Rows are trimmed so a big list never floods the conversation. */
export const out = (v: unknown) => JSON.stringify(v)

/** Read a text input, trimmed and capped. */
export const str = (v: unknown, max = 80) => String(v ?? '').trim().slice(0, max)

/** Text that goes into a PostgREST filter (ilike / or): plain words, numbers and a few marks only. */
export const term = (v: unknown, max = 60) => String(v ?? '').replace(/[^\w\s.&'#/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** A number input between lo and hi, or the fallback. */
export const num = (v: unknown, fallback: number, lo = 1, hi = 50) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
export const addDays = (iso: string, days: number) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Site numbers are typed many ways (SU-5015, su5015, 5015). Returns the forms worth searching for. */
export function siteVariants(raw: unknown): string[] {
  const t = term(raw, 20).toUpperCase().replace(/\s+/g, '')
  if (!t) return []
  const bare = t.replace(/^[A-Z]+-?/, '')
  const set = new Set([t, bare])
  const m = t.match(/^([A-Z]+)-?(\d.*)$/)
  if (m) { set.add(`${m[1]}-${m[2]}`); set.add(`${m[1]}${m[2]}`) }
  return [...set].filter(Boolean)
}
