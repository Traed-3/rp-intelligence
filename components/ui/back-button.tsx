'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

/**
 * "Back" on every page that has a breadcrumb: goes back to the exact page you came from
 * (its filters, month and scroll) when that was a page in this app, else to `fallback`
 * (the breadcrumb's parent). The previous page is kept by FileViewerHost (sessionStorage `rp:nav`).
 */
export function BackButton({ fallback }: { fallback?: string }) {
  const router = useRouter()
  function go() {
    let prev: string | null = null
    try { prev = (JSON.parse(sessionStorage.getItem('rp:nav') ?? '{}') as { prev?: string | null }).prev ?? null } catch { /* none */ }
    const here = window.location.pathname + window.location.search
    if (prev && prev !== here && window.history.length > 1) router.back()
    else router.push(fallback ?? '/')
  }
  return (
    <button type="button" onClick={go} className="rp-crumb-back inline-flex items-center gap-1 font-medium text-primary hover:underline print:hidden">
      <ArrowLeft className="size-3.5" aria-hidden />Back
    </button>
  )
}
