'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Re-reads the page it sits on every `seconds` while the tab is showing. Draws nothing. */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh() }, seconds * 1000)
    return () => clearInterval(t)
  }, [router, seconds])
  return null
}
