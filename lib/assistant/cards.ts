// The buttons under an Ask RPS answer, as the chat box keeps them. PURE (no browser or server imports) so it can be tested.

import { safeCardHref } from './links'
import type { ChatCard } from './types'

/** Only cards of a shape we know, pointing somewhere safe. Anything else (an old or tampered saved chat) is dropped. */
export function cleanCards(raw: unknown): ChatCard[] {
  if (!Array.isArray(raw)) return []
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const out: ChatCard[] = []
  for (const c of raw.slice(0, 6) as any[]) {
    if (c?.kind === 'open' && safeCardHref(c.href)) out.push({ kind: 'open', label: s(c.label, 200), href: c.href, print: c.print === true, note: s(c.note, 80) || undefined })
    else if (c?.kind === 'email' && /^[0-9a-f-]{36}$/.test(String(c.mailbox)))
      out.push({ kind: 'email', mailbox: c.mailbox, from: s(c.from, 300), to: s(c.to, 2000), cc: s(c.cc, 2000), subject: s(c.subject, 400), body: s(c.body, 20_000), card: c.card === true, sent: s(c.sent, 400) || undefined })
  }
  return out
}
