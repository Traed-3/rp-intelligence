// Which links open a FILE (a receipt, PDF, photo, scan, form) rather than another page.
// Trae, 12/16/26: "when you click open on the ticket receipt there's no way to get back to the list you
// were looking at ... this goes for any place in this software that opens an attachment or file."
// Those links used to open a new tab (a dead end in the phone app). The file viewer
// (components/file-viewer.tsx) catches every link this says is a file and shows it over the page,
// with a Back button, so the list underneath never goes away.
// Pure, so the browser and the tests share it.

export type FileKind = 'image' | 'doc'

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i
const DOC_EXT = /\.(pdf|txt)$/i

/** App routes that hand back a file (each checks who may see it, as before). */
const FILE_ROUTES: RegExp[] = [
  /\/(pdf|file)$/,                                   // /forms/jsa/<id>/pdf, /api/billing/quotes/<id>/pdf, /forms/tank-charts/<id>/file
  /\/photo\/[^/]+$/,                                 // /forms/accident/<id>/photo/2
  /^\/assets\/tools\/receipt\/[^/]+$/,
  /^\/training\/[^/]+\/certificate$/,
  /^\/api\/compliance\/(forms|documents)\/[^/]+$/,
  /^\/api\/construction\/(documents|survey-photos)\/[^/]+$/,
  /^\/api\/rpmail\/attachment$/,
]
const IMAGE_ROUTES: RegExp[] = [/\/photo\/[^/]+$/, /^\/api\/construction\/survey-photos\//]

/**
 * `null` = an ordinary link (a page, another website, a map, a CSV download): leave it alone.
 * `origin` is this site's; `storageOrigin` is the Supabase project's (receipts, photos and scans live there).
 */
export function fileLinkKind(href: string | null | undefined, origin: string, storageOrigin?: string): FileKind | null {
  if (!href) return null
  let u: URL
  try { u = new URL(href, origin) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  // A download is a download: CSV exports and "?download=1" keep working as they always did.
  if (u.searchParams.get('download') === '1' || /csv/i.test(u.pathname)) return null
  const path = u.pathname
  const ext: FileKind | null = IMAGE_EXT.test(path) ? 'image' : DOC_EXT.test(path) ? 'doc' : null

  if (storageOrigin && u.origin === storageOrigin) {
    return path.startsWith('/storage/v1/object/') ? ext ?? 'doc' : null
  }
  if (u.origin !== origin) return null
  if (ext) return ext
  if (!FILE_ROUTES.some(r => r.test(path))) return null
  return IMAGE_ROUTES.some(r => r.test(path)) ? 'image' : 'doc'
}

/** A short name for the viewer's title bar: the link's own words, else the file name. */
export function fileTitle(href: string, linkText: string | null | undefined, origin: string): string {
  const text = (linkText ?? '').replace(/\s+/g, ' ').trim()
  if (text && !/^(open|view|download|receipt|open full size ↗|download ↗)$/i.test(text) && text.length <= 80) return text
  try {
    const last = decodeURIComponent(new URL(href, origin).pathname.split('/').filter(Boolean).pop() ?? '')
    if (/\.[a-z0-9]{2,5}$/i.test(last)) return last.replace(/^[0-9a-f-]{20,}[-_]?/i, '') || last
  } catch { /* fall through */ }
  return text || 'File'
}

/** Only a path on this site may be used as a "go back to" address (never another site). */
export function safeBackPath(p: string | null | undefined): string | null {
  if (!p || !p.startsWith('/') || p.startsWith('//') || p.startsWith('/\\')) return null
  return p.slice(0, 2000)
}
