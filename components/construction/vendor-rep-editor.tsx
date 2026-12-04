'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DeleteButton } from '@/components/construction/delete-button'
import type { ActionState } from '@/app/(app)/construction/actions'
import type { VendorRep } from '@/components/construction/vendor-reps'

/**
 * Add, change or remove a vendor's sales reps on the vendor page. The server actions come in already
 * bound to the vendor (and rep), so this file only handles opening and closing the little form.
 */
const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500'
const lbl = 'block text-sm font-medium text-gray-700 mb-1'

type Save = (state: ActionState, formData: FormData) => Promise<ActionState>
type Result = { error: string } | { ok: true } | null
export type RepRow = { rep: VendorRep; save: Save; remove: () => Promise<void> }

function RepForm({ rep, save, onDone }: { rep?: VendorRep; save: Save; onDone: () => void }) {
  const [result, formAction, isPending] = useActionState<Result, FormData>(async (_prev, fd) => {
    const r = await save(null, fd)
    return r ?? { ok: true }
  }, null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  useEffect(() => { if (result && 'ok' in result) done.current() }, [result])
  const error = result && 'error' in result ? result.error : null

  return (
    <form action={formAction} className="mt-2 rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-3">
      {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={lbl}>Name <span className="text-red-500">*</span></label>
          <input name="name" className={inp} defaultValue={rep?.name ?? ''} required />
        </div>
        <div>
          <label className={lbl}>Phone</label>
          <input name="phone" type="tel" className={inp} defaultValue={rep?.phone ?? ''} />
        </div>
        <div>
          <label className={lbl}>Email</label>
          <input name="email" type="email" className={inp} defaultValue={rep?.email ?? ''} />
        </div>
        <div>
          <label className={lbl}>Title</label>
          <input name="title" className={inp} placeholder="Territory Manager, Dispatch…" defaultValue={rep?.title ?? ''} />
        </div>
        <div className="sm:col-span-2">
          <label className={lbl}>Area they cover</label>
          <input name="territory" className={inp} placeholder="Winchester / Front Royal / Strasburg" defaultValue={rep?.territory ?? ''} />
        </div>
        <div className="sm:col-span-2">
          <label className={lbl}>Note</label>
          <input name="note" className={inp} placeholder="Quoted 34516 in 2022" defaultValue={rep?.note ?? ''} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="main" defaultChecked={rep ? rep.sort === 0 : false} className="h-4 w-4 rounded border-gray-300" />
        Our main rep (list first)
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>{isPending ? 'Saving…' : rep ? 'Save rep' : 'Add rep'}</Button>
        <button type="button" onClick={onDone} className="text-sm text-gray-500 hover:text-gray-700">Cancel</button>
      </div>
    </form>
  )
}

export function VendorRepEditor({ rows, add }: { rows: RepRow[]; add: Save }) {
  const [open, setOpen] = useState<string | null>(null)   // a rep id, or 'new'
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Sales reps</p>
      {rows.length === 0 && <p className="mt-1 text-sm text-gray-500">No reps on file for this vendor.</p>}
      <ul className="mt-1 divide-y divide-gray-100">
        {rows.map(({ rep, save, remove }) => (
          <li key={rep.id} className="py-2 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                <span className="font-semibold text-gray-900">{rep.name}</span>
                {rep.sort === 0 && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">Main rep</span>}
                {rep.phone && <a href={`tel:${rep.phone.replace(/[^\d+]/g, '')}`} className="font-semibold text-blue-700 hover:text-blue-900 tabular-nums">{rep.phone}</a>}
                {rep.email && <a href={`mailto:${rep.email}`} className="text-gray-700 hover:text-blue-700 break-all">{rep.email}</a>}
              </div>
              <div className="flex items-center gap-4">
                <button type="button" onClick={() => setOpen(open === rep.id ? null : rep.id)} className="text-sm font-medium text-blue-700 hover:text-blue-900">Edit</button>
                <DeleteButton action={remove} confirm={`Remove ${rep.name} from this vendor?`} label="Remove" />
              </div>
            </div>
            {(rep.territory || rep.title || rep.note) && (
              <p className="text-gray-600">{[rep.territory ? `Covers ${rep.territory}` : null, rep.title, rep.note].filter(Boolean).join(' · ')}</p>
            )}
            {open === rep.id && <RepForm rep={rep} save={save} onDone={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      {open === 'new'
        ? <RepForm save={add} onDone={() => setOpen(null)} />
        : <button type="button" onClick={() => setOpen('new')} className="mt-2 text-sm font-semibold text-blue-700 hover:text-blue-900">+ Add a sales rep</button>}
    </div>
  )
}
