'use client'

import { useActionState, useMemo, useState, useTransition } from 'react'
import { Check, Plus, Send, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StatusPill } from '@/components/ui/status-pill'
import { FOREMAN_REMINDER, REPORT_TIMES } from '@/lib/crew-dispatch'
import { addDispatchPerson, copyDay, deleteDispatch, saveDispatch, sendDay, type DispatchState } from '@/app/(app)/construction/dispatch/actions'

export type Choice = { value: string; label: string; hint?: string }

export type CardData = {
  id: string | null
  dispatch_date: string
  site_number: string
  report_time: string | null
  lead: string            // picker value
  crew: string[]          // picker values
  cc?: string[]           // picker values: office and managers copied on the alert
  equipment: string[]
  tools: string[]
  instructions: string
  goals: string
  foreman_reminder: boolean
  state: 'new' | 'draft' | 'sent' | 'changed'
  sentText?: string
  address?: string
}

function Message({ state }: { state: DispatchState }) {
  if (state?.error) return <p className="text-sm text-danger" role="alert">{state.error}</p>
  if (state?.ok) return <p className="text-sm text-success" role="status">{state.ok}</p>
  return null
}

/** Chips for what is picked, and a searchable tick list to add more. `allowNew` lets a label be typed that is not on the list. */
function MultiPick({ name, label, choices, initial, allowNew, placeholder }: {
  name: string; label: string; choices: Choice[]; initial: string[]; allowNew?: boolean; placeholder: string
}) {
  const [picked, setPicked] = useState<string[]>(initial)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const labelOf = useMemo(() => new Map(choices.map(c => [c.value, c.label])), [choices])
  const shown = choices.filter(c => !q || c.label.toLowerCase().includes(q.toLowerCase()))
  const typed = q.trim()
  const canAdd = !!allowNew && !!typed && !choices.some(c => c.label.toLowerCase() === typed.toLowerCase()) && !picked.includes(typed)
  const toggle = (v: string) => setPicked(p => (p.includes(v) ? p.filter(x => x !== v) : [...p, v]))

  return (
    <div>
      {/* The Pick / Done button sits right beside the label, next to where you tick and type (Trae, 12/8/26). */}
      <div className="flex flex-wrap items-center gap-2 mb-1.5">
        <span className="rp-label">{label}{picked.length > 0 && <span className="normal-case tracking-normal font-normal"> · {picked.length}</span>}</span>
        <Button type="button" size="sm" variant={open ? 'default' : 'outline'} onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open ? <><Check /> Done</> : picked.length ? 'Change' : <><Plus /> Pick</>}
        </Button>
      </div>
      <input type="hidden" name={name} value={JSON.stringify(picked)} />
      <div className="flex flex-wrap gap-1.5 min-h-8">
        {picked.length === 0 && !open && <button type="button" onClick={() => setOpen(true)} className="text-sm text-muted-foreground hover:text-foreground">{placeholder}</button>}
        {picked.map(v => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full border border-hairline bg-raised pl-2.5 pr-1 py-0.5 text-[13px] font-medium text-foreground">
            {labelOf.get(v) ?? v}
            <button type="button" onClick={() => toggle(v)} aria-label={`Remove ${labelOf.get(v) ?? v}`} className="rounded-full p-0.5 text-muted-foreground hover:text-danger"><X className="size-3.5" /></button>
          </span>
        ))}
      </div>
      {open && (
        <div className="mt-2 rounded-lg border border-hairline bg-card p-2">
          <div className="flex items-center gap-2">
            <input className="rp-input min-w-0 flex-1 sm:max-w-xs" placeholder={allowNew ? 'Search, or type a new one' : 'Search'} value={q} onChange={e => setQ(e.target.value)} autoFocus
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (canAdd) { toggle(typed); setQ('') } else if (shown.length === 1) { toggle(shown[0].value); setQ('') } } }} />
            <Button type="button" size="sm" onClick={() => { setOpen(false); setQ('') }}><Check /> Done</Button>
          </div>
          <div className="mt-2 max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-3">
            {canAdd && (
              <button type="button" onClick={() => { toggle(typed); setQ('') }} className="flex items-center gap-2 px-1.5 py-1.5 text-sm text-brand text-left sm:col-span-2">
                <Plus className="size-4" /> Add &ldquo;{typed}&rdquo;
              </button>
            )}
            {shown.map(c => (
              <label key={c.value} className="flex items-center gap-2 px-1.5 py-1.5 text-sm text-foreground rounded hover:bg-raised cursor-pointer">
                <input type="checkbox" checked={picked.includes(c.value)} onChange={() => toggle(c.value)} />
                <span className="min-w-0 truncate">{c.label}</span>
                {c.hint && <span className="text-xs text-muted-foreground shrink-0">{c.hint}</span>}
              </label>
            ))}
            {shown.length === 0 && !canAdd && <p className="px-1.5 py-2 text-sm text-muted-foreground">Nothing matches.</p>}
          </div>
        </div>
      )}
    </div>
  )
}

const STATE: Record<CardData['state'], { tone: 'muted' | 'warning' | 'success' | 'info'; text: string }> = {
  new: { tone: 'info', text: 'New crew' },
  draft: { tone: 'muted', text: 'Not dispatched' },
  sent: { tone: 'success', text: 'Dispatched' },
  changed: { tone: 'warning', text: 'Changed since it was sent' },
}

export function DispatchCard({ card, people, ccPeople, equipment, tools, sites, canWrite, onDone }: {
  card: CardData; people: Choice[]; ccPeople: Choice[]; equipment: Choice[]; tools: Choice[]; sites: string[]; canWrite: boolean; onDone?: () => void
}) {
  const [state, action, pending] = useActionState(async (prev: DispatchState, fd: FormData) => {
    const r = await saveDispatch(card.id, prev, fd)
    if (r?.ok && !card.id) onDone?.()
    return r
  }, null)
  const [deleting, startDelete] = useTransition()
  const s = STATE[card.state]
  const listId = `sites-${card.id ?? 'new'}`

  return (
    <form action={action} className="rp-card p-4 sm:p-5 space-y-4">
      <input type="hidden" name="dispatch_date" value={card.dispatch_date} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StatusPill tone={s.tone} dot>{s.text}</StatusPill>
          {card.sentText && <span className="text-xs text-muted-foreground">{card.sentText}</span>}
        </div>
        {card.address && <span className="text-sm text-muted-foreground">{card.address}</span>}
      </div>

      <fieldset disabled={!canWrite} className="space-y-4 min-w-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <label className="rp-label block mb-1" htmlFor={`site-${listId}`}>Site #</label>
            <input id={`site-${listId}`} name="site_number" className="rp-input" defaultValue={card.site_number} list={listId} placeholder="Shop, 33244, SU-8001" required autoComplete="off" />
            <datalist id={listId}>{sites.map(x => <option key={x} value={x} />)}</datalist>
          </div>
          <div>
            <label className="rp-label block mb-1" htmlFor={`time-${listId}`}>Shop spot time</label>
            <select id={`time-${listId}`} name="report_time" className="rp-input" defaultValue={card.report_time ?? '7:00'}>
              <option value="">No time</option>
              {REPORT_TIMES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="rp-label block mb-1" htmlFor={`lead-${listId}`}>Foreman / Lead</label>
            <select id={`lead-${listId}`} name="lead" className="rp-input" defaultValue={card.lead}>
              <option value="">Nobody picked</option>
              {people.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
        </div>

        <MultiPick name="crew" label="Team members" choices={people} initial={card.crew} placeholder="Pick the team" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <MultiPick name="equipment" label="Truck / Trailer / Equipment" choices={equipment} initial={card.equipment} allowNew placeholder="Pick trucks and equipment" />
          <MultiPick name="tools" label="Tools / Parts / Supplies" choices={tools} initial={card.tools} allowNew placeholder="Pick tools and supplies" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label className="rp-label block mb-1" htmlFor={`ins-${listId}`}>Instructions / Notes</label>
            <textarea id={`ins-${listId}`} name="instructions" rows={2} className="rp-input" defaultValue={card.instructions} placeholder="Details in the morning" />
          </div>
          <div>
            <label className="rp-label block mb-1" htmlFor={`goal-${listId}`}>Goals for the day</label>
            <textarea id={`goal-${listId}`} name="goals" rows={2} className="rp-input" defaultValue={card.goals} placeholder="To finish the job" />
          </div>
        </div>

        <MultiPick name="cc" label="CC the alert to (office and managers)" choices={ccPeople} initial={card.cc ?? []} placeholder="Nobody copied. Pick office staff or managers to get this dispatch too." />

        <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
          <input type="checkbox" name="foreman_reminder" defaultChecked={card.foreman_reminder} className="mt-0.5" />
          <span><span className="font-semibold">Foreman reminder.</span> <span className="text-muted-foreground">{FOREMAN_REMINDER}</span></span>
        </label>
      </fieldset>

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" name="intent" value="send" disabled={pending} variant="success">
            <Send /> {card.state === 'sent' || card.state === 'changed' ? 'Save and send again' : 'Save and dispatch'}
          </Button>
          <Button type="submit" name="intent" value="save" disabled={pending} variant="outline"><Check /> Save only</Button>
          {card.id && (
            <Button type="button" variant="destructive" disabled={deleting || pending} className="ml-auto"
              onClick={() => { if (window.confirm(`Remove the ${card.site_number || 'crew'} card from this day? This cannot be undone.`)) startDelete(() => deleteDispatch(card.id!)) }}>
              <Trash2 /> Remove
            </Button>
          )}
          {!card.id && onDone && <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>}
          <div className="basis-full"><Message state={state} /></div>
        </div>
      )}
    </form>
  )
}

/** "Add a crew" button that opens a blank card. */
export function NewDispatch(props: Omit<Parameters<typeof DispatchCard>[0], 'onDone' | 'card'> & { date: string; presetSite?: string; label?: string }) {
  const [open, setOpen] = useState(false)
  const [n, setN] = useState(0)
  if (!props.canWrite) return null
  if (!open) return <Button type="button" onClick={() => setOpen(true)}><Plus /> {props.label ?? 'Add a crew'}</Button>
  const blank: CardData = { id: null, dispatch_date: props.date, site_number: props.presetSite ?? '', report_time: '7:00', lead: '', crew: [], equipment: [], tools: [], instructions: '', goals: '', foreman_reminder: false, state: 'new' }
  return <DispatchCard key={n} {...props} card={blank} onDone={() => { setOpen(false); setN(x => x + 1) }} />
}

/** Copy the last day, and dispatch everything that has not gone out. */
export function DayActions({ date, copyFrom, copyLabel, dueCount, dayLabel }: { date: string; copyFrom?: string; copyLabel?: string; dueCount: number; dayLabel: string }) {
  const [state, setState] = useState<DispatchState>(null)
  const [busy, start] = useTransition()
  return (
    <div className="flex flex-wrap items-center gap-2">
      {copyFrom && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => start(async () => setState(await copyDay(copyFrom, date)))}>
          Copy {copyLabel}&rsquo;s crews
        </Button>
      )}
      {dueCount > 0 && (
        <Button type="button" variant="success" disabled={busy}
          onClick={() => { if (window.confirm(`Dispatch ${dueCount} ${dueCount === 1 ? 'crew' : 'crews'} for ${dayLabel}? Everyone on them is notified and emailed.`)) start(async () => setState(await sendDay(date))) }}>
          <Send /> Dispatch all ({dueCount})
        </Button>
      )}
      <Message state={state} />
    </div>
  )
}

/** A new hire with no login yet. */
export function AddPerson() {
  const [state, action, pending] = useActionState(addDispatchPerson, null)
  return (
    <form action={action} className="space-y-2">
      <input name="name" className="rp-input" placeholder="Name" required />
      <input name="email" type="email" className="rp-input" placeholder="Email (for the dispatch email)" />
      <Button type="submit" variant="outline" size="sm" disabled={pending}><Plus /> Add to the list</Button>
      <Message state={state} />
    </form>
  )
}
