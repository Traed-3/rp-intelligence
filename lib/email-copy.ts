/**
 * Every email the app sends through Resend also goes, as a blind copy, to the mailbox it was sent from (alerts@ or
 * dot@rpintelligence.app, which live in Proton), and replies go back to that same mailbox. Trae, 12/10/26: Resend
 * sends straight to the person, so nothing showed in Proton's Sent folder; with the copy, Proton holds the whole email,
 * attachments included (hydro reports, surveys, invoices), and Reply all from it stays on the same thread.
 *
 * Only for a sender on a domain whose mail we actually receive (RESEND_COPY_DOMAINS, default rpintelligence.app); an
 * old fallback sender such as alerts@rpsmaintenance.com has no mailbox, so nothing is added. RESEND_COPY_TO_SENDER=off
 * turns it off. Invites carry a temporary password, so they are sent with { copy: false }: replies only, no copy.
 */

type Addr = string | string[] | undefined

export function senderAddress(from: string): string | null {
  const m = from.match(/<([^<>\s]+@[^<>\s]+)>/) ?? from.match(/^\s*([^<>\s]+@[^<>\s]+)\s*$/)
  return m ? m[1].toLowerCase() : null
}

function copyDomains(): string[] {
  return (process.env.RESEND_COPY_DOMAINS ?? 'rpintelligence.app').split(',').map(d => d.trim().toLowerCase()).filter(Boolean)
}

function list(a: Addr): string[] {
  return a == null ? [] : Array.isArray(a) ? a : [a]
}

/** The mailbox that gets the copy and the replies, or null when this sender has no mailbox of ours. */
export function copyMailbox(from: string): string | null {
  if ((process.env.RESEND_COPY_TO_SENDER ?? '').toLowerCase() === 'off') return null
  const addr = senderAddress(from)
  if (!addr) return null
  const domain = addr.split('@')[1]
  return copyDomains().includes(domain) ? addr : null
}

/** Adds the blind copy and points replies at the sending mailbox. Leaves the message alone when there is no mailbox. */
export function withSenderCopy<T extends { from: string; to: Addr; cc?: Addr; bcc?: Addr; replyTo?: Addr }>(msg: T, opts: { copy?: boolean } = {}): T & { bcc?: string | string[]; replyTo?: string | string[] } {
  const box = copyMailbox(msg.from)
  if (!box) return msg
  // An email that carries a password (sign-in invites) gets NO copy: the shared mailbox must never hold credentials.
  if (opts.copy === false) return { ...msg, replyTo: box }
  const already = [...list(msg.to), ...list(msg.cc), ...list(msg.bcc)]
    .map(a => senderAddress(a) ?? a.toLowerCase())
  const bcc = list(msg.bcc)
  return {
    ...msg,
    bcc: already.includes(box) ? (bcc.length ? bcc : undefined) : [...bcc, box],
    replyTo: box,
  }
}
