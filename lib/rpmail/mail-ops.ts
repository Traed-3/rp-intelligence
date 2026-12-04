import { createAdminClient } from '@/lib/supabase/admin'
import { gmail, b64url, headerMap, isHidden, UserError, type GMessage } from './gmail'
import { mailboxFor, noPricingAddresses, maySend, mayDelete, Forbidden, type Me, type Mailbox } from './access'
import { logActivity } from './activity'
import { contentRules, contentGuard } from './company'
import { getPrefs, dayStartIn, DEFAULT_TZ } from './prefs'
import { knownSites, loadMessages, toRow, walkParts, bodyText, gmailFind, FIND_MAX, PLAIN_STAR, type IndexRow } from './sync'
import { buildRaw, cleanRecipients, pricingGuard, type OutFile } from './mime'
import { parseAddrs, decodeWords, splitAddrList, dropBlocks, senderConfirmed, AUTH_SERVERS } from './parse'
import { isRelayBox } from './relay'
import { takeAttachments, takePictures, dropAttachments, MAX_ATTACH } from './compose-ops'
import { randomBytes } from 'crypto'
import { draftCarry, draftId, getDraft } from './drafts'
import { cleanRich, hasFormatting, replyQuoteHtml, forwardQuoteHtml, pictureTag, escAttr, keptWording, textToHtml } from './rich'
import { getCard, cardForSend } from './card'

// RPMail: reading, filing and sending for one mailbox. Every function starts from `mailboxFor(me, …)`, so a person
// can only ever touch a mailbox that is on their own login.

const GID = /^[0-9a-f]{6,32}$/i
export const gid = (v: unknown): string => { if (typeof v !== 'string' || !GID.test(v)) throw new UserError('No such message.'); return v }

export type Item = {
  mailbox_id: string; id: string; thread_id: string; date: number; from_name: string; from_addr: string; to_addrs: string
  subject: string; snippet: string; unread: boolean; starred: boolean; has_att: boolean; in_inbox: boolean; sent: boolean
  site: string | null; po: string | null; count?: number; why?: string; waiting?: boolean
  /** Which of Gmail's stars or marks it carries (purple-question, red-bang …), when starred and not the plain star. */
  star?: string
  /** Gmail label ids the person made themselves (Label_…). Gmail's own tabs and system labels are left out. */
  labels: string[]
  /** This person's own snooze or reminder on the conversation, if they set one. */
  snooze?: SnoozeInfo
}
export type SnoozeInfo = { kind: 'snooze' | 'remind'; until: number; woke: boolean }

/** This person's snoozes and reminders in one mailbox, by conversation. */
export async function mySnoozes(profileId: string, mailboxId: string): Promise<Map<string, SnoozeInfo>> {
  const { data } = await createAdminClient().from('rpmail_snoozes').select('thread_id, kind, until, woke_at').eq('profile_id', profileId).eq('mailbox_id', mailboxId)
  return new Map((data ?? []).map(z => [z.thread_id as string, { kind: z.kind as 'snooze' | 'remind', until: Date.parse(z.until as string), woke: !!z.woke_at }]))
}
export const LIST_COLS = 'mailbox_id, gmail_id, thread_id, date, from_name, from_addr, to_addrs, subject, snippet, unread, starred, star_kind, has_att, in_inbox, sent, site, po, labels'
export type Row = Pick<IndexRow, 'mailbox_id' | 'gmail_id' | 'thread_id' | 'date' | 'from_name' | 'from_addr' | 'to_addrs' | 'subject' | 'snippet' | 'unread' | 'starred' | 'has_att' | 'in_inbox' | 'sent' | 'site' | 'po'> & { labels?: string[] | null; star_kind?: string | null }
export const toItem = (r: Row): Item => ({
  mailbox_id: r.mailbox_id, id: r.gmail_id, thread_id: r.thread_id, date: Date.parse(r.date), from_name: r.from_name ?? '', from_addr: r.from_addr ?? '',
  to_addrs: r.to_addrs ?? '', subject: r.subject ?? '', snippet: r.snippet ?? '', unread: !!r.unread, starred: !!r.starred, has_att: !!r.has_att,
  in_inbox: !!r.in_inbox, sent: !!r.sent, site: r.site ?? null, po: r.po ?? null,
  labels: (r.labels ?? []).filter(l => l.startsWith('Label_')),
  ...(r.starred && r.star_kind && r.star_kind !== PLAIN_STAR ? { star: r.star_kind } : {}),
})

/** One conversation per line, newest message first; bold when anything in it is unread. */
export function groupThreads(rows: Row[], max = 200): Item[] {
  const by = new Map<string, Item>()
  for (const r of rows) {
    const k = r.mailbox_id + ':' + r.thread_id
    const g = by.get(k)
    if (!g) by.set(k, { ...toItem(r), count: 1 })
    else {
      g.count = (g.count ?? 1) + 1; g.unread = g.unread || !!r.unread; g.has_att = g.has_att || !!r.has_att; g.starred = g.starred || !!r.starred
      if (!g.star && r.starred && r.star_kind && r.star_kind !== PLAIN_STAR) g.star = r.star_kind   // the newest marked message's mark
      for (const l of r.labels ?? []) if (l.startsWith('Label_') && !g.labels.includes(l)) g.labels.push(l)
    }
  }
  return [...by.values()].slice(0, max)
}

/**
 * Gmail stars a whole conversation when any message in it is starred, and that is often a reply that was sent, so not
 * in the inbox (Trae, 11/30/26: "RED ROOSTERS FLOW PACKING SLIP" has a purple ? in Gmail and none in RPMail's inbox).
 * So each listed conversation takes the star of its newest starred message, wherever that message is.
 */
export async function threadStars<T extends Item>(items: T[]): Promise<T[]> {
  const want = items.filter(i => !i.starred || !i.star)
  if (!want.length) return items
  const admin = createAdminClient()
  const byBox = new Map<string, string[]>()
  for (const i of want) byBox.set(i.mailbox_id, [...(byBox.get(i.mailbox_id) ?? []), i.thread_id])
  const found = new Map<string, string | null>()   // mailbox:thread -> star kind of its newest starred message
  for (const [box, threads] of byBox) {
    const list = [...new Set(threads)]
    for (let i = 0; i < list.length; i += 150) {
      const { data } = await admin.from('rpmail_messages').select('thread_id, star_kind, date').eq('mailbox_id', box).eq('starred', true)
        .in('thread_id', list.slice(i, i + 150)).order('date', { ascending: false })
      for (const r of data ?? []) { const k = box + ':' + r.thread_id; if (!found.has(k)) found.set(k, (r.star_kind as string | null) ?? null) }
    }
  }
  return items.map(i => {
    const k = found.get(i.mailbox_id + ':' + i.thread_id)
    if (k === undefined) return i
    const mark = i.star ?? (k && k !== PLAIN_STAR ? k : undefined)
    return { ...i, starred: true, ...(mark ? { star: mark } : {}) }
  })
}

export const likeSafe = (w: string) => w.replace(/[,()%_*\\"']/g, ' ').trim()

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** The moment a calendar day starts in Eastern time. (Kept by name for the callers that are always Eastern.) */
export const easternDayStart = (day: string, plus = 0) => dayStartIn(day, plus)

export async function listMessages(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const admin = createAdminClient()
  const view = p.view || 'inbox'
  const snoozes = await mySnoozes(who.id, box.id)
  const asleep = new Set([...snoozes].filter(([, z]) => z.kind === 'snooze' && !z.woke).map(([t]) => t))   // off this person's lists until the time comes
  const tag = (items: Item[]) => items.map(i => { const z = snoozes.get(i.thread_id); return z ? { ...i, snooze: z } : i })
  if (view === 'needs') {
    const { data } = await admin.rpc('rpmail_needs', { p_profile: who.id, p_mailbox: box.id, p_limit: 200 })
    return { messages: tag(await threadStars(((data ?? []) as Row[]).map(toItem))), total: (data ?? []).length }
  }
  if (view === 'snoozed' && !asleep.size) return { messages: [], total: 0 }
  if (p.label && !/^Label_[A-Za-z0-9_-]{1,40}$/.test(p.label)) throw new UserError('No such label.')
  const tz = DAY.test(p.after ?? '') || DAY.test(p.before ?? '') ? (await getPrefs(who)).tz : DEFAULT_TZ   // days are counted by the person's own clock
  /** The list asked for: the folder and every filter on screen. */
  const listed = () => {
    let q = admin.from('rpmail_messages').select(LIST_COLS).eq('mailbox_id', box.id)
    if (view === 'snoozed') q = q.in('thread_id', [...asleep])
    if (view === 'inbox') q = q.eq('in_inbox', true)
    else if (view === 'sent') q = q.eq('sent', true)
    else if (view === 'filed') q = q.eq('in_inbox', false).eq('sent', false)
    if (p.unread === '1') q = q.eq('unread', true)
    if (p.att === '1') q = q.eq('has_att', true)
    if (p.starred === '1') q = q.eq('starred', true)
    if (p.label) q = q.contains('labels', [p.label])
    if (p.from) { const s = likeSafe(p.from); if (s) q = q.or(`from_addr.ilike.%${s}%,from_name.ilike.%${s}%`) }
    if (DAY.test(p.after ?? '')) q = q.gte('date', dayStartIn(p.after, 0, tz))         // from the start of that day
    if (DAY.test(p.before ?? '')) q = q.lt('date', dayStartIn(p.before, 1, tz))        // through the end of that day
    if (p.site) { const s = likeSafe(p.site); if (s) q = q.or(`site.ilike.%${s}%,po.ilike.%${s}%,subject.ilike.%${s}%`) }
    return q
  }
  const shown = (rows: Row[], max = 200) => tag(groupThreads(rows.filter(r => view !== 'inbox' || !asleep.has(r.thread_id)), max))
  // Something typed in the search box: Gmail's own search, so the answer is the one Gmail gives (Trae, 11/30/26). It looks
  // in the folder picked for the search (Trae, 12/4/26: a search in Sent has to stay in Sent); Inbox, Sent and Filed are
  // handed to Gmail too, so it looks only there. The Mac helper for Proton reads in:inbox and passes over the others, and
  // the folder and filters on screen narrow what came back either way.
  const text = (p.q ?? '').trim().slice(0, 200)
  if (text.length > 1) {
    const scope = view === 'inbox' ? ' in:inbox' : view === 'sent' ? ' in:sent' : view === 'filed' ? ' -in:inbox -in:sent' : ''
    const hit = await gmailFind(box, text + scope, Date.now() + 25_000)
    if (hit) {
      const rows: Row[] = []
      for (let i = 0; i < hit.ids.length; i += 150) {
        const { data, error } = await listed().in('gmail_id', hit.ids.slice(i, i + 150))
        if (error) throw new Error('Could not load the list.')
        rows.push(...((data ?? []) as Row[]))
      }
      rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      const groups = await threadStars(shown(rows, FIND_MAX))
      return { messages: groups, total: groups.length, left: hit.left, slowed: hit.slowed, searched: 'gmail' as const }
    }
  }
  // No search, or the mailbox did not answer it: RPMail's own list (the inbox, its folders and the last 90 days).
  let q = listed()
  for (const word of text.split(/\s+/).map(likeSafe).filter(Boolean).slice(0, 6)) {
    q = q.or(`subject.ilike.%${word}%,from_name.ilike.%${word}%,from_addr.ilike.%${word}%,snippet.ilike.%${word}%,to_addrs.ilike.%${word}%,site.ilike.%${word}%,po.ilike.%${word}%`)
  }
  const { data, error } = await q.order('date', { ascending: false }).limit(800)
  if (error) throw new Error('Could not load the list.')
  const groups = await threadStars(shown((data ?? []) as Row[]))
  return { messages: groups, total: groups.length, ...(text.length > 1 ? { searched: 'saved' as const } : {}) }
}

const BARE_TAG = /<\/?(?:script|iframe|object|embed|noscript|form|link|base|meta)\b/gi

/**
 * Takes out of received mail anything that could run or load. The page also shows mail in a locked frame that cannot
 * run scripts or load anything; this is the second lock. Single passes, for the reason given in parse.ts.
 */
export function sanitizeHtml(html: string): string {
  // 1. Whole blocks, with what is inside them. One that is never closed keeps its opening tag for step 2, and what follows stays as words.
  const h = dropBlocks(html, 'script|iframe|object|embed|noscript')
  // 2. The tags themselves, wherever one is left.
  let out = '', i = 0
  for (;;) {
    BARE_TAG.lastIndex = i
    const m = BARE_TAG.exec(h)
    if (!m) { out += h.slice(i); break }
    out += h.slice(i, m.index)
    const gt = h.indexOf('>', BARE_TAG.lastIndex)
    if (gt < 0) break                            // a tag that never ends: a browser shows nothing after it either
    i = gt + 1
  }
  return out
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, 'blocked:')
}

export type ThreadItem = { id: string; date: number; from_name: string; from_addr: string; to_addrs: string; snippet: string; unread: boolean; sent: boolean }

/**
 * The other messages in the conversation, oldest first, read live from Gmail: who, when and Gmail's short preview only.
 * Nothing is stored, and no message text is fetched until the person opens that message. Drafts, Trash and Spam are left out.
 * If Gmail does not answer, the short list RPMail already holds is used instead (it may miss mail older than 90 days).
 */
async function restOfThread(box: Mailbox, m: GMessage, sites: Set<string>): Promise<ThreadItem[]> {
  try {
    const t = await gmail<{ messages?: GMessage[] }>(box.id, 'threads/' + m.threadId, { params: { format: 'metadata', metadataHeaders: ['From', 'To', 'Cc', 'Subject'] }, tries: 1 })   // asked once: a slow Gmail must not hold up opening the message
    return (t?.messages ?? []).filter(x => x.id !== m.id && !isHidden(x.labelIds)).slice(-100).map(x => {
      const r = toRow(box, x, sites)
      return { id: x.id, date: Date.parse(r.date), from_name: r.from_name, from_addr: r.from_addr, to_addrs: r.to_addrs, snippet: r.snippet, unread: r.unread, sent: r.sent }
    }).sort((a, b) => a.date - b.date)
  } catch {
    const { data } = await createAdminClient().from('rpmail_messages').select('gmail_id, date, from_name, from_addr, to_addrs, snippet, unread, sent')
      .eq('mailbox_id', box.id).eq('thread_id', m.threadId).neq('gmail_id', m.id).order('date', { ascending: true }).limit(100)
    return (data ?? []).map(t => ({ id: t.gmail_id as string, date: Date.parse(t.date as string), from_name: (t.from_name as string) ?? '', from_addr: (t.from_addr as string) ?? '',
      to_addrs: (t.to_addrs as string) ?? '', snippet: (t.snippet as string) ?? '', unread: !!t.unread, sent: !!t.sent }))
  }
}

async function liveMessage(box: Mailbox, id: string): Promise<GMessage> {
  const m = await gmail<GMessage>(box.id, 'messages/' + id, { params: { format: 'full' } })
  if (!m) throw new UserError('That message is no longer in Gmail.')
  return m
}

/** Open one message: read live from Gmail. This never marks it read by itself: the RPMail page asks for that separately
 *  when a person opens a message (12/4/26), and RP Assist reading an email leaves it as it was. Nothing of the body is stored. */
export async function readMessage(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const id = gid(p.id)
  const admin = createAdminClient()
  // Everything that does not need the message itself is asked for at the same time as the message, not one after another.
  const [m, sites, done, snoozes, kept] = await Promise.all([
    liveMessage(box, id),
    knownSites(box.company_id),
    admin.from('rpmail_done').select('gmail_id').eq('profile_id', who.id).eq('mailbox_id', box.id).eq('gmail_id', id).maybeSingle().then(r => r.data),
    mySnoozes(who.id, box.id),
    admin.from('rpmail_messages').select('star_kind').eq('mailbox_id', box.id).eq('gmail_id', id).maybeSingle().then(r => r.data),   // which star or mark Gmail shows
  ])
  const row = toRow(box, m, sites)
  const rest = restOfThread(box, m, sites)   // asked for now, used at the end: it runs while the rest of this is worked out
  const saved = isHidden(m.labelIds) ? Promise.resolve() : admin.from('rpmail_messages').upsert(row, { onConflict: 'mailbox_id,gmail_id' }).then(() => undefined)
  const { plain, html, files } = walkParts(m.payload)
  let safe = html ? sanitizeHtml(html) : null
  if (safe) {
    // Pictures that are part of the message itself (logos in a signature, pasted screenshots) are put in place, all fetched at once.
    let budget = 6_000_000
    const want = files.filter(f => f.inline && f.cid && f.attachmentId && f.type.startsWith('image/') && f.size < 2_000_000 && safe!.includes('cid:' + f.cid)).slice(0, 12)
      .filter(f => (budget -= f.size) >= 0)
    const got = await Promise.all(want.map(f => gmail<{ data?: string }>(box.id, `messages/${id}/attachments/${f.attachmentId}`).catch(() => null)))
    want.forEach((f, i) => { const d = got[i]?.data; if (d) safe = safe!.split('cid:' + f.cid).join(`data:${f.type};base64,${b64url(d).toString('base64')}`) })
  }
  const h = headerMap(m.payload)   // first of each name: the topmost Authentication-Results, added on arrival
  const snooze = snoozes.get(m.threadId)
  const [thread, proton] = await Promise.all([rest, isRelayBox(box.id), saved])
  return {
    ...toItem({ ...row, star_kind: (kept?.star_kind as string | null) ?? null }), cc_addrs: row.cc_addrs, to_full: decodeWords(h['to'] ?? ''), cc_full: decodeWords(h['cc'] ?? ''),
    text: bodyText(plain, html).slice(0, 400_000), html: safe && safe.length < 3_000_000 ? safe : null,
    attachments: files.map((f, i) => ({ i, name: f.name, type: f.type, size: f.size, inline: f.inline })).filter(f => !f.inline || !safe),
    thread,
    done: !!done, hidden: isHidden(m.labelIds), ...(snooze ? { snooze } : {}),
    // The mailbox's own provider confirmed the sender's domain: only then may "Always show pictures from" act (12/4/26).
    sender_ok: senderConfirmed(h['authentication-results'], row.from_addr, proton ? AUTH_SERVERS.proton : AUTH_SERVERS.gmail),
  }
}

const INLINE_OK = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain'])

/** One attachment, streamed from Gmail. The file name and type come from Gmail, never from the request. */
export async function readAttachment(who: Me, p: Record<string, string>): Promise<Response> {
  const box = await mailboxFor(who, p.mailbox)
  const id = gid(p.id)
  const m = await liveMessage(box, id)
  const f = walkParts(m.payload).files[Number(p.i)]
  if (!f?.attachmentId) throw new UserError('No such attachment.')
  if (f.size > 26_000_000) throw new UserError('That attachment is too large to open here. Open it in Gmail.')
  const a = await gmail<{ data?: string }>(box.id, `messages/${id}/attachments/${f.attachmentId}`)
  if (!a?.data) throw new UserError('Gmail did not return that attachment.')
  const inline = INLINE_OK.has(f.type) && p.download !== '1'
  const name = f.name.replace(/[\r\n"\\/]/g, '_').slice(0, 180) || 'attachment'
  return new Response(new Uint8Array(b64url(a.data)), { headers: {
    'Content-Type': inline ? f.type : 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    // Only PDFs, pictures and plain text open in the browser (none of them can run code); everything else downloads.
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
  } })
}

async function threadIds(box: Mailbox, threadId: string): Promise<string[]> {
  const t = await gmail<{ messages?: { id: string }[] }>(box.id, 'threads/' + threadId, { params: { format: 'minimal' } })
  return (t?.messages ?? []).map(m => m.id)
}
async function reindexThread(box: Mailbox, threadId: string) {
  const ids = await threadIds(box, threadId)
  const admin = createAdminClient()
  if (!ids.length) { await admin.from('rpmail_messages').delete().eq('mailbox_id', box.id).eq('thread_id', threadId); return }
  await loadMessages(box, ids, await knownSites(box.company_id))
}
export async function indexRow(box: Mailbox, id: string) {
  const { data } = await createAdminClient().from('rpmail_messages').select('gmail_id, thread_id, subject, in_inbox').eq('mailbox_id', box.id).eq('gmail_id', id).maybeSingle()
  if (data) return data as { gmail_id: string; thread_id: string; subject: string; in_inbox: boolean }
  const m = await liveMessage(box, id)
  return { gmail_id: id, thread_id: m.threadId, subject: decodeWords(headerMap(m.payload)['subject'] ?? ''), in_inbox: (m.labelIds ?? []).includes('INBOX') }
}

/** Mark a conversation read, or one message unread. */
export async function markRead(who: Me, p: { mailbox?: unknown; id?: unknown; unread?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  const id = gid(p.id)
  const row = await indexRow(box, id)
  const admin = createAdminClient()
  if (p.unread === true) {
    await gmail(box.id, `messages/${id}/modify`, { method: 'POST', body: { addLabelIds: ['UNREAD'] } })
    await admin.from('rpmail_messages').update({ unread: true }).eq('mailbox_id', box.id).eq('gmail_id', id)
  } else {
    await gmail(box.id, `threads/${row.thread_id}/modify`, { method: 'POST', body: { removeLabelIds: ['UNREAD'] } })
    await admin.from('rpmail_messages').update({ unread: false }).eq('mailbox_id', box.id).eq('thread_id', row.thread_id)
  }
  return { ok: true, unread: p.unread === true }
}

const PLACES = ['Archive', 'Inbox', 'Spam', 'Trash'] as const
type Place = typeof PLACES[number]

/** Archive / Inbox / Spam / Trash for a whole conversation. Trash is Gmail's Trash (kept 30 days), never a permanent delete. */
export async function fileMessage(who: Me, p: { mailbox?: unknown; id?: unknown; dest?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  const id = gid(p.id)
  const dest = p.dest as Place
  if (!PLACES.includes(dest)) throw new UserError('Mail can go to Archive, Inbox, Spam or Trash.')
  if ((dest === 'Trash' || dest === 'Spam') && !mayDelete(box)) throw new Forbidden(`You can read ${box.name} but not delete from it. An owner can change that in Settings, RPMail.`)
  const row = await indexRow(box, id)
  const admin = createAdminClient()
  const t = `threads/${row.thread_id}`
  if (dest === 'Archive') await gmail(box.id, `${t}/modify`, { method: 'POST', body: { removeLabelIds: ['INBOX'] } })
  else if (dest === 'Inbox') await gmail(box.id, `${t}/modify`, { method: 'POST', body: { addLabelIds: ['INBOX'], removeLabelIds: ['SPAM'] } })
  else if (dest === 'Spam') await gmail(box.id, `${t}/modify`, { method: 'POST', body: { addLabelIds: ['SPAM'], removeLabelIds: ['INBOX'] } })
  else await gmail(box.id, `${t}/trash`, { method: 'POST' })
  if (dest === 'Archive') await admin.from('rpmail_messages').update({ in_inbox: false }).eq('mailbox_id', box.id).eq('thread_id', row.thread_id)
  else if (dest === 'Inbox') await reindexThread(box, row.thread_id)
  else await admin.from('rpmail_messages').delete().eq('mailbox_id', box.id).eq('thread_id', row.thread_id)
  const { data: mv } = await admin.from('rpmail_moves').insert({ profile_id: who.id, mailbox_id: box.id, gmail_id: id, thread_id: row.thread_id,
    subject: (row.subject ?? '').slice(0, 300), from_place: row.in_inbox ? 'Inbox' : 'All Mail', to_place: dest }).select('id').single()
  if (dest === 'Trash' || dest === 'Spam') await logActivity(who, dest === 'Trash' ? 'trash' : 'spam', { box, detail: (row.subject ?? '').slice(0, 160) })
  return { ok: true, move_id: mv?.id ?? null, to: dest }
}

/** Put a filed conversation back where it was. A person can only undo their own moves. */
export async function undoMove(who: Me, p: { move?: unknown }) {
  const admin = createAdminClient()
  const { data: mv } = await admin.from('rpmail_moves').select('*').eq('id', Number(p.move) || 0).eq('profile_id', who.id).maybeSingle()
  if (!mv) throw new UserError('That move is not on your list.')
  if (mv.undone) throw new UserError('That one was already put back.')
  const box = await mailboxFor(who, mv.mailbox_id)
  const t = `threads/${mv.thread_id}`, one = `messages/${mv.gmail_id}`
  const back = mv.from_place === 'Inbox' ? ['INBOX'] : []
  // Each step must find the mail. "Not found" used to pass silently, so Undo said "Back in the inbox" while the mail
  // stayed in Trash (live on Work Proton, 11/30/26). The conversation is tried first, then the one message that was moved.
  const step = async (path: string, body?: unknown) =>
    (await gmail(box.id, `${t}/${path}`, { method: 'POST', ...(body ? { body } : {}) })) ?? (await gmail(box.id, `${one}/${path}`, { method: 'POST', ...(body ? { body } : {}) }))
  const where = mv.to_place === 'Trash' || mv.to_place === 'Spam' ? mv.to_place : 'its new place'
  const done = mv.to_place === 'Trash'
    ? (await step('untrash')) && (!back.length || await step('modify', { addLabelIds: back }))
    : mv.to_place === 'Spam' ? await step('modify', { removeLabelIds: ['SPAM'], addLabelIds: back })
    : mv.to_place === 'Archive' ? await step('modify', { addLabelIds: ['INBOX'] })
    : mv.label_id ? await step('modify', { removeLabelIds: [mv.label_id], addLabelIds: back })   // "moved to a label"
    : await step('modify', { removeLabelIds: ['INBOX'] })
  if (!done) throw new UserError(`It could not be put back from here: ${box.name} did not find it. It is still in ${where} there; open ${where} in ${box.name} to move it back.`)
  await reindexThread(box, mv.thread_id)
  await admin.from('rpmail_moves').update({ undone: true }).eq('id', mv.id)
  return { ok: true, back_to: mv.from_place === 'Inbox' ? 'the inbox' : mv.to_place === 'Inbox' ? 'where it was' : 'All Mail' }
}

/** Tick an item off your own lists (or put it back). Nothing changes in Gmail, and nobody else's lists change. */
export async function markDone(who: Me, p: { mailbox?: unknown; id?: unknown; on?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  const id = gid(p.id)
  const admin = createAdminClient()
  if (p.on === false) await admin.from('rpmail_done').delete().eq('profile_id', who.id).eq('mailbox_id', box.id).eq('gmail_id', id)
  else await admin.from('rpmail_done').upsert({ profile_id: who.id, mailbox_id: box.id, gmail_id: id }, { onConflict: 'profile_id,mailbox_id,gmail_id', ignoreDuplicates: true })
  return { ok: true, done: p.on !== false }
}

/** A person's signature for one mailbox: the plain wording, and the same with its formatting when it has any. */
export async function getSignature(who: Me, boxId: string): Promise<{ text: string; html: string | null; card: boolean }> {
  const { data } = await createAdminClient().from('rpmail_signatures').select('body, html, card_text, card_logo_type').eq('profile_id', who.id).eq('mailbox_id', boxId).maybeSingle()
  return { text: (data?.body as string | undefined) ?? '', html: (data?.html as string | null | undefined) || null, card: data?.card_text != null || data?.card_logo_type != null }
}
export async function setSignature(who: Me, p: { mailbox?: unknown; text?: unknown; html?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  // With formatting, the HTML is cleaned here and the plain wording is taken from the cleaned copy (as for a message).
  const sig = keptWording(p.html, p.text, 4000)
  await createAdminClient().from('rpmail_signatures').upsert({ profile_id: who.id, mailbox_id: box.id, body: sig.text, html: sig.html }, { onConflict: 'profile_id,mailbox_id' })
  return { ok: true, text: sig.text, html: sig.html }
}

const whenText = (ms: number, tz = DEFAULT_TZ) => new Date(ms).toLocaleString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

type Prep = { from: string; to: string; cc: string; subject: string; quoted: string; quotedHtml: string; forward: boolean; attachments: string[]; signature: string; signature_html: string | null
  msgid: string; refs: string; threadId: string; files: ReturnType<typeof walkParts>['files'] }

async function prep(who: Me, box: Mailbox, id: string, all: boolean, forward: boolean): Promise<Prep> {
  const m = await liveMessage(box, id)
  const h = headerMap(m.payload)
  const { plain, html, files } = walkParts(m.payload)
  const body = bodyText(plain, html)
  const from = parseAddrs(decodeWords(h['from'] ?? ''))[0] ?? { name: '', addr: '' }
  const toList = parseAddrs(decodeWords(h['to'] ?? '')).map(a => a.addr)
  const ccList = parseAddrs(decodeWords(h['cc'] ?? '')).map(a => a.addr)
  const mine = new Set([box.address, who.email].filter(Boolean))
  let subj = decodeWords(h['subject'] ?? '')
  const when = whenText(Number(m.internalDate ?? Date.now()), (await getPrefs(who)).tz)
  const sig = await getSignature(who, box.id)
  const msgid = (h['message-id'] ?? '').trim()
  const refs = (((h['references'] ?? '') + ' ' + msgid).match(/<[^>]+>/g) ?? []).slice(-20).join(' ')
  const base = { from: box.address, signature: sig.text, signature_html: sig.html, msgid, refs, threadId: m.threadId, files }
  if (forward) {
    if (!/^fwd?\s*:/i.test(subj)) subj = 'Fwd: ' + subj
    const head = `---------- Forwarded message ----------\nFrom: ${from.name} <${from.addr}>\nDate: ${when}\nSubject: ${decodeWords(h['subject'] ?? '')}\nTo: ${toList.join(', ')}`
      + (ccList.length ? `\nCc: ${ccList.join(', ')}` : '')
    return { ...base, to: '', cc: '', subject: subj, quoted: head + '\n\n' + body, quotedHtml: forwardQuoteHtml(head, body), forward: true, attachments: files.filter(f => !f.inline && f.attachmentId).map(f => f.name) }
  }
  let to = parseAddrs(decodeWords(h['reply-to'] ?? '')).map(a => a.addr)
  if (!to.length) to = from.addr ? [from.addr] : []
  if (mine.has(from.addr)) {
    // Replying to something this mailbox sent: it goes to the people it was sent to, not back to the mailbox.
    const others = toList.filter(a => !mine.has(a))
    if (others.length) to = others
  }
  const cc: string[] = []
  if (all) for (const a of [...toList, ...ccList]) if (!mine.has(a) && !to.includes(a) && !cc.includes(a)) cc.push(a)
  if (!/^re\s*:/i.test(subj)) subj = 'Re: ' + subj
  // The plain copy and the HTML copy quote the same lines of the original (never its own HTML, only its words).
  const head = `On ${when}, ${from.name} <${from.addr}> wrote:`, kept = body.split('\n').slice(0, 200)
  const quoted = head + '\n' + kept.map(l => '> ' + l).join('\n')
  return { ...base, to: to.join(', '), cc: cc.join(', '), subject: subj, quoted, quotedHtml: replyQuoteHtml(head, kept.join('\n')), forward: false, attachments: [] }
}

/** What the reply / forward box starts with. */
export async function draftPrep(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const d = await prep(who, box, gid(p.id), p.all === '1', p.fwd === '1')
  return { from: d.from, to: d.to, cc: d.cc, subject: d.subject, quoted: d.quoted, forward: d.forward, attachments: d.attachments, signature: d.signature, signature_html: d.signature_html }
}

const tooLong = (): never => { throw new UserError('That message is too long to send from here. Shorten it, or put the long part in an attached file.') }

/**
 * Send, or save to Gmail Drafts. Called only from the person's own Send / Save draft click.
 * mode 'new' | 'reply' | 'forward'. A forward carries the original's attachments along.
 * `schedule: true` (from the person's own Schedule click, confirmed): every check a send gets, then the message waits as a
 * draft in the mailbox and the draft's id comes back; lib/rpmail/schedule.ts sends it at the time picked.
 */
export async function sendMail(who: Me, p: { mailbox?: unknown; mode?: unknown; id?: unknown; to?: unknown; cc?: unknown; subject?: unknown; body?: unknown
  quote?: unknown; draft?: unknown; confirmed?: unknown; from?: unknown; files?: unknown; html?: unknown
  /** Add this person's designed signature (signature card) for the From mailbox under what they wrote. */
  card?: unknown
  /** A Gmail draft opened again in RPMail: it is updated (or sent) in place, and `keep` lists which of its files stay. */
  draft_id?: unknown; keep?: unknown; schedule?: unknown }) {
  // `src` is the mailbox the original message is in; `box` is the mailbox this goes out from (the From picker).
  const src = await mailboxFor(who, p.mailbox)
  // A draft lives in one mailbox, so it goes out from that one.
  const fromDraft = p.draft_id != null ? draftId(p.draft_id) : null
  const box = p.from && p.from !== src.id && !fromDraft ? await mailboxFor(who, p.from) : src
  if (!maySend(box)) throw new Forbidden(`You can read ${box.name} but not send from it. An owner can change that in Settings, RPMail.`)
  const mode = fromDraft ? 'new' : p.mode === 'reply' || p.mode === 'forward' ? p.mode : 'new'
  const scheduling = p.schedule === true
  const draft = p.draft === true && !scheduling
  if (!draft && p.confirmed !== true) throw new UserError(scheduling ? 'Press Schedule, then confirm.' : 'Press Send, then confirm.')
  const { to, cc } = cleanRecipients(String(p.to ?? ''), String(p.cc ?? ''), !draft)
  // A message written with formatting arrives as HTML. It is rebuilt from scratch here (cleanRich), and the plain text is
  // made from that same rebuilt copy, never taken from the page. So the rules below read exactly what will go out.
  const rich = typeof p.html === 'string' && p.html.trim() ? cleanRich(p.html.length > 600_000 ? tooLong() : p.html) : null
  if (rich && rich.text.length > 200_000) tooLong()
  const typed = (rich ? rich.text : String(p.body ?? '')).replace(/\s+$/, '').slice(0, 200_000)
  // With no bold, list or link in it, the message goes as plain text, exactly as before.
  let html = rich && hasFormatting(rich.html) ? rich.html : null
  let subject = String(p.subject ?? '').trim().slice(0, 400)
  let full = typed, inReplyTo: string | undefined, references: string | undefined, threadId: string | undefined
  const files: OutFile[] = []
  // The designed signature goes under what was written and above any quoted mail, with its logo inside the message.
  const card = p.card === true ? await getCard(who, box.id) : null
  const cardOut = card ? cardForSend(card, randomBytes(10).toString('hex') + '@rpmail') : null
  if (cardOut) {
    if (cardOut.text) full = typed + '\n\n' + cardOut.text
    html = (html ?? textToHtml(typed)) + '<div><br></div>' + cardOut.html
  }
  if (mode !== 'new') {
    const d = await prep(who, src, gid(p.id), false, mode === 'forward')
    if (!subject) subject = d.subject
    if (mode === 'forward' || p.quote !== false) {
      full = full + '\n\n' + d.quoted
      if (html !== null) html += '<div><br></div>' + d.quotedHtml
    }
    if (mode === 'reply') {
      if (!typed) throw new UserError('The reply is empty.')
      if (d.msgid) { inReplyTo = d.msgid; references = d.refs }
      if (box.id === src.id) threadId = d.threadId   // from another mailbox it still carries the reply headers, so the other side sees one conversation
    } else {
      let total = 0
      for (const f of d.files.filter(f => !f.inline && f.attachmentId)) {
        total += f.size
        if (total > 20_000_000) throw new UserError('The attachments on that message are too large to forward from here (over 20 MB). Forward it from Gmail.')
        const a = await gmail<{ data?: string }>(src.id, `messages/${gid(p.id)}/attachments/${f.attachmentId}`)
        if (!a?.data) throw new UserError(`Could not load the attachment ${f.name}.`)
        files.push({ name: f.name, type: f.type, data: b64url(a.data) })
      }
    }
  } else if (!(to.length || subject || typed)) throw new UserError('The message is empty.')
  if (fromDraft) {
    // Reopened draft: it keeps the conversation and reply headers it had, and the files on it that were not taken off.
    const c = await draftCarry(box, fromDraft, p.keep)
    inReplyTo = c.inReplyTo; references = c.references; threadId = c.threadId
    files.push(...c.files)
  }

  // Files the person attached themselves (they wait in private storage under their own id until now).
  const own = await takeAttachments(who, p.files)
  files.push(...own.files)
  // Pictures placed in the text: read from the same private folder, checked to be real pictures, and given a name the HTML can point at.
  const pics = rich?.pictures.length ? await takePictures(who, rich.pictures) : { files: [], paths: [] }
  const pictures = pics.files.map(f => ({ ...f, cid: randomBytes(10).toString('hex') + '@rpmail' }))
  if (cardOut?.picture) pictures.push(cardOut.picture)
  if (html !== null) pics.paths.forEach((path, i) => {
    html = html!.split(pictureTag(path)).join(`<img src="cid:${pictures[i].cid}" alt="${escAttr(pictures[i].name)}" style="max-width:100%;height:auto">`)
  })
  if ([...files, ...pictures].reduce((n, f) => n + f.data.length, 0) > MAX_ATTACH) throw new UserError('The attachments and pictures add up to more than 20 MB, which is more than email can carry. Take one off.')

  // The built-in pricing rule, then any rules the company wrote for itself. A refused send is written to the activity log.
  try {
    const crewReads = await noPricingAddresses(box.company_id), text = [subject, full, cardOut?.text ?? '', ...files.map(f => f.name), ...pictures.map(f => f.name)].join('\n')   // the card's words are read too
    pricingGuard(box.address, [...to, ...cc], text, crewReads)
    contentGuard(await contentRules(box.company_id), box.address, [...to, ...cc], text, crewReads)
  } catch (e) {
    if (e instanceof UserError) await logActivity(who, 'blocked_send', { box, detail: e.message.slice(0, 220) })
    throw e
  }

  // A company mailbox (Construction Dept, Invoices, ...) goes out under its own name, never the sender's.
  const raw = buildRaw({ fromName: box.send_name || (await getPrefs(who)).sender_name || who.name, fromAddr: box.address, to, cc, subject, body: full, inReplyTo, references, files,
    ...(html !== null ? { html: `<div dir="ltr">${html}</div>`, pictures } : {}) })
  const message = { raw, ...(threadId ? { threadId } : {}) }
  const admin = createAdminClient()
  // A reopened draft that is sent, saved again or scheduled again is no longer the one that was scheduled (Gmail does the same).
  const unschedule = () => fromDraft ? admin.from('rpmail_scheduled').update({ status: 'cancelled', error: 'The draft was changed or sent before the time came.' })
    .eq('mailbox_id', box.id).eq('draft_id', fromDraft).eq('status', 'waiting').then(() => null, () => null) : null
  if (scheduling) {
    const r = fromDraft
      ? await gmail<{ id?: string; message?: { threadId?: string } }>(box.id, 'drafts/' + fromDraft, { method: 'PUT', body: { id: fromDraft, message } })
      : await gmail<{ id?: string; message?: { threadId?: string } }>(box.id, 'drafts', { method: 'POST', body: { message } })
    if (!r?.id) throw new UserError('It could not be put in Drafts to wait there, so nothing was scheduled. Try again.')
    await unschedule()
    await dropAttachments([...own.paths, ...pics.paths])   // the draft carries them now
    return { ok: true, scheduled: true, draft_id: r.id, thread_id: r.message?.threadId ?? threadId ?? null, mailbox_id: box.id, from: box.address,
      to: [...to, ...cc].join(', '), subject }
  }
  if (draft) {
    const r = fromDraft
      ? await gmail<{ id?: string }>(box.id, 'drafts/' + fromDraft, { method: 'PUT', body: { id: fromDraft, message } })
      : await gmail<{ id?: string }>(box.id, 'drafts', { method: 'POST', body: { message } })
    await admin.from('rpmail_sent').insert({ profile_id: who.id, mailbox_id: box.id, kind: 'draft', to_addrs: [...to, ...cc].join(', ').slice(0, 1000), subject: subject.slice(0, 300), gmail_id: r?.id ?? null })
    await unschedule()
    await dropAttachments([...own.paths, ...pics.paths])
    await logActivity(who, 'draft', { box, detail: `To ${[...to, ...cc].join(', ').slice(0, 120) || '(nobody yet)'}: ${subject.slice(0, 120)}` })
    return { ok: true, draft: true, from: box.address }
  }
  // A reopened draft is brought up to date and then sent as itself, so Gmail does not keep the old copy in Drafts.
  if (fromDraft) await gmail(box.id, 'drafts/' + fromDraft, { method: 'PUT', body: { id: fromDraft, message } })
  const r = fromDraft
    ? await gmail<{ id?: string; threadId?: string }>(box.id, 'drafts/send', { method: 'POST', body: { id: fromDraft } })
    : await gmail<{ id?: string; threadId?: string }>(box.id, 'messages/send', { method: 'POST', body: message })
  await admin.from('rpmail_sent').insert({ profile_id: who.id, mailbox_id: box.id, kind: 'send', to_addrs: [...to, ...cc].join(', ').slice(0, 1000), subject: subject.slice(0, 300), gmail_id: r?.id ?? null })
  await unschedule()
  await dropAttachments([...own.paths, ...pics.paths])
  await logActivity(who, 'send', { box, detail: `To ${[...to, ...cc].join(', ').slice(0, 120)}: ${subject.slice(0, 120)}` })
  if (r?.id) await loadMessages(box, [r.id], await knownSites(box.company_id)).catch(() => null)
  return { ok: true, sent: true, to: [...to, ...cc].join(', '), from: box.address }
}

/**
 * Send a scheduled message: the draft that has been waiting in the mailbox. Called only by lib/rpmail/schedule.ts, for a
 * person who scheduled it themselves, when its time comes (or when they press Send now).
 * Everything is checked again first, as if they pressed Send right now: they still have the mailbox and may send from it,
 * the draft is still there and has someone to go to, and the pricing and blocked-content rules pass on what is in the
 * draft now (it may have been changed in Gmail since). Gmail is asked once only, so a send is never repeated by itself.
 */
export async function sendScheduled(who: Me, s: { mailbox_id: string; draft_id: string }) {
  const box = await mailboxFor(who, s.mailbox_id)
  if (!maySend(box)) throw new Forbidden(`You can no longer send from ${box.name}. An owner can change that in Settings, RPMail.`)
  const m = await getDraft(box, draftId(s.draft_id))
  const h = headerMap(m.payload)
  const addrs = (k: string) => parseAddrs(decodeWords(h[k] ?? '')).map(a => a.addr).filter(Boolean)
  const to = [...addrs('to'), ...addrs('cc'), ...addrs('bcc')]
  if (!to.length) throw new UserError('It has nobody to go to.')
  const subject = decodeWords(h['subject'] ?? '')
  const { plain, html, files } = walkParts(m.payload)
  const text = [subject, bodyText(plain, html), ...files.map(f => f.name)].join('\n')
  try {
    const crewReads = await noPricingAddresses(box.company_id)
    pricingGuard(box.address, to, text, crewReads)
    contentGuard(await contentRules(box.company_id), box.address, to, text, crewReads)
  } catch (e) {
    if (e instanceof UserError) await logActivity(who, 'blocked_send', { box, detail: e.message.slice(0, 220) })
    throw e
  }
  const r = await gmail<{ id?: string; threadId?: string }>(box.id, 'drafts/send', { method: 'POST', body: { id: s.draft_id }, tries: 1 })
  if (!r) throw new UserError('It was no longer in Drafts (it may have been sent or deleted somewhere else), so nothing was sent.')
  const admin = createAdminClient()
  await admin.from('rpmail_sent').insert({ profile_id: who.id, mailbox_id: box.id, kind: 'send', to_addrs: to.join(', ').slice(0, 1000), subject: subject.slice(0, 300), gmail_id: r.id ?? null })
  await logActivity(who, 'send', { box, detail: `Scheduled. To ${to.join(', ').slice(0, 110)}: ${subject.slice(0, 110)}` })
  if (r.id) await loadMessages(box, [r.id], await knownSites(box.company_id)).catch(() => null)
  return { id: r.id ?? null, to: to.join(', '), subject, box }
}

export { splitAddrList }
