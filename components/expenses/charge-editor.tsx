'use client'

import { useState, useTransition } from 'react'
import { Flag, Pencil } from 'lucide-react'
import { setExpenseCharge, type ChargeChoice } from '@/app/(app)/expenses/receipts/actions'
import { SiteTag } from '@/components/ui/site-tag'
import { StatusPill } from '@/components/ui/status-pill'
import type { ChargeHint } from '@/lib/charge-suggest'
import type { ChargeKind } from '@/lib/expense-display'

export type TruckOption = { id: string; unit: string }

/**
 * The "Charged to" cell: what the receipt is charged to, a "Possibly <site>" flag when it is on a truck
 * but the tech was at a job site that day, and (office roles) a Change button to move it.
 */
export function ChargeEditor({ id, label, kind, hint, canEdit, trucks, assetId }: {
  id: string
  label: string
  kind: ChargeKind
  hint?: ChargeHint | null
  canEdit: boolean
  trucks: TruckOption[]
  assetId?: string | null
}) {
  const [editing, setEditing] = useState(false)
  const [mode, setMode] = useState<'site' | 'asset' | 'shop'>('site')
  const [site, setSite] = useState(hint?.site ?? (kind === 'site' ? label : ''))
  const [truck, setTruck] = useState(assetId ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function save(choice: ChargeChoice) {
    setError(null)
    start(async () => {
      const res = await setExpenseCharge(id, choice)
      if (res.error) setError(res.error)
      else setEditing(false)
    })
  }

  const why = hint
    ? `${hint.source === 'clock' ? 'Clocked in at' : 'Dispatched to'} ${hint.site} that day${hint.also.length ? ` (also ${hint.also.join(', ')})` : ''}`
    : ''

  return (
    <div data-no-row-nav className="space-y-1">
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        {kind === 'site' ? <SiteTag site={label} /> : kind === 'asset' ? <StatusPill tone="info">{label}</StatusPill> : <StatusPill>{label}</StatusPill>}
        {canEdit && !editing && (
          <button type="button" onClick={() => setEditing(true)} title="Change what this was charged to"
            className="rounded p-1 text-muted-foreground hover:text-primary print:hidden" aria-label="Change what this was charged to">
            <Pencil className="size-3.5" />
          </button>
        )}
      </div>

      {hint && kind === 'asset' && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-warning" title={why}>
          <Flag className="size-3.5 shrink-0" aria-hidden />
          <span>Possibly <span className="font-mono font-semibold">{hint.site}</span></span>
          {hint.also.length > 0 && <span className="text-muted-foreground">+{hint.also.length}</span>}
          {canEdit && !editing && (
            <button type="button" disabled={pending} onClick={() => save({ kind: 'site', site: hint.site })}
              className="font-medium text-primary hover:underline disabled:opacity-50 print:hidden">
              {pending ? 'Moving…' : `Charge to ${hint.site}`}
            </button>
          )}
        </div>
      )}

      {editing && (
        <form className="mt-1 flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-2 shadow-sm print:hidden"
          onSubmit={e => {
            e.preventDefault()
            save(mode === 'site' ? { kind: 'site', site } : mode === 'asset' ? { kind: 'asset', assetId: truck } : { kind: 'shop' })
          }}>
          <select value={mode} onChange={e => setMode(e.target.value as typeof mode)} className="rp-input !w-auto !py-1 text-xs" aria-label="Charge to">
            <option value="site">Job / site / store</option>
            <option value="asset">Truck / asset</option>
            <option value="shop">Shop Stock</option>
          </select>
          {mode === 'site' && (
            <input value={site} onChange={e => setSite(e.target.value)} placeholder="13400, SU-7100" autoFocus
              className="rp-input !w-28 !py-1 text-xs font-mono" aria-label="Site or store number" />
          )}
          {mode === 'asset' && (
            <select value={truck} onChange={e => setTruck(e.target.value)} className="rp-input !w-auto !py-1 text-xs" aria-label="Truck">
              <option value="">Pick a truck</option>
              {trucks.map(t => <option key={t.id} value={t.id}>{t.unit}</option>)}
            </select>
          )}
          <button type="submit" disabled={pending} className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50">
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={() => { setEditing(false); setError(null) }} className="px-1.5 py-1 text-xs text-muted-foreground hover:underline">Cancel</button>
          {hint && <p className="basis-full text-[11px] text-muted-foreground">{why}</p>}
        </form>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}
