'use client'

import { useState, useTransition } from 'react'
import { FOLD_CHOICES, foldLabel } from '@/lib/auto-fold'
import { saveNavFold } from './actions'

/** How long an opened list in the main menu (Construction, Human Resources ...) stays open before it folds back up by
 *  itself (Trae, 12/9/26). Never = as it always was. Saves on its own, at once; only this person's menu changes. */
export function NavFoldPicker({ start }: { start: number }) {
  const [value, setValue] = useState(start)
  const [note, setNote] = useState('')
  const [pending, run] = useTransition()
  return (
    <section className="rp-card mt-5 overflow-hidden">
      <div className="rp-card-head"><h2 className="rp-card-title">Menu lists</h2></div>
      <div className="space-y-2 px-5 py-4 text-sm">
        <label className="flex flex-wrap items-center gap-2">Fold an opened list in the menu, like Construction, back up
          <select className="rp-input !w-auto" aria-label="Fold an opened menu list back up" value={value} disabled={pending}
            onChange={e => {
              const m = Number(e.target.value)
              setValue(m); setNote('')
              run(async () => { await saveNavFold(m); setNote(m ? `Saved. An opened list folds back up ${m} minute${m === 1 ? '' : 's'} after you last used it.` : 'Saved. Lists stay open until you close them.') })
            }}>
            {FOLD_CHOICES.map(m => <option key={m} value={m}>{foldLabel(m)}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">Pressing the list or one of its pages starts its time again, and nothing folds while your pointer is on the menu. Never leaves the menu as it is now.</p>
        {note && <p className="text-xs text-success" role="status">{note}</p>}
      </div>
    </section>
  )
}
