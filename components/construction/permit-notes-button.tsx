'use client'

import { useActionState, useRef, useState } from 'react'
import { StickyNote, X } from 'lucide-react'

type ActionState = { error: string } | null

/**
 * "Notes" button for one permit. Opens a dialog with a quick "add a note" line
 * (stamped with today's date and your name) and the full notes, which can be
 * edited directly. Fenced with data-no-row-nav so it works inside clickable rows.
 */
export function PermitNotesButton({
  label,
  notes,
  action,
  compact = false,
}: {
  label: string
  notes: string | null
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  compact?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  // Remount the form each time the dialog opens so it always starts from the saved notes.
  const [openCount, setOpenCount] = useState(0)

  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await action(prev, fd)
    if (res === null) ref.current?.close()
    return res
  }, null)

  const count = notes ? notes.split('\n').filter(l => l.trim()).length : 0
  const inp = 'w-full rounded-lg border border-gray-300 bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <>
      <button
        type="button"
        data-no-row-nav
        onClick={() => { setOpenCount(c => c + 1); ref.current?.showModal() }}
        className={`inline-flex items-center gap-1 rounded-full border border-gray-300 bg-card text-gray-600 font-semibold hover:bg-gray-50 ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
        title="View or update this permit's notes"
      >
        <StickyNote className="w-3.5 h-3.5" />Notes{count > 0 ? <span className="text-gray-400 font-normal">{count}</span> : null}
      </button>

      <dialog
        ref={ref}
        data-no-row-nav
        onClick={e => { if (e.target === ref.current) ref.current?.close() }}
        className="rp-card m-auto w-[min(36rem,calc(100vw-2rem))] p-0 backdrop:bg-black/40 text-left whitespace-normal font-normal normal-case tracking-normal text-sm"
      >
        <form key={openCount} ref={formRef} action={formAction} className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-gray-900">Permit notes</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
            <button type="button" onClick={() => ref.current?.close()} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="w-4 h-4" /></button>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-gray-600">Add a note <span className="text-gray-400 font-normal">(saved with today’s date and your name)</span></span>
            <input
              type="text"
              name="add"
              autoFocus
              placeholder="e.g. Called Hash, final requested for Thursday"
              className={inp}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); formRef.current?.requestSubmit() } }}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-gray-600">All notes <span className="text-gray-400 font-normal">(edit to fix or remove a line)</span></span>
            <textarea name="notes" defaultValue={notes ?? ''} rows={9} className={`${inp} font-mono text-xs leading-relaxed`} />
          </label>

          {state?.error && <p className="text-xs text-red-600">{state.error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => ref.current?.close()} className="px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
            <button type="submit" disabled={pending} className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-60">
              {pending ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
