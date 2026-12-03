// What RPMail has on screen, for RP Assist. PURE (no browser or server imports at load) so it can be tested.
//
// RPMail keeps the open mailbox and message in its own memory, not in the page address, so the chat box cannot read
// them from the address the way it does for a job or a ticket. RPMail writes them here; the chat box sends them with a
// question, so "this email" and "reply to this" mean the one on screen. The server never trusts them: read_email and
// write_reply still check the mailbox is on the person's own login (mailboxFor).

export type MailOpen = { mailbox?: string; id?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const GID = /^[0-9a-f]{6,32}$/i
export const isMailboxId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
export const isMessageId = (v: unknown): v is string => typeof v === 'string' && GID.test(v)

/** Only a mailbox id and a message id of the right shape; anything else is dropped. null = RPMail is not on screen. */
export function cleanMailOpen(raw: unknown): MailOpen | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!isMailboxId(r.mailbox)) return {}   // RPMail is on screen, on its Dashboard
  return isMessageId(r.id) ? { mailbox: r.mailbox, id: r.id } : { mailbox: r.mailbox }
}

// null = RPMail is not on screen. An empty object = RPMail is on screen with no mailbox open (its Dashboard).
let now: MailOpen | null = null
export const setMailOpen = (v: MailOpen | null) => { now = v }
export const getMailOpen = () => now
export const mailOnScreen = () => now !== null

/** RP Assist asks the RPMail on screen to do something the person pressed a button for. */
export const MAIL_EVENT = 'rpassist:mail'
export type MailAsk = { do: 'compose'; mailbox: string } | { do: 'open'; mailbox: string; id: string }
export function askMail(ask: MailAsk) { window.dispatchEvent(new CustomEvent(MAIL_EVENT, { detail: ask })) }
/** `/rpmail?open=<mailbox>.<message>`: the same "open this message", for when RPMail is not on screen yet. */
export const openParam = (mailbox: string, id: string) => `${mailbox}.${id}`
export function readOpenParam(raw: string | null): { mailbox: string; id: string } | null {
  const [mailbox, id] = (raw ?? '').split('.')
  return isMailboxId(mailbox) && isMessageId(id) ? { mailbox, id } : null
}
