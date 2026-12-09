import { createAdminClient } from '@/lib/supabase/admin'
import { gmail, pooled, headerMap, b64url, UserError, type GMessage } from './gmail'
import { mailboxFor, mayDelete, Forbidden, type Me, type Mailbox } from './access'
import { logActivity } from './activity'
import { walkParts, bodyText } from './sync'
import { decodeWords, parseAddrs } from './parse'
import { cleanRich, hasFormatting, textToHtml, pictureSrc } from './rich'
import { keepPicture } from './compose-ops'
import { withoutCard } from './card'
import type { OutFile } from './mime'

// RPMail: drafts saved to Gmail Drafts (from RPMail or from Gmail itself), listed and opened again to finish.
// A draft is read live from Gmail each time; nothing of it is stored here.

type GDraft = { id: string; message?: GMessage }
const DRAFT_ID = /^[\w-]{4,80}$/
export const draftId = (v: unknown): string => {
  const s = String(v ?? '')
  if (!DRAFT_ID.test(s)) throw new UserError('No such draft.')
  return s
}

/** The drafts in a mailbox, newest first: who it is to, the subject and the first words. */
export async function draftList(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const d = await gmail<{ drafts?: GDraft[] }>(box.id, 'drafts', { params: { maxResults: '50' } })
  const got = await pooled(d?.drafts ?? [], 6, x => gmail<GDraft>(box.id, 'drafts/' + x.id, { params: { format: 'metadata', metadataHeaders: ['To', 'Cc', 'Subject'] } }).catch(() => null))
  const drafts = got.filter((x): x is GDraft => !!x?.message).map(x => {
    const h = headerMap(x.message!.payload)
    return { id: x.id, thread_id: x.message!.threadId, date: Number(x.message!.internalDate ?? 0), to: parseAddrs(decodeWords(h['to'] ?? '')).map(a => a.addr).join(', '),
      subject: decodeWords(h['subject'] ?? ''), snippet: (x.message!.snippet ?? '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').slice(0, 200) }
  }).sort((a, b) => b.date - a.date)
  // A draft this person scheduled says when it goes out (only their own schedule: someone else's is not shown).
  const when = await scheduledFor(who, box.id, drafts.map(d => d.id))
  return { drafts: drafts.map(d => ({ ...d, scheduled_at: when.get(d.id) ?? null })) }
}

/** draft id -> when it is scheduled to go out, for the drafts this person scheduled in this mailbox. */
async function scheduledFor(who: Me, mailboxId: string, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map()
  const { data } = await createAdminClient().from('rpmail_scheduled').select('draft_id, send_at').eq('profile_id', who.id).eq('mailbox_id', mailboxId).eq('status', 'waiting').in('draft_id', ids)
  return new Map((data ?? []).map(r => [r.draft_id as string, Date.parse(r.send_at as string)]))
}

const MSG_ID = /^[0-9a-f]{10,24}$/

/**
 * Delete a draft (Trae, 12/9/26: right-click a draft in Drafts, Delete). Its message goes to Trash, where Gmail (or Proton)
 * keeps it 30 days: never a delete for good. A scheduled send of it is cancelled, since there is nothing left to send.
 * Gives back the message's id, so Undo can bring the draft back. In a shared mailbox it needs the right to delete there.
 */
export async function draftTrash(who: Me, p: Record<string, unknown>) {
  const box = await mailboxFor(who, p.mailbox)
  if (!mayDelete(box)) throw new Forbidden(`You can read ${box.name} but not delete from it. An owner can change that in Settings, RPMail.`)
  const id = draftId(p.draft)
  const d = await gmail<GDraft>(box.id, 'drafts/' + id, { params: { format: 'metadata', metadataHeaders: ['Subject'] } }).catch(() => null)
  const msg = d?.message?.id
  if (!msg || !MSG_ID.test(msg)) throw new UserError('That draft is no longer there. It may have been sent or deleted somewhere else.')
  await gmail(box.id, `messages/${msg}/trash`, { method: 'POST' })
  await createAdminClient().from('rpmail_scheduled').update({ status: 'cancelled', error: 'The draft was deleted before the time came.' })
    .eq('mailbox_id', box.id).eq('draft_id', id).eq('status', 'waiting')
  await logActivity(who, 'trash', { box, detail: 'Draft: ' + decodeWords(headerMap(d?.message?.payload)['subject'] ?? '').slice(0, 150) })
  return { message: msg }
}

/** Undo for draftTrash: the draft's message comes out of Trash and is a draft again. */
export async function draftUntrash(who: Me, p: Record<string, unknown>) {
  const box = await mailboxFor(who, p.mailbox)
  if (!mayDelete(box)) throw new Forbidden(`You can read ${box.name} but not delete from it.`)
  const msg = String(p.message ?? '')
  if (!MSG_ID.test(msg)) throw new UserError('No such draft.')
  await gmail(box.id, `messages/${msg}/untrash`, { method: 'POST' })
  return { ok: true }
}

export async function getDraft(box: Mailbox, id: string): Promise<GMessage> {
  const d = await gmail<GDraft>(box.id, 'drafts/' + id, { params: { format: 'full' } })
  if (!d?.message) throw new UserError('That draft is no longer in Gmail. It may have been sent or deleted somewhere else.')
  return d.message
}

/** What the compose box starts with when a draft is opened again. */
export async function draftOpen(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const m = await getDraft(box, draftId(p.draft))
  const h = headerMap(m.payload)
  const { plain, files } = walkParts(m.payload)
  let { html } = walkParts(m.payload)
  // The designed signature RPMail put in it comes back out of the text (the editor would flatten it); the tick to add it stays on.
  const carded = html ? withoutCard(html) : { html, had: false }
  html = carded.html
  // Pictures in the text (sent along with the draft, pointed at by "cid:") come back as the person's own waiting pictures,
  // so they show in the box and go out again with the message. At most 20, each a real picture under 20 MB.
  if (html) {
    for (const f of files.filter(f => f.inline && f.cid && f.attachmentId && f.type.startsWith('image/') && html!.includes('cid:' + f.cid)).slice(0, 20)) {
      const a = await gmail<{ data?: string }>(box.id, `messages/${m.id}/attachments/${f.attachmentId}`).catch(() => null)
      const path = a?.data ? await keepPicture(who, f.name, b64url(a.data)) : null
      if (path) html = html.split('cid:' + f.cid).join(pictureSrc(path))
    }
  }
  // Formatting written in Gmail is kept as far as RPMail's own allows (bold, italic, underline, lists, links); the rest is plain words.
  const rich = html ? cleanRich(html) : null
  const startHtml = rich && hasFormatting(rich.html) ? rich.html : textToHtml(bodyText(carded.had ? '' : plain, html).replace(/\s+$/, ''))   // the plain copy carries the card's words
  const scheduled_at = (await scheduledFor(who, box.id, [draftId(p.draft)])).get(draftId(p.draft)) ?? null
  return {
    scheduled_at,
    draft: draftId(p.draft), to: parseAddrs(decodeWords(h['to'] ?? '')).map(a => a.addr).join(', '), cc: parseAddrs(decodeWords(h['cc'] ?? '')).map(a => a.addr).join(', '),
    subject: decodeWords(h['subject'] ?? ''), html: startHtml, reply: !!h['in-reply-to'], card: carded.had,
    attachments: files.map((f, i) => ({ i, name: f.name, size: f.size, inline: f.inline, has: !!f.attachmentId })).filter(f => !f.inline && f.has).map(({ i, name, size }) => ({ i, name, size })),
  }
}

/**
 * For sending (or saving again) a draft that was opened in RPMail: the reply headers and conversation it belongs to,
 * and the files it already carried that the person kept.
 */
export async function draftCarry(box: Mailbox, id: string, keep: unknown): Promise<{ inReplyTo?: string; references?: string; threadId?: string; files: OutFile[] }> {
  const m = await getDraft(box, id)
  const h = headerMap(m.payload)
  const want = new Set(Array.isArray(keep) ? keep.map(Number).filter(n => Number.isInteger(n) && n >= 0) : [])
  const parts = walkParts(m.payload).files
  const files: OutFile[] = []
  let total = 0
  for (const [i, f] of parts.entries()) {
    if (!want.has(i) || f.inline || !f.attachmentId) continue
    total += f.size
    if (total > 20_000_000) throw new UserError('The files on that draft add up to more than 20 MB. Take one off.')
    const a = await gmail<{ data?: string }>(box.id, `messages/${m.id}/attachments/${f.attachmentId}`)
    if (!a?.data) throw new UserError(`Could not load ${f.name} from the draft. Take it off and attach it again.`)
    files.push({ name: f.name, type: f.type, data: b64url(a.data) })
  }
  const inReplyTo = (h['in-reply-to'] ?? '').trim() || undefined
  return { inReplyTo, references: (h['references'] ?? '').trim() || undefined, threadId: inReplyTo ? m.threadId : undefined, files }
}
