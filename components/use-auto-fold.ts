'use client'

import { useEffect, useRef } from 'react'
import { dueToFold } from '@/lib/auto-fold'

/**
 * Folds open menu lists back up `minutes` after they were last opened or used (lib/auto-fold.ts). `open` = the keys of the
 * lists open now; `fold(key)` closes one. Nothing folds while the pointer is over the menu (spread `hover` on it), so a
 * list never closes under the mouse; it folds once the pointer leaves, if its time is up. Call `touch(key)` when the
 * person uses a list (opens it again, picks something in it) to start its time again. With `minutes` 0 it does nothing.
 */
export function useAutoFold(minutes: number, open: string[], fold: (key: string) => void) {
  const used = useRef<Record<string, number>>({})
  const openNow = useRef(open)
  const foldNow = useRef(fold)
  const over = useRef(false)
  useEffect(() => {
    openNow.current = open
    foldNow.current = fold
    // A list that has just opened starts its time now; a list that closed forgets its time.
    const at = Date.now()
    for (const k of open) if (!(k in used.current)) used.current[k] = at
    for (const k of Object.keys(used.current)) if (!open.includes(k)) delete used.current[k]
  })
  useEffect(() => {
    if (!minutes) return
    const tick = setInterval(() => {
      if (over.current || document.visibilityState !== 'visible') return
      for (const k of dueToFold(openNow.current, used.current, minutes, Date.now())) { delete used.current[k]; foldNow.current(k) }
    }, 5_000)
    return () => clearInterval(tick)
  }, [minutes])
  return {
    touch: (key: string) => { used.current[key] = Date.now() },
    hover: { onPointerEnter: () => { over.current = true }, onPointerLeave: () => { over.current = false } },
  }
}
