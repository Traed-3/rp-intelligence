'use client'
import Link from 'next/link'
import { useEffect, useSyncExternalStore } from 'react'

const KEY = 'rp-start-page'

/** Put on a hub page (Forms, Construction) so the forms opened from it know where the person started. */
export function MarkOrigin({ origin }: { origin: 'forms' | 'construction' }) {
  useEffect(() => { try { sessionStorage.setItem(KEY, origin) } catch {} }, [origin])
  return null
}

const noSub = () => () => {}
const readOrigin = () => { try { return sessionStorage.getItem(KEY) } catch { return null } }

/**
 * Back link to where the person started: "← Forms" when they came in through Forms, otherwise "← Construction"
 * (only for people who can open Construction). `formsOnly` shows nothing unless they started from Forms.
 */
export function OriginBack({ construction, formsOnly, className = 'text-sm text-gray-500 hover:text-gray-700' }: { construction?: boolean; formsOnly?: boolean; className?: string }) {
  const origin = useSyncExternalStore(noSub, readOrigin, () => null)
  if (origin === 'forms') return <Link href="/forms" className={className}>← Forms</Link>
  if (formsOnly || !construction) return null
  return <Link href="/construction" className={className}>← Construction</Link>
}
