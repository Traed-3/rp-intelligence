// RP Assist attachments, the server half (rules in ./attachments.ts). Everything here works inside ONE person's own
// waiting folder, _assist/<company>/<person>/, in the private hr-compliance bucket. Nothing is logged about a file's
// contents or name: these are personal records.

import { randomBytes } from 'node:crypto'
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { PDFDocument } from 'pdf-lib'
import { HR_BUCKET } from '@/lib/compliance'
import { DEMO_UPLOAD_MESSAGE } from '@/lib/demo'
import {
  ATTACH_ROOT, KEEP_HOURS, MAX_ATTACH_BYTES, MAX_PDF_PAGES, attachFolder, attachKindFromId, attachLabel, attachNameOf, attachPath,
  checkNewAttachment, isAttachmentId, newAttachmentId, pickShown, staleFiles, type AttachInfo, type AttachKind, type StoredFile,
} from './attachments'

type Admin = SupabaseClient
const store = (admin: Admin) => admin.storage.from(HR_BUCKET)

/** Step 1 of attaching: a one-time upload ticket for a new file in the person's folder. */
export async function prepareAttachment(admin: Admin, companyId: string, userId: string, meta: { name?: unknown; type?: unknown; size?: unknown }):
  Promise<{ error: string } | { id: string; path: string; token: string; name: string; kind: AttachKind; size: number }> {
  const ok = checkNewAttachment(meta)
  if ('error' in ok) return ok
  await sweepOwnStale(admin, companyId, userId).catch(() => {})
  const id = newAttachmentId(ok.name, ok.ext, randomBytes(16).toString('hex'))
  const path = attachPath(companyId, userId, id)
  const { data, error } = await store(admin).createSignedUploadUrl(path)
  if (error || !data) return { error: error?.message === DEMO_UPLOAD_MESSAGE ? DEMO_UPLOAD_MESSAGE : 'Could not get ready to attach the file. Try again.' }
  return { id, path, token: data.token, name: attachNameOf(id), kind: ok.kind, size: ok.size }
}

/** Delete some of the person's waiting files (remove button, New chat). Ids outside their folder are ignored. */
export async function removeAttachments(admin: Admin, companyId: string, userId: string, ids: unknown): Promise<number> {
  const list = (Array.isArray(ids) ? ids : []).filter(isAttachmentId).slice(0, 60)
  if (!list.length) return 0
  await store(admin).remove(list.map(id => attachPath(companyId, userId, id)))
  return list.length
}

/** The person's waiting files, by id. */
export async function listOwn(admin: Admin, companyId: string, userId: string): Promise<Map<string, StoredFile>> {
  const { data } = await store(admin).list(attachFolder(companyId, userId), { limit: 200 })
  const out = new Map<string, StoredFile>()
  for (const f of (data ?? []) as { name: string; created_at?: string | null; metadata?: { size?: number } | null }[]) {
    if (isAttachmentId(f.name)) out.set(f.name, { name: f.name, size: Number(f.metadata?.size ?? 0), created_at: f.created_at ?? null })
  }
  return out
}

/** Delete the person's own files left over KEEP_HOURS (run when they attach something new). */
export async function sweepOwnStale(admin: Admin, companyId: string, userId: string): Promise<number> {
  const old = staleFiles([...(await listOwn(admin, companyId, userId)).values()])
  if (old.length) await store(admin).remove(old.map(id => attachPath(companyId, userId, id)))
  return old.length
}

/** Everyone's files left over KEEP_HOURS (daily, from the DQF check). SQL function assist_attachments_stale, server only. */
export async function sweepStaleAttachments(admin: Admin): Promise<number> {
  const { data, error } = await admin.rpc('assist_attachments_stale', { p_hours: KEEP_HOURS })
  if (error) return 0
  const names = ((data ?? []) as unknown[]).map(n => (typeof n === 'string' ? n : String((n as { assist_attachments_stale?: string })?.assist_attachments_stale ?? '')))
    .filter(n => n.startsWith(ATTACH_ROOT + '/') && !n.includes('..'))
  if (names.length) await store(admin).remove(names)
  return names.length
}


type Block = Anthropic.Beta.BetaContentBlockParam

/** A picture the way Claude reads it best: upright, at most 2000 px on a side, JPEG. The stored copy is never changed. */
async function forClaude(buf: Buffer): Promise<Buffer> {
  return sharp(buf, { failOn: 'none' }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
}

/** Read one waiting file into a block for Claude, or a plain-words reason it can't be shown. */
async function readOne(admin: Admin, f: AttachInfo): Promise<Block | string> {
  if (f.size > MAX_ATTACH_BYTES) return `it is over ${Math.round(MAX_ATTACH_BYTES / 1e6)} MB`   // checked before downloading
  const { data, error } = await store(admin).download(f.path)
  if (error || !data) return 'it could not be read from storage just now'
  if (data.size > MAX_ATTACH_BYTES) return `it is over ${Math.round(MAX_ATTACH_BYTES / 1e6)} MB`
  const buf = Buffer.from(await data.arrayBuffer())
  if (f.kind === 'pdf') {
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return 'it is not really a PDF'
    try {
      const pages = (await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false })).getPageCount()
      if (pages > MAX_PDF_PAGES) return `it has ${pages} pages, more than the ${MAX_PDF_PAGES} RP Assist can read`
    } catch { /* let Claude try a PDF pdf-lib can't open */ }
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') }, title: f.name.slice(0, 200) }
  }
  try {
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: (await forClaude(buf)).toString('base64') } }
  } catch {
    return 'the picture could not be opened'
  }
}

/**
 * The attachments named in the chat, ready for Claude.
 *   `available` = files still waiting that RP Assist may file this question (only these ids are ever filed).
 *   `blocks(id)` = what goes into the message that attached it: a label line, then the file (newest ones only) or a note.
 */
export async function loadAttachments(admin: Admin, companyId: string, userId: string, order: string[]) {
  const ids = [...new Set(order.filter(isAttachmentId))]
  const available = new Map<string, AttachInfo>()
  const blocks = new Map<string, Block[]>()
  if (!ids.length) return { available, blocks, shown: 0 }
  const stored = await listOwn(admin, companyId, userId)
  for (const id of ids) {
    const f = stored.get(id)
    if (f) available.set(id, { id, name: attachNameOf(id), kind: attachKindFromId(id), path: attachPath(companyId, userId, id), size: f.size })
  }
  const shown = pickShown(ids, stored)
  const read = new Map<string, Block | string>()
  await Promise.all([...shown].map(async id => read.set(id, await readOne(admin, available.get(id)!))))
  // A file over the limit (uploaded past the size check) is named with the reason, never downloaded.
  for (const [id, f] of available) if (f.size > MAX_ATTACH_BYTES) read.set(id, `it is over ${Math.round(MAX_ATTACH_BYTES / 1e6)} MB`)
  for (const id of ids) {
    const label = attachLabel(id)
    const r = read.get(id)
    if (!available.has(id)) blocks.set(id, [{ type: 'text', text: `[${label} is no longer stored: it was filed, removed, or left over ${KEEP_HOURS} hours. It cannot be filed from here; if it is needed, ask the person to attach it again.]` }])
    else if (r && typeof r !== 'string') blocks.set(id, [{ type: 'text', text: label }, r])
    else if (typeof r === 'string') blocks.set(id, [{ type: 'text', text: `[${label} cannot be shown: ${r}. Tell the person, and that they can upload it on the item in DQF & Certs instead.]` }])
    else blocks.set(id, [{ type: 'text', text: `[${label}: an earlier file, still stored but not shown again in this question to save room. What you said about it earlier in the chat still holds.]` }])
  }
  return { available, blocks, shown: [...read.values()].filter(r => typeof r !== 'string').length }
}
