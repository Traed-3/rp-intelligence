import { createAdminClient } from '@/lib/supabase/admin'
import { isRelayBox } from './relay'
import { gmail, pace, pooled, b64url, headerMap, isHidden, NotConnected, Busy, type GMessage, type GPart } from './gmail'
import { parseAddrs, decodeWords, htmlToText, topOf, asksForSomething, deadlineHint, findSite, findPo, isBulk } from './parse'
import type { Mailbox, SyncState } from './access'
import { onArrival } from './arrival'

// RPMail: keeps the small index (rpmail_messages) in step with Gmail.
//   * First time: lists the inbox plus the last 90 days and loads them a chunk at a time (the page keeps asking
//     until it is done, so no single request runs long).
//   * After that: asks Gmail only for what changed since the last look (the history bookmark).
// The message text is read here to work out the site number, whether it asks for something, and whether it has
// attachments, and is then dropped. Only the fields in rpmail_messages are kept.

const BACKFILL_DAYS = 90
const META_HEADERS = ['From', 'To', 'Cc', 'Reply-To', 'Subject', 'Message-ID', 'References', 'In-Reply-To', 'List-Unsubscribe', 'List-Id', 'Precedence', 'Auto-Submitted', 'Content-Type']
const CHUNK = 60
const MAX_LIST = 8000

let sitesCache: { at: number; company: string; set: Set<string> } | null = null
export async function knownSites(companyId: string): Promise<Set<string>> {
  if (sitesCache && sitesCache.company === companyId && Date.now() - sitesCache.at < 600_000) return sitesCache.set
  const set = new Set<string>()
  const admin = createAdminClient()
  for (let from = 0; from < 5000; from += 1000) {
    const { data } = await admin.from('con_sites').select('site_number').eq('company_id', companyId).range(from, from + 999)
    for (const r of data ?? []) if (/^\d{5}$/.test(r.site_number ?? '')) set.add(r.site_number as string)
    if (!data || data.length < 1000) break
  }
  sitesCache = { at: Date.now(), company: companyId, set }
  return set
}

/** Plain text, HTML and attachment parts of a Gmail message. */
export function walkParts(payload: GPart | undefined) {
  const plain: string[] = [], html: string[] = []
  const files: { name: string; type: string; size: number; attachmentId: string | null; cid: string; inline: boolean; partId: string }[] = []
  const walk = (p: GPart) => {
    const mt = (p.mimeType ?? '').toLowerCase()
    const h = headerMap(p)
    const cid = (h['content-id'] ?? '').replace(/^<|>$/g, '').trim()
    if (p.filename || (cid && mt.startsWith('image/'))) {
      files.push({ name: decodeWords(p.filename || cid), type: mt || 'application/octet-stream', size: p.body?.size ?? 0, attachmentId: p.body?.attachmentId ?? null,
        cid, inline: !!cid && !/attachment/i.test(h['content-disposition'] ?? ''), partId: p.partId ?? '' })
    } else if ((mt === 'text/plain' || mt === 'text/html') && p.body?.data) {
      const bytes = b64url(p.body.data).subarray(0, 600_000)
      const cs = /charset="?([\w.:-]+)/i.exec(h['content-type'] ?? '')?.[1] ?? 'utf-8'
      let text: string
      try { text = new TextDecoder(cs).decode(bytes) } catch { text = new TextDecoder('utf-8').decode(bytes) }
      ;(mt === 'text/plain' ? plain : html).push(text)
    }
    for (const s of p.parts ?? []) walk(s)
  }
  if (payload) walk(payload)
  return { plain: plain.join('\n'), html: html.join('\n'), files }
}

export const bodyText = (plain: string, html: string) => {
  const p = plain.trim() ? (/<\/(p|div|h\d|table|td|span|a)>/i.test(plain) ? htmlToText(plain) : plain) : (html ? htmlToText(html) : '')
  return p.replace(/\r\n/g, '\n')
}

// Gmail's tabs other than Primary. Updates is automated notices (receipts, confirmations, statements): nobody is waiting on a reply to those either.
const AUTO_CATEGORIES = new Set(['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_FORUMS', 'CATEGORY_UPDATES'])

const realFile = (name: string) => !/^(image\d+|outlook-\w+)\.(png|jpe?g|gif)$/i.test(name)

export type IndexRow = {
  mailbox_id: string; gmail_id: string; thread_id: string; date: string; from_name: string; from_addr: string; to_addrs: string; cc_addrs: string
  reply_to: string; subject: string; snippet: string; msgid: string; refs: string; unread: boolean; in_inbox: boolean; sent: boolean; starred: boolean
  has_att: boolean; bulk: boolean; asks: boolean; deadline: string | null; site: string | null; po: string | null; labels: string[]
}

export function toRow(box: Pick<Mailbox, 'id' | 'address'>, m: GMessage, sites: Set<string>): IndexRow {
  const h = headerMap(m.payload)
  const from = parseAddrs(decodeWords(h['from'] ?? ''))[0] ?? { name: '', addr: '' }
  const labels = m.labelIds ?? []
  const { plain, html, files } = walkParts(m.payload)
  const top = topOf(bodyText(plain, html))
  const subject = decodeWords(h['subject'] ?? '').slice(0, 500)
  const sent = labels.includes('SENT') || from.addr === box.address
  // Gmail's own sorting counts too: Promotions, Social and Forums are never mail somebody is waiting on an answer to.
  const bulk = !sent && (isBulk(h, from.addr) || labels.some(l => AUTO_CATEGORIES.has(l)))
  const list = (k: string) => parseAddrs(decodeWords(h[k] ?? '')).map(a => a.addr).join(', ')
  const ms = Number(m.internalDate ?? 0)
  return {
    mailbox_id: box.id, gmail_id: m.id, thread_id: m.threadId, date: new Date(ms || Date.now()).toISOString(),
    from_name: (from.name || from.addr).slice(0, 200), from_addr: from.addr, to_addrs: list('to'), cc_addrs: list('cc'), reply_to: list('reply-to'),
    subject, snippet: decodeEntities(m.snippet ?? '').slice(0, 240), msgid: (h['message-id'] ?? '').trim().slice(0, 400),
    refs: ((h['references'] ?? '') + ' ' + (h['in-reply-to'] ?? '')).match(/<[^>]+>/g)?.slice(-12).join(' ') ?? '',
    unread: labels.includes('UNREAD'), in_inbox: labels.includes('INBOX'), sent, starred: labels.includes('STARRED'),
    has_att: files.some(f => !f.inline && realFile(f.name)), bulk,
    asks: !sent && !bulk && asksForSomething(top), deadline: sent || bulk ? null : deadlineHint(subject, top),
    site: findSite(subject, top, sites), po: findPo(subject + ' ' + top.slice(0, 1500)),
    labels: labels.filter(l => l.startsWith('Label_') || l.startsWith('CATEGORY_')),
  }
}

const decodeEntities = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')

async function listIds(boxId: string, q: string, max: number, tries?: number): Promise<string[]> {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const d = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(boxId, 'messages', { params: { q, maxResults: '500', ...(pageToken ? { pageToken } : {}) }, ...(tries ? { tries } : {}) })
    for (const m of d?.messages ?? []) ids.push(m.id)
    pageToken = d?.nextPageToken
  } while (pageToken && ids.length < max)
  return ids.slice(0, max)
}

/** How many messages one search takes from a mailbox: Gmail shows 50 a page, so this is thirty pages of Gmail. */
export const FIND_MAX = 1500

// What Gmail answered for a search, kept a couple of minutes: the rounds that bring the found mail in ask again every
// few seconds, and Gmail must not be asked the same search each time (it says "slow down" when it is).
const found = new Map<string, { at: number; ids: string[] }>()
const FRESH = 120_000, STALE = 15 * 60_000, FIRST_ROUND = 5_000

/**
 * Search one mailbox with Gmail's own search (for Proton, the Mac helper's), so it finds exactly what searching in Gmail
 * finds: the whole message, every folder, Sent and archived mail, any date (Trae, 11/30/26: "stafford" and "40037"
 * found nothing here while Gmail found plenty). Anything found that RPMail's list does not hold yet is brought in until
 * `until`; `left` says how many are still to come, and asking again brings in the next lot.
 * Gmail's search words work too (from:, has:attachment, older_than: …). Drafts are left out, as they are of every list.
 * null when the mailbox did not answer (signed out, or the Mac Studio is off for Proton). Gmail saying "slow down" is
 * passed on (Busy), unless it answered the same search in the last few minutes.
 */
export async function gmailFind(box: Mailbox, text: string, until: number): Promise<{ ids: string[]; left: number; slowed: boolean } | null> {
  const key = box.id + '\n' + text
  let hit = found.get(key)
  // A new search: show what is already here within seconds, and bring the rest in over the next rounds.
  if (!hit) until = Math.min(until, Date.now() + FIRST_ROUND)
  if (!hit || Date.now() - hit.at > FRESH) {
    try { hit = { at: Date.now(), ids: await listIds(box.id, text + ' -in:drafts', FIND_MAX, 3) } }
    catch (e) {
      if (!(e instanceof Busy)) return null
      if (!hit || Date.now() - hit.at > STALE) throw e
    }
    found.set(key, hit)
    if (found.size > 200) found.delete(found.keys().next().value!)
  }
  const ids = hit.ids
  const admin = createAdminClient()
  const have = new Set<string>()
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await admin.from('rpmail_messages').select('gmail_id').eq('mailbox_id', box.id).in('gmail_id', ids.slice(i, i + 150))
    for (const r of data ?? []) have.add(r.gmail_id as string)
  }
  const missing = ids.filter(id => !have.has(id))
  const got = missing.length ? await loadFound(box, missing, until) : { tried: 0, slowed: false }
  return { ids, left: missing.length - got.tried, slowed: got.slowed }
}

/**
 * Found mail RPMail does not hold yet: the short list line only (who, to, subject, date, folder), read from the headers.
 * That is one small question per message, so a few hundred come in quickly; the message itself is read from Gmail
 * when it is opened, as always. Gentle on Gmail: about 8 a second, and it stops at Gmail's first "slow down".
 * Returns how many it got to (the rest are still to come), and whether Gmail said "slow down".
 */
async function loadFound(box: Mailbox, ids: string[], until: number): Promise<{ tried: number; slowed: boolean }> {
  const sites = await knownSites(box.company_id)
  const rows: IndexRow[] = []
  let tried = 0, stop = false, slowed = false
  await pooled(ids, 3, async id => {
    if (stop || Date.now() >= until) return
    tried++
    try {
      await pace(box.id, 8)
      const m = await gmail<GMessage>(box.id, 'messages/' + id, { params: { format: 'metadata', metadataHeaders: META_HEADERS }, tries: 2 })
      if (!m || isHidden(m.labelIds)) return
      const row = toRow(box, m, sites)
      row.has_att = /multipart\/mixed/i.test(headerMap(m.payload)['content-type'] ?? '')   // the headers say whether files are attached
      rows.push(row)
    } catch (e) { if (e instanceof Busy) slowed = stop = true; else if (e instanceof NotConnected) stop = true }
  })
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await createAdminClient().from('rpmail_messages').upsert(rows.slice(i, i + 200), { onConflict: 'mailbox_id,gmail_id' })
    if (error) throw new Error('Could not save the mail index: ' + error.message)
  }
  return { tried, slowed }
}

/** Gmail's twelve stars and marks, in Gmail's own order (Settings → Stars). Gmail's plain star is now the blue one. */
export const STAR_KINDS = ['blue-star', 'orange-star', 'red-star', 'purple-star', 'yellow-star', 'green-star',
  'red-bang', 'orange-guillemet', 'yellow-bang', 'green-check', 'blue-info', 'purple-question'] as const
/** What RPMail shows for a starred message with no other star or mark: Gmail's plain star. */
export const PLAIN_STAR: StarKind = 'blue-star'
export type StarKind = typeof STAR_KINDS[number]
/**
 * How another program asks Gmail's search for each one. Gmail's own search box takes the names (has:purple-question),
 * but a program asking through Gmail's API gets nothing back for those; it has to use Gmail's inner codes instead
 * (live, 11/30/26: has:… found no stars at all on the Construction mailbox). Checked one by one against Gmail on the
 * Construction mailbox: Gmail now puts the blue star first and the yellow one fifth, and the codes follow that order,
 * so ^ss_sy is the blue star and ^ss_sb the yellow one (the other ten match their names).
 */
export const STAR_CODES: Record<StarKind, string> = {
  'blue-star': '^ss_sy', 'orange-star': '^ss_so', 'red-star': '^ss_sr', 'purple-star': '^ss_sp', 'yellow-star': '^ss_sb', 'green-star': '^ss_sg',
  'red-bang': '^ss_cr', 'orange-guillemet': '^ss_co', 'yellow-bang': '^ss_cy', 'green-check': '^ss_cg', 'blue-info': '^ss_cb', 'purple-question': '^ss_cp',
}
const STARS_EVERY = 3 * 60_000

/**
 * Which of Gmail's stars or marks each starred message carries: the purple question mark, the red exclamation mark,
 * the green check and the rest (Trae, 11/30/26). Gmail does not hand this out with a message; only its search can tell
 * (l:^ss_cp is the purple question mark …), so each kind is searched once and the answer kept on the message. Changing the kind in Gmail
 * is not always reported as a change, so this runs every few minutes rather than only when mail changes.
 * Proton has only one kind of star. Returns false when Gmail did not answer (it is tried again next time).
 */
export async function readStarKinds(box: Mailbox): Promise<boolean> {
  if (await isRelayBox(box.id)) return true
  const kindOf = new Map<string, StarKind>()
  try {
    for (const k of STAR_KINDS) for (const id of await listIds(box.id, 'l:' + STAR_CODES[k], 3000, 2)) if (!kindOf.has(id)) kindOf.set(id, k)   // one at a time: twelve small questions
  } catch { return false }
  const admin = createAdminClient()
  // The starred messages RPMail holds, and any message Gmail named that RPMail holds (its star may be newer than the list).
  const rows = new Map<string, string | null>()
  const { data: starred } = await admin.from('rpmail_messages').select('gmail_id, star_kind').eq('mailbox_id', box.id).eq('starred', true).limit(10_000)
  for (const r of starred ?? []) rows.set(r.gmail_id as string, (r.star_kind as string | null) ?? null)
  const named = [...kindOf.keys()].filter(id => !rows.has(id))
  for (let i = 0; i < named.length; i += 150) {
    const { data } = await admin.from('rpmail_messages').select('gmail_id, star_kind').eq('mailbox_id', box.id).in('gmail_id', named.slice(i, i + 150))
    for (const r of data ?? []) rows.set(r.gmail_id as string, (r.star_kind as string | null) ?? null)
  }
  const change = new Map<string, string[]>()   // kind ('' for none) → messages
  for (const [id, had] of rows) {
    const want = kindOf.get(id) ?? null
    if (want !== had) change.set(want ?? '', [...(change.get(want ?? '') ?? []), id])
  }
  for (const [k, ids] of change) for (let i = 0; i < ids.length; i += 150) {
    await admin.from('rpmail_messages').update(k ? { star_kind: k, starred: true } : { star_kind: null }).eq('mailbox_id', box.id).in('gmail_id', ids.slice(i, i + 150))
  }
  return true
}

/** Fetch these messages from Gmail and write them to the index; ones that are gone or hidden are removed. */
export async function loadMessages(box: Mailbox, ids: string[], sites: Set<string>, fast = false): Promise<{ stored: number; failed: string[]; retry: string[]; busy: boolean }> {
  const admin = createAdminClient()
  const rows: IndexRow[] = [], gone: string[] = [], failed: string[] = [], retry: string[] = []
  // The first load of a mailbox (fast) is the one thing that can use up Google's allowance for the mailbox, and a person
  // opening a message at the same moment would then wait. So the first load goes slower, asks each message at most
  // twice, and stops at Google's first "slow down": what it did not get is tried again on the next round, not dropped.
  let busy = false
  const opts = fast ? { tries: 2 } : {}
  await pooled(ids, fast ? 3 : 5, async id => {
    if (busy) { retry.push(id); return }
    try {
      await pace(box.id, fast ? 10 : 18)
      // First load of a whole mailbox: ask for the headers only (much smaller), and fetch the full message just for
      // mail from people and for anything that may carry an attachment. Newsletters never need their text read.
      let m = await gmail<GMessage>(box.id, 'messages/' + id, { params: fast ? { format: 'metadata', metadataHeaders: META_HEADERS } : { format: 'full' }, ...opts })
      if (m && fast && !isHidden(m.labelIds)) {
        const row = toRow(box, m, sites)
        if (row.bulk && !/multipart\/mixed/i.test(headerMap(m.payload)['content-type'] ?? '')) { rows.push(row); return }
        await pace(box.id, 10)
        m = await gmail<GMessage>(box.id, 'messages/' + id, { params: { format: 'full' }, ...opts })
      }
      if (!m || isHidden(m.labelIds)) gone.push(id)
      else rows.push(toRow(box, m, sites))
    } catch (e) {
      if (e instanceof NotConnected) throw e
      if (fast && e instanceof Busy) { busy = true; retry.push(id); return }
      failed.push(id)
    }
  })
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from('rpmail_messages').upsert(rows.slice(i, i + 200), { onConflict: 'mailbox_id,gmail_id' })
    if (error) throw new Error('Could not save the mail index: ' + error.message)
  }
  if (gone.length) await admin.from('rpmail_messages').delete().eq('mailbox_id', box.id).in('gmail_id', gone)
  return { stored: rows.length, failed, retry, busy }
}

export type SyncResult = { done: boolean; total: number; left: number; changed: number; busy?: boolean }

/**
 * Bring one mailbox's index up to date. Works for at most `budgetMs`, then returns; `done: false` means call again.
 */
export async function syncMailbox(box: Mailbox, budgetMs = 18_000): Promise<SyncResult> {
  const admin = createAdminClient()
  const started = Date.now()
  const save = (patch: Record<string, unknown>) => admin.from('rpmail_mailboxes').update(patch).eq('id', box.id)
  let sync: SyncState & { busy?: string } = { ...(box.sync ?? {}) }
  // Two people with the same shared mailbox open: one syncs, the other waits for it.
  if (sync.busy && Date.now() - Date.parse(sync.busy) < 50_000) return { done: !sync.todo?.length, total: sync.total ?? 0, left: sync.todo?.length ?? 0, changed: 0, busy: true }
  const sites = await knownSites(box.company_id)
  let changed = 0

  try {
    let historyId = box.history_id
    if (!historyId && !sync.todo) {
      // First look at this mailbox.
      const prof = await gmail<{ historyId?: string }>(box.id, 'profile')
      const inbox = await listIds(box.id, 'in:inbox', 2000)
      const recent = await listIds(box.id, `-in:chats -in:drafts newer_than:${BACKFILL_DAYS}d`, MAX_LIST)
      const seen = new Set(inbox)
      const todo = [...inbox, ...recent.filter(i => !seen.has(i))]
      sync = { todo, total: todo.length, started: new Date().toISOString() }
      historyId = prof?.historyId ? String(prof.historyId) : null
      await save({ history_id: historyId, sync: { ...sync, busy: new Date().toISOString() }, last_error: null })
    }

    let slowed = false
    if (sync.todo?.length) {
      let todo = sync.todo
      while (todo.length && Date.now() - started < budgetMs) {
        await save({ sync: { ...sync, todo, busy: new Date().toISOString() } })
        // A Proton mailbox answers through the Mac Studio (about a second a message), so it loads in smaller rounds that fit the time limit.
        const size = await isRelayBox(box.id) ? 12 : CHUNK
        const batch = todo.slice(0, size)
        const r = await loadMessages(box, batch, sites, true)
        changed += r.stored
        // A message Google said "slow down" about goes back to the front; one that failed for any other reason is skipped, not retried forever.
        todo = [...r.retry, ...todo.slice(size)]
        if (sync.arrive?.length) {
          // New mail a catch-up had to put off: now that it is in the index, blocked senders and rules run on it, once.
          const got = new Set(batch.filter(i => !r.retry.includes(i)))
          await onArrival(box, sync.arrive.filter(i => got.has(i)))
          sync = { ...sync, arrive: sync.arrive.filter(i => !got.has(i)) }
        }
        if (r.busy) { slowed = true; break }
      }
      sync = todo.length ? { ...sync, todo } : { total: sync.total, started: sync.started, full_done: sync.full_done ?? new Date().toISOString(), stars_at: sync.stars_at }
      await save({ sync, last_sync_at: new Date().toISOString(), last_error: null, failing_since: null, fail_alerted_at: null })
      if (todo.length) return { done: false, total: sync.total ?? 0, left: todo.length, changed, ...(slowed ? { busy: true } : {}) }
    }

    if (historyId) {
      const ids = new Set<string>()
      let pageToken: string | undefined, latest = historyId, expired = false
      do {
        const d = await gmail<{ history?: { messages?: { id: string }[] }[]; nextPageToken?: string; historyId?: string }>(box.id, 'history',
          { params: { startHistoryId: historyId, maxResults: '500', ...(pageToken ? { pageToken } : {}) } })
        if (d === null) { expired = true; break }   // the bookmark is too old for Gmail
        for (const h of d.history ?? []) for (const m of h.messages ?? []) ids.add(m.id)
        if (d.historyId) latest = String(d.historyId)
        pageToken = d.nextPageToken
      } while (pageToken && ids.size < 3000)
      if (expired) {
        // Start over from a clean index. Each person's Done ticks are kept (they are stored by message, separately).
        await admin.from('rpmail_messages').delete().eq('mailbox_id', box.id)
        await save({ history_id: null, sync: {}, last_error: null })
        return { done: false, total: 0, left: 1, changed }
      }
      if (ids.size) {
        const list = [...ids]
        // Which of these are new to RPMail: blocked senders and rules act on mail as it arrives, never on older mail that only changed.
        const known = new Set<string>()
        for (let i = 0; i < list.length; i += 200) {
          const { data: have } = await admin.from('rpmail_messages').select('gmail_id').eq('mailbox_id', box.id).in('gmail_id', list.slice(i, i + 200))
          for (const h of have ?? []) known.add(h.gmail_id as string)
        }
        // Loaded a round at a time, inside the time this call was given. A long list (a Proton mailbox answers about one
        // message a second, and its first catch-up can be hundreds) used to be loaded in one go: the scheduler's run was
        // cut off at 60 seconds before the bookmark was saved, so the next run started the same list again, never
        // finished, and (this mailbox having waited longest) went first every time, so no other mailbox was checked.
        const size = await isRelayBox(box.id) ? 8 : 60
        const did: string[] = []
        let failed = false, at = 0
        do {
          const part = list.slice(at, at + size)
          const r = await loadMessages(box, part, sites)
          changed += r.stored; at += part.length; did.push(...part)
          if (r.failed.length) failed = true
        } while (at < list.length && Date.now() - started < budgetMs)
        await onArrival(box, did.filter(i => !known.has(i)))
        const rest = list.slice(at)
        if (rest.length) {
          // Out of time: the rest goes on the mailbox's to-do list (the same one the first load works through, a round per
          // call) and the bookmark moves on, so every call makes headway. The new ones among them are remembered
          // (`arrive`), so blocked senders and rules still run on them when their round comes.
          sync = { ...sync, todo: rest, total: sync.total ?? rest.length, arrive: rest.filter(i => !known.has(i)) }
          await save({ history_id: failed ? historyId : latest, sync, last_sync_at: new Date().toISOString(), last_error: null, failing_since: null, fail_alerted_at: null })
          return { done: false, total: sync.total ?? 0, left: rest.length, changed }
        }
        if (failed) latest = historyId   // look again next time
      }
      let stars = sync.stars_at
      if ((!stars || Date.now() - Date.parse(stars) > STARS_EVERY) && await readStarKinds(box)) stars = new Date().toISOString()
      await save({ history_id: latest, sync: { ...sync, busy: undefined, stars_at: stars }, last_sync_at: new Date().toISOString(), last_error: null, failing_since: null, fail_alerted_at: null })
    }
    return { done: true, total: sync.total ?? 0, left: 0, changed }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'sync failed'
    // The moment the trouble started is kept (not moved forward on each failure), so "failing for over an hour" can be told.
    await save({ sync: { ...sync, busy: undefined }, last_error: msg.slice(0, 300), ...(box.failing_since ? {} : { failing_since: new Date().toISOString() }) })
    throw e
  }
}
