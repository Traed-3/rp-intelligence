'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowLeft, Download, ExternalLink } from 'lucide-react'
import { fileLinkKind, fileTitle, type FileKind } from '@/lib/file-links'

/**
 * ONE way every file in the app opens (Trae, 12/16/26). Mounted once in the (app) layout.
 *
 * Any link to a file (lib/file-links.ts decides) opens here, over the page, instead of a new tab.
 * The page underneath is never left, so its list, filters and scroll stay exactly as they were.
 * Back (the button, Esc, the browser's or phone's Back) closes it.
 * Cmd / Ctrl / middle click still opens a new tab; `data-no-viewer` on a link opts out,
 * `data-viewer` opts a link in that the rule does not know.
 *
 * It also remembers the page you were on before this one (sessionStorage `rp:nav`), which
 * BackButton uses to go back to exactly that list.
 */

type Open = { href: string; title: string; kind: FileKind }
const STATE_KEY = 'rpFileViewer'
const STORAGE_ORIGIN = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').origin } catch { return undefined } })()

export function FileViewerHost() {
  const [open, setOpen] = useState<Open | null>(null)
  const openRef = useRef<Open | null>(null)
  useEffect(() => { openRef.current = open }, [open])

  // Remember the previous in-app page for BackButton.
  const pathname = usePathname()
  useEffect(() => {
    const here = window.location.pathname + window.location.search
    try {
      const nav = JSON.parse(sessionStorage.getItem('rp:nav') ?? '{}') as { prev?: string; cur?: string }
      if (nav.cur !== here) sessionStorage.setItem('rp:nav', JSON.stringify({ prev: nav.cur ?? null, cur: here }))
    } catch { /* private mode: Back falls back to the breadcrumb */ }
  }, [pathname])

  const close = useCallback(() => {
    // The viewer added one history entry; stepping back removes it (and popstate closes the viewer).
    if (window.history.state?.[STATE_KEY]) window.history.back()
    else setOpen(null)
  }, [])

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.hasAttribute('download') || a.closest('[data-no-viewer]')) return
      const href = a.getAttribute('href')!
      const kind = fileLinkKind(href, window.location.origin, STORAGE_ORIGIN)
        ?? (a.hasAttribute('data-viewer') ? 'doc' : null)
      if (!kind) return
      e.preventDefault()
      e.stopPropagation() // a row that opens a record must not also fire
      const full = new URL(href, window.location.origin).toString()
      const title = a.getAttribute('data-viewer-title') || a.getAttribute('title') || fileTitle(full, a.textContent, window.location.origin)
      if (!openRef.current) window.history.pushState({ ...window.history.state, [STATE_KEY]: 1 }, '')
      openRef.current = { href: full, title, kind }
      setOpen(openRef.current)
    }
    function onPop() { if (openRef.current && !window.history.state?.[STATE_KEY]) { openRef.current = null; setOpen(null) } }
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPop)
    return () => { document.removeEventListener('click', onClick, true); window.removeEventListener('popstate', onPop) }
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = was; window.removeEventListener('keydown', onKey) }
  }, [open, close])

  if (!open) return null
  const downloadHref = open.href + (open.href.includes('?') ? '&' : '?') + 'download=1'
  const sameSite = open.href.startsWith(window.location.origin)
  return (
    <div role="dialog" aria-modal="true" aria-label={open.title}
      className="fixed inset-0 z-[60] flex flex-col bg-background print:hidden">
      <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button type="button" onClick={close} autoFocus
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
          <ArrowLeft className="size-4" />Back
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{open.title}</p>
        {/* Our own routes know ?download=1; storage links download through the browser's own menu. */}
        {sameSite && (
          <a href={downloadHref} data-no-viewer className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:underline">
            <Download className="size-4" /><span className="hidden sm:inline">Download</span>
          </a>
        )}
        <a href={open.href} target="_blank" rel="noopener noreferrer" data-no-viewer
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:underline">
          <ExternalLink className="size-4" /><span className="hidden sm:inline">New tab</span>
        </a>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-raised">
        {open.kind === 'image'
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={open.href} alt={open.title} referrerPolicy="no-referrer" className="mx-auto block max-w-full p-3" />
          : <iframe src={open.href} title={open.title} referrerPolicy="no-referrer" className="block h-full w-full border-0 bg-white" />}
      </div>
    </div>
  )
}
