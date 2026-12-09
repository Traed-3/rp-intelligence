'use client'
import { useTransition, type ReactNode } from 'react'

/**
 * A form that saves through a server action WITHOUT the browser clearing it afterwards.
 * `<form action={fn}>` resets the form when the action finishes, and a dropdown that React controls (`<select value>`)
 * then shows its first option ("—") even though the answer was saved (12/9/26: a tech pressed Save on an ICON survey
 * and every dropdown went blank). Submitting by hand skips that reset, so the screen keeps what was picked.
 */
export function KeepForm({ action, className, children }: { action: (fd: FormData) => Promise<unknown>; className?: string; children: ReactNode }) {
  const [pending, start] = useTransition()
  return (
    <form className={className} aria-busy={pending} onSubmit={e => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); start(async () => { await action(fd) }) }}>
      {children}
    </form>
  )
}
