'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveNavAutoHide } from './actions'

/** Auto-hide the main menu (Trae, 12/11/26). Saves on its own, at once; only this person's screen changes. */
export function NavAutoHide({ start }: { start: boolean }) {
  const router = useRouter()
  const [on, setOn] = useState(start)
  const [note, setNote] = useState('')
  const [pending, run] = useTransition()
  return (
    <section className="rp-card mt-5 overflow-hidden">
      <div className="rp-card-head"><h2 className="rp-card-title">Main menu</h2></div>
      <div className="space-y-2 px-5 py-4 text-sm">
        <label className="flex items-center gap-2.5">
          <input type="checkbox" className="size-4 accent-[var(--acc)]" checked={on} disabled={pending}
            onChange={e => {
              const v = e.target.checked
              setOn(v); setNote('')
              run(async () => { await saveNavAutoHide(v); setNote(v ? 'Saved. The menu now stays hidden until you point at the left edge of the screen.' : 'Saved. The menu stays on the screen.'); router.refresh() })
            }} />
          Auto-hide the main menu
        </label>
        <p className="text-xs text-muted-foreground">The page gets the whole width. Move the pointer to the left edge of the screen (the short gold line) and the menu slides out; move off it and it slides away. Computer screen only; the phone is not changed.</p>
        {note && <p className="text-xs text-success" role="status">{note}</p>}
      </div>
    </section>
  )
}
