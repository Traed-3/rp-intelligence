import { createAdminClient } from '@/lib/supabase/admin'
import { pooled, Busy, UserError } from './gmail'
import { myMailboxes, type Me, type Mailbox } from './access'
import { getPrefs, shownMailboxes } from './prefs'
import { LIST_COLS, groupThreads, likeSafe, threadStars, type Item, type Row } from './mail-ops'
import { userLabels } from './organize'
import { gmailFind, FIND_MAX } from './sync'

// RPMail: one search over every mailbox a person has (Trae, 11/25/26: an Anthropic email sent to his personal Proton
// address was filed by Proton into RPS / Claude Anthropic, so it sat in Work Proton, and the search in Personal Proton
// could not see it). Each result says which mailbox it is in and where in it: Inbox, Sent, or its folder.
// Each mailbox is searched with Gmail's own search (Trae, 11/30/26: "I want the exact same things that show up on
// google showing up in here"), so the answer is the one Gmail gives. Only mailboxes on the person's own login are
// searched (myMailboxes, the same rule as everywhere else).

export type Found = Item & { where: string }
const MAX = FIND_MAX

/** What was typed, checked: at least two letters, some of them more than punctuation. */
export function searchText(q: unknown): string {
  const text = String(q ?? '').trim().slice(0, 200)
  if (text.length < 2 || !searchWords(text).length) throw new UserError('Type something to search for.')
  return text
}
const searchWords = (text: string) => text.split(/\s+/).map(likeSafe).filter(Boolean).slice(0, 6)

/** Where a message is, in words: Inbox, Sent, its folder or label (the deepest name), or Filed. */
async function placeAll(items: Item[], boxes: Mailbox[]): Promise<Found[]> {
  const need = boxes.filter(b => items.some(i => i.mailbox_id === b.id && !i.in_inbox && !i.sent && i.labels.length))
  const names = new Map<string, string>()
  // Folder names come from Gmail (or the Mac helper for Proton). A mailbox that cannot answer just shows "Filed".
  await pooled(need, 3, async b => { for (const l of await userLabels(b).catch(() => [])) names.set(b.id + ':' + l.id, l.name) })
  return items.map(i => {
    const folder = i.labels.map(l => names.get(i.mailbox_id + ':' + l)).filter((n): n is string => !!n).sort((a, b) => b.split('/').length - a.split('/').length)[0]
    return { ...i, where: i.in_inbox ? 'Inbox' : i.sent ? 'Sent' : folder ? folder.replace(/\//g, ' / ') : 'Filed' }
  })
}

/** RPMail's own list for these Gmail ids, a slice at a time (a long list of ids does not fit in one question). */
async function rowsFor(boxId: string, ids: string[]): Promise<Row[]> {
  const admin = createAdminClient()
  const out: Row[] = []
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await admin.from('rpmail_messages').select(LIST_COLS).eq('mailbox_id', boxId).in('gmail_id', ids.slice(i, i + 150))
    if (error) throw new Error('Could not search.')
    out.push(...((data ?? []) as Row[]))
  }
  return out
}

/** When a mailbox does not answer: what RPMail already holds for it (inbox, folders, last 90 days), every word matching. */
async function savedRows(boxId: string, text: string): Promise<Row[]> {
  let q = createAdminClient().from('rpmail_messages').select(LIST_COLS).eq('mailbox_id', boxId)
  for (const word of searchWords(text)) q = q.or(`subject.ilike.%${word}%,from_name.ilike.%${word}%,from_addr.ilike.%${word}%,snippet.ilike.%${word}%,to_addrs.ilike.%${word}%,site.ilike.%${word}%,po.ilike.%${word}%`)
  const { data, error } = await q.order('date', { ascending: false }).limit(600)
  if (error) throw new Error('Could not search.')
  return (data ?? []) as Row[]
}

/**
 * Search every mailbox at once, each with Gmail's own search, newest first. `left` is how many found messages are
 * still being brought in (ask again to get them); `missed` names any mailbox that did not answer, whose results
 * then come from what RPMail already holds for it.
 */
export async function searchAll(who: Me, p: Record<string, string>) {
  const text = searchText(p.q)
  // A signed-out mailbox has nothing to search; one the person removed from their RPMail is not searched either.
  const [mine, prefs] = await Promise.all([myMailboxes(who), getPrefs(who)])
  const boxes = shownMailboxes(mine, prefs).filter(b => b.token_secret_id)
  if (!boxes.length) return { messages: [] as Found[], total: 0, left: 0, slowed: false, missed: [] as string[] }
  const until = Date.now() + 30_000
  const missed: string[] = []
  const parts = await pooled(boxes, 6, async b => {
    const hit = await gmailFind(b, text, until).catch(e => { if (e instanceof Busy) return null; throw e })   // Gmail said "slow down"
    if (!hit) { missed.push(b.name); return { rows: await savedRows(b.id, text), left: 0, slowed: false } }
    return { rows: await rowsFor(b.id, hit.ids), left: hit.left, slowed: hit.slowed }
  })
  const rows = parts.flatMap(r => r.rows).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  const found = await placeAll(await threadStars(groupThreads(rows, MAX)), boxes.filter(b => !missed.includes(b.name)))   // a mailbox that did not answer is not asked its folder names either
  return { messages: found, total: found.length, left: parts.reduce((n, r) => n + r.left, 0), slowed: parts.some(r => r.slowed), missed }
}
