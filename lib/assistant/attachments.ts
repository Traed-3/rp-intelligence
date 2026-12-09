// ============================================================
// RP Assist: documents a person attaches in the chat (file button, camera, paste, drag and drop) so RP Assist can read
// them and file them into DQF & Certs. PURE module (no server or browser imports): the chat box and the server both use it.
//
// How a file travels:
//   1. The browser asks POST /api/assistant/attachments for a one-time upload ticket, then sends the file STRAIGHT to the
//      private hr-compliance bucket (never through the app, so Vercel's request-size limit does not apply).
//      It waits under _assist/<company>/<person>/<id>, one folder per person.
//   2. The chat keeps only a reference ({ id, name, kind, size }) in sessionStorage, never the file itself.
//   3. Each question, the server reads the person's own waiting files and hands Claude the newest ones as a document
//      (PDF) or image block. Only ids in the person's own folder are ever read.
//   4. Filing moves the file into the employee's item folder (lib/compliance-files.ts). A file that is never filed is
//      deleted: the chat's remove / New chat buttons, and anything left over 24 hours (the person's next upload and the
//      daily DQF check sweep it).
// ============================================================

import { safeFileName } from '@/lib/compliance-files'

export const ATTACH_ROOT = '_assist'
/** Largest file accepted (a phone photo or a scanned DQF packet is well under this). */
export const MAX_ATTACH_BYTES = 15_000_000
export const MAX_ATTACH_MB = 15
/** Files on one message. */
export const MAX_PER_MESSAGE = 3
/** Newest files shown to Claude in one question, and the most bytes read for them. Older ones are named, not re-sent. */
export const MAX_SHOWN = 3
export const SHOW_BUDGET_BYTES = 18_000_000
/** A file that was not filed is deleted after this long. */
export const KEEP_HOURS = 24
/** Claude reads PDFs up to this many pages. */
export const MAX_PDF_PAGES = 100

export type AttachKind = 'pdf' | 'image'
/** What the chat keeps about an attached file. The id is also the stored file's name. */
export type AttachRef = { id: string; name: string; kind: AttachKind; size: number }

const BY_TYPE: Record<string, { ext: string; kind: AttachKind }> = {
  'application/pdf': { ext: 'pdf', kind: 'pdf' },
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/jpg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'image/gif': { ext: 'gif', kind: 'image' },
}
const BY_EXT: Record<string, { ext: string; kind: AttachKind }> = {
  pdf: BY_TYPE['application/pdf'], jpg: BY_TYPE['image/jpeg'], jpeg: BY_TYPE['image/jpeg'],
  png: BY_TYPE['image/png'], webp: BY_TYPE['image/webp'], gif: BY_TYPE['image/gif'],
}
/** What the file button offers. Phones offer the camera for image/*. */
export const ATTACH_ACCEPT = 'application/pdf,image/*'

const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? '')

/** PDF or picture, by its type, else by its name. Null = not a kind RP Assist can read. */
export function attachKindOf(type: string, name: string): { ext: string; kind: AttachKind } | null {
  return BY_TYPE[(type || '').toLowerCase()] ?? BY_EXT[extOf(name)] ?? null
}

/** Is this a file RP Assist will take? An error in plain words, or what it is. */
export function checkNewAttachment(p: { name?: unknown; type?: unknown; size?: unknown }): { error: string } | { name: string; ext: string; kind: AttachKind; size: number } {
  const name = String(p.name ?? '').trim().slice(0, 200) || 'document'
  const type = String(p.type ?? '').toLowerCase()
  const size = Number(p.size) || 0
  if (/hei[cf]/.test(type) || /\.(heic|heif)$/i.test(name))
    return { error: `"${name}" is an iPhone HEIC picture, which can't be read here. Take the picture with the camera button, or save it as a JPEG or PDF.` }
  const kind = attachKindOf(type, name)
  if (!kind) return { error: `"${name}" is not a PDF or a picture. Attach a PDF, JPEG, PNG or WebP.` }
  if (size <= 0) return { error: `"${name}" is empty.` }
  if (size > MAX_ATTACH_BYTES) return { error: `"${name}" is over ${MAX_ATTACH_MB} MB. Scan it at a lower quality or split it, then attach it again.` }
  return { name, ext: kind.ext, kind: kind.kind, size }
}

/** The stored name: 32 random hex letters, a dash, then the person's file name made safe, ending in the right extension. */
export function newAttachmentId(name: string, ext: string, hex32: string): string {
  let safe = safeFileName(name).replace(/^[._-]+/, '').slice(-70) || 'document'
  if (!(BY_EXT[extOf(safe)]?.ext === ext || (ext === 'jpg' && extOf(safe) === 'jpeg'))) safe = `${safe.replace(/\.[a-z0-9]{1,5}$/i, '')}.${ext}`
  return `${hex32}-${safe}`
}

const ID_RE = /^[0-9a-f]{32}-[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/
/** A well-formed attachment id (nothing that could climb out of the person's folder). */
export const isAttachmentId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v) && !v.includes('..') && !!BY_EXT[extOf(v)]

/** The person's own waiting folder. Everything RP Assist reads or deletes for them is inside it. */
export const attachFolder = (companyId: string, userId: string) => `${ATTACH_ROOT}/${companyId}/${userId}`
export const attachPath = (companyId: string, userId: string, id: string) => `${attachFolder(companyId, userId)}/${id}`

/** The file name the person sees, read back from the id. */
export const attachNameOf = (id: string) => id.slice(33)
export const attachKindFromId = (id: string): AttachKind => (BY_EXT[extOf(id)]?.kind ?? 'pdf')

/** References from the browser (saved chat or a message being sent): only well-formed ids, at most MAX_PER_MESSAGE. */
export function cleanRefs(raw: unknown): AttachRef[] {
  if (!Array.isArray(raw)) return []
  const out: AttachRef[] = []
  for (const r of raw as Record<string, unknown>[]) {
    if (out.length >= MAX_PER_MESSAGE) break
    const id = r?.id
    if (!isAttachmentId(id) || out.some(o => o.id === id)) continue
    const size = Math.max(0, Math.min(MAX_ATTACH_BYTES, Math.floor(Number(r.size) || 0)))
    out.push({ id, name: attachNameOf(id), kind: attachKindFromId(id), size })
  }
  return out
}

/** A waiting file RP Assist may file in this question (server side: only files really in the person's folder). */
export type AttachInfo = { id: string; name: string; kind: AttachKind; path: string; size: number }

/** What a waiting file looks like in the person's folder (storage list). */
export type StoredFile = { name: string; size: number; created_at?: string | null }

/**
 * Which of the files named in the chat Claude is shown in full this question: the newest ones that are still stored,
 * up to MAX_SHOWN and SHOW_BUDGET_BYTES. `order` lists ids oldest first, as they appear in the chat.
 */
export function pickShown(order: string[], stored: Map<string, StoredFile>): Set<string> {
  const shown = new Set<string>()
  let bytes = 0
  for (const id of [...new Set(order)].reverse()) {
    const f = stored.get(id)
    if (!f || f.size > MAX_ATTACH_BYTES) continue   // too big to show: never downloaded
    if (shown.size >= MAX_SHOWN) break
    if (bytes + f.size > SHOW_BUDGET_BYTES && shown.size) continue
    bytes += f.size
    shown.add(id)
  }
  return shown
}

/** Files in a person's folder older than KEEP_HOURS (never filed): to delete. */
export function staleFiles(files: StoredFile[], now = Date.now()): string[] {
  const cut = now - KEEP_HOURS * 3_600_000
  return files.filter(f => f.created_at && Date.parse(f.created_at) < cut).map(f => f.name)
}

/** The line Claude reads above each attached file. */
export const attachLabel = (id: string) => `Attached file "${attachNameOf(id)}" (attachment_id: ${id})`

/** The text sent when the person attaches a file and types nothing. */
export const DEFAULT_ATTACH_TEXT = 'Put this where it belongs.'
