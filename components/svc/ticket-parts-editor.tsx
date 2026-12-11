'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, X, Check, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PartPicker, type PickedPart } from '@/components/construction/part-picker'
import { saveTicketParts, setTicketPartsChecked, setTicketPartsPerson } from '@/app/(app)/service/tickets/inbox/actions'
import { ISSUE_LABEL, money, type Issue } from '@/lib/truck-parts'

const inp = 'w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500'

export type EditorLine = {
  qty: number | null
  description: string
  part_number: string | null
  source: string | null
  part_id: string | null
  cat_part_number: string | null
  sell_price: number | null
  issues: Issue[]
}

type Draft = EditorLine & { key: number; changed: boolean }

const FROM: Record<string, string> = { back: 'Back', front: 'Front', tag: 'Part tag', packing_list: 'Packing list', office: 'Office' }

/**
 * The ticket's part lines, fixable by the office (Trae, 12/11/26: "a way for her to be able to see that and fix them by looking
 * at ticket"). Changes save to the ticket; the truck parts report reads them from there.
 */
export function TicketPartsEditor({ docId, lines, docIssues, people, whoName, whoHow, personKey, checked }: {
  docId: string
  lines: EditorLine[]
  docIssues: Issue[]
  people: { key: string; name: string }[]
  whoName: string | null
  whoHow: string
  personKey: string | null
  checked: boolean
}) {
  const router = useRouter()
  const [rows, setRows] = useState<Draft[]>(() => lines.map((l, i) => ({ ...l, key: i, changed: false })))
  const [nextKey, setNextKey] = useState(lines.length)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, start] = useTransition()

  const edit = (key: number, patch: Partial<Draft>) => {
    setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch, changed: true } : r)))
    setDirty(true); setSaved(false)
  }
  const pick = (key: number, p: PickedPart) =>
    edit(key, { description: p.description, part_number: p.part_number, part_id: p.id, cat_part_number: p.part_number, sell_price: null })
  const add = () => {
    setRows(rs => [...rs, { qty: 1, description: '', part_number: null, source: 'office', part_id: null, cat_part_number: null, sell_price: null, issues: [], key: nextKey, changed: true }])
    setNextKey(k => k + 1); setDirty(true); setSaved(false)
  }
  const remove = (key: number) => { setRows(rs => rs.filter(r => r.key !== key)); setDirty(true); setSaved(false) }

  const save = () => start(async () => {
    setError(null)
    const r = await saveTicketParts(docId, rows.map(({ qty, description, part_number, source, part_id }) => ({ qty, description, part_number, source, part_id })))
    if (r?.error) { setError(r.error); return }
    setDirty(false); setSaved(true)
    router.refresh()
  })
  const markChecked = (v: boolean) => start(async () => {
    setError(null)
    const r = await setTicketPartsChecked(docId, v)
    if (r?.error) setError(r.error); else router.refresh()
  })
  const setPerson = (key: string) => start(async () => {
    setError(null)
    const r = await setTicketPartsPerson(docId, key || null)
    if (r?.error) setError(r.error); else router.refresh()
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <div>
          <p className="text-xs text-gray-400">Counted for</p>
          <p className={whoName ? 'text-gray-900 font-medium' : 'text-red-600 font-medium'}>{whoName ?? 'Nobody yet'}</p>
          <p className="text-xs text-gray-500">{whoHow}</p>
        </div>
        <label className="ml-auto text-xs text-gray-500">
          Whose parts are these?
          <select
            className={`${inp} mt-1 min-w-56`}
            value={personKey ?? ''}
            disabled={pending}
            onChange={e => setPerson(e.target.value)}
          >
            <option value="">Work it out (mailbox, truck, name on ticket)</option>
            {people.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
      </div>

      {docIssues.length > 0 && (
        <p className="text-xs text-amber-700">{docIssues.map(i => ISSUE_LABEL[i]).join(' · ')}: check the scan on the left.</p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
              <th className="py-1.5 pr-2 w-20">Qty</th>
              <th className="py-1.5 pr-2 min-w-56">Part / material</th>
              <th className="py-1.5 pr-2 w-40">Part #</th>
              <th className="py-1.5 pr-2 w-20">From</th>
              <th className="py-1.5 pr-2 w-36">Parts list</th>
              <th className="py-1.5 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 align-top">
            {rows.map(r => (
              <tr key={r.key}>
                <td className="py-1.5 pr-2">
                  <input
                    className={inp} inputMode="decimal" aria-label="Quantity"
                    value={r.qty ?? ''} placeholder="1"
                    onChange={e => { const v = e.target.value.trim(); const n = Number(v); edit(r.key, { qty: v === '' || !Number.isFinite(n) ? null : n }) }}
                  />
                </td>
                <td className="py-1.5 pr-2">
                  <PartPicker value={r.description} onChange={t => edit(r.key, { description: t })} onPick={p => pick(r.key, p)} placeholder="What it is, or search the parts list" />
                  {!r.changed && r.issues.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.issues.map(i => <span key={i} className={`text-[11px] rounded px-1.5 py-0.5 ${i === 'no_pn' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-800'}`}>{ISSUE_LABEL[i]}</span>)}
                    </div>
                  )}
                </td>
                <td className="py-1.5 pr-2">
                  <input
                    className={`${inp} font-mono text-xs`} aria-label="Part number" value={r.part_number ?? ''}
                    onChange={e => edit(r.key, { part_number: e.target.value || null, part_id: null, cat_part_number: null, sell_price: null })}
                  />
                </td>
                <td className="py-1.5 pr-2 text-xs text-gray-500">{FROM[r.source ?? ''] ?? '—'}</td>
                <td className="py-1.5 pr-2 text-xs">
                  {r.part_id
                    ? <span className="text-green-700">{r.cat_part_number ?? 'Picked'}{r.sell_price != null && <> · {money(r.sell_price)}</>}</span>
                    : r.changed ? <span className="text-gray-400">Checked when saved</span>
                    : <span className="text-gray-400">Not in parts list</span>}
                </td>
                <td className="py-1.5">
                  <button type="button" onClick={() => remove(r.key)} className="text-gray-400 hover:text-red-600" aria-label="Take this line off"><X className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="py-3 text-sm text-gray-400">No parts on this ticket.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={add} className="gap-1.5"><Plus className="w-4 h-4" />Add a line</Button>
        <Button type="button" size="sm" onClick={save} disabled={!dirty || pending}>{pending && dirty ? 'Saving…' : 'Save parts'}</Button>
        {saved && !dirty && <span className="text-xs text-green-700">Saved.</span>}
        <span className="ml-auto" />
        {checked
          ? <button type="button" onClick={() => markChecked(false)} disabled={pending} className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800"><RotateCcw className="w-3.5 h-3.5" />Parts checked · undo</button>
          : <Button type="button" variant="outline" size="sm" onClick={() => markChecked(true)} disabled={pending || dirty} className="gap-1.5" title={dirty ? 'Save your changes first' : undefined}><Check className="w-4 h-4" />Parts are right</Button>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-xs text-gray-400">
        Pick a part from the parts list to price it. &quot;Parts are right&quot; takes this ticket off the Needs fixing list even if a part is not in the parts list.
      </p>
    </div>
  )
}
