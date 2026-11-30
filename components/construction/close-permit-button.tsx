'use client'

import { useActionState, useRef } from 'react'
import { CheckCircle2, X } from 'lucide-react'

type ActionState = { error: string } | null

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * "Close" button for one permit. Opens a small dialog asking when the work was
 * completed (and, if known, the final inspection date), then marks the permit
 * Complete. Lives inside clickable board rows, so every click is fenced off with
 * data-no-row-nav.
 */
export function ClosePermitButton({
  label,
  action,
  compact = false,
}: {
  label: string
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  compact?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Close the dialog as soon as a submit comes back clean.
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await action(prev, fd)
    if (res === null) ref.current?.close()
    return res
  }, null)

  const max = today()
  const inp = 'w-full rounded-lg border border-gray-300 bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <>
      <button
        type="button"
        data-no-row-nav
        onClick={() => ref.current?.showModal()}
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
        title="Close this permit as work completed"
      >
        <CheckCircle2 className="w-3.5 h-3.5" />Close
      </button>

      <dialog
        ref={ref}
        data-no-row-nav
        onClick={e => { if (e.target === ref.current) ref.current?.close() }}
        className="rp-card m-auto w-[min(26rem,calc(100vw-2rem))] p-0 backdrop:bg-black/40 text-left whitespace-normal font-normal normal-case tracking-normal text-sm overflow-visible"
      >
        <form action={formAction} className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-gray-900">Close permit</p>
              <p className="text-xs text-gray-500 mt-0.5">{label} · marks it Complete and clears its alerts</p>
            </div>
            <button type="button" onClick={() => ref.current?.close()} className="text-gray-400 hover:text-gray-600" aria-label="Cancel"><X className="w-4 h-4" /></button>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-gray-600">Work completed on</span>
            <input type="date" name="date_completed" defaultValue={max} max={max} required className={inp} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">Final inspection passed on <span className="text-gray-400 font-normal">(if known)</span></span>
            <input type="date" name="inspection_date" max={max} className={inp} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">Note <span className="text-gray-400 font-normal">(optional)</span></span>
            <input type="text" name="note" placeholder="e.g. Passed per Starsky, ticket 9/16" className={inp} />
          </label>

          {state?.error && <p className="text-xs text-red-600">{state.error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => ref.current?.close()} className="px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
            <button type="submit" disabled={pending} className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60">
              {pending ? 'Closing…' : 'Close permit'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
