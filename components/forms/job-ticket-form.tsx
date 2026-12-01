'use client'

import { useActionState, useState } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { SignaturePad } from '@/components/svc/signature-pad'
import { type JobTicketRow, type PickOption, MAX_CREW } from '@/lib/job-tickets'
import type { SaveResult, EmailResult } from '@/app/(app)/forms/job-ticket/actions'

const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-card disabled:bg-gray-50 disabled:text-gray-600'
const lbl = 'block text-xs font-medium text-gray-600 mb-1'


/** The whole ticket in one form. "Save" keeps it as a draft; "Send for manager signature" saves and locks it. */
export function JobTicketForm({ row, options, locked, action, techSigned }: {
  row: JobTicketRow; options: PickOption[]; locked: boolean; techSigned: boolean
  action: (prev: SaveResult | null, fd: FormData) => Promise<SaveResult>
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const start = (row.crew ?? []).length ? row.crew! : [{ name: '', hours: null }]
  const [crew, setCrew] = useState(start.map((c, i) => ({ k: i, name: c.name, hours: c.hours == null ? '' : String(c.hours) })))
  const [nextKey, setNextKey] = useState(start.length)
  const [f, setF] = useState({ job_label: row.job_label ?? '', customer: row.customer ?? '', location: row.location ?? '', wo: row.work_order_number ?? '' })
  const [pick, setPick] = useState<{ kind: 'job' | 'wo'; id: string } | null>(row.job_id ? { kind: 'job', id: row.job_id } : row.work_order_id ? { kind: 'wo', id: row.work_order_id } : null)
  const choose = (o: PickOption | null) => {
    setPick(o ? { kind: o.kind, id: o.id } : null)
    if (o) setF({ job_label: o.jobLabel ?? '', customer: o.customer ?? '', location: o.location ?? '', wo: o.wo ?? '' })
  }
  const total = crew.reduce((t, c) => t + (Number(c.hours) || 0), 0)

  return (
    <form action={formAction} className="rp-card p-4 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl} htmlFor="jt-date">Date</label><input id="jt-date" name="ticket_date" type="date" defaultValue={row.ticket_date} disabled={locked} className={inp} /></div>
        <div><label className={lbl} htmlFor="jt-tech">Tech</label><input id="jt-tech" name="tech_name" defaultValue={row.tech_name ?? ''} disabled={locked} className={inp} /></div>
      </div>

      {!locked && options.length > 0 && <JobPicker options={options} picked={pick} onPick={choose} />}
      <input type="hidden" name="pick_kind" value={pick?.kind ?? ''} />
      <input type="hidden" name="pick_id" value={pick?.id ?? ''} />
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl} htmlFor="jt-label">Job / site #</label><input id="jt-label" name="job_label" value={f.job_label} onChange={e => setF({ ...f, job_label: e.target.value })} disabled={locked} placeholder="SU-7415, 38446…" className={inp} /></div>
        <div><label className={lbl} htmlFor="jt-wo">Work order #</label><input id="jt-wo" name="work_order_number" value={f.wo} onChange={e => setF({ ...f, wo: e.target.value })} disabled={locked} placeholder="WOT…" className={inp} /></div>
        <div><label className={lbl} htmlFor="jt-cust">Customer</label><input id="jt-cust" name="customer" value={f.customer} onChange={e => setF({ ...f, customer: e.target.value })} disabled={locked} placeholder="7-Eleven, Sunoco…" className={inp} /></div>
        <div><label className={lbl} htmlFor="jt-loc">Location</label><input id="jt-loc" name="location" value={f.location} onChange={e => setF({ ...f, location: e.target.value })} disabled={locked} placeholder="Street, city" className={inp} /></div>
      </div>

      <div><label className={lbl} htmlFor="jt-work">Work performed</label><textarea id="jt-work" name="work_performed" rows={5} defaultValue={row.work_performed ?? ''} disabled={locked} className={inp} /></div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className={lbl}>Crew and hours</span>
          <span className="text-xs text-gray-500">Total {total} man-hours</span>
        </div>
        <div className="space-y-2">
          {crew.map((c, i) => (
            <div key={c.k} className="flex gap-2">
              <input name={`crew_name_${i}`} value={c.name} onChange={e => setCrew(cs => cs.map(x => x.k === c.k ? { ...x, name: e.target.value } : x))} disabled={locked} placeholder="Name" aria-label="Crew member name" className={`${inp} min-w-0 flex-1`} />
              <input name={`crew_hours_${i}`} value={c.hours} onChange={e => setCrew(cs => cs.map(x => x.k === c.k ? { ...x, hours: e.target.value } : x))} disabled={locked} inputMode="decimal" placeholder="Hrs" aria-label="Hours" className={`${inp.replace("w-full", "w-20")} shrink-0`} />
              {!locked && crew.length > 1 && <button type="button" onClick={() => setCrew(cs => cs.filter(x => x.k !== c.k))} aria-label="Remove crew member" className="shrink-0 px-2 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>}
            </div>
          ))}
        </div>
        {!locked && crew.length < MAX_CREW && (
          <button type="button" onClick={() => { setCrew(cs => [...cs, { k: nextKey, name: '', hours: '' }]); setNextKey(k => k + 1) }} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600"><Plus className="w-3.5 h-3.5" />Add crew member</button>
        )}
      </div>

      <div><label className={lbl} htmlFor="jt-mat">Materials used</label><textarea id="jt-mat" name="materials" rows={3} defaultValue={row.materials ?? ''} disabled={locked} className={inp} /></div>
      <div><label className={lbl} htmlFor="jt-notes">Notes (optional)</label><textarea id="jt-notes" name="notes" rows={2} defaultValue={row.notes ?? ''} disabled={locked} className={inp} /></div>

      {!locked && (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <button name="intent" value="save" disabled={pending} className="flex-1 rounded-xl border border-gray-300 bg-card text-sm font-semibold py-2.5 text-gray-800 disabled:opacity-60">{pending ? 'Saving…' : 'Save draft'}</button>
            <button name="intent" value="submit" disabled={pending} className="flex-1 rounded-xl bg-primary text-primary-foreground text-sm font-semibold py-2.5 disabled:opacity-60">Send for manager signature</button>
          </div>
          {!techSigned && <p className="text-xs text-gray-500">Sign below before sending it to the manager.</p>}
        </div>
      )}
      {state?.ok && !state.submitted && <p className="text-sm text-emerald-700">Saved.</p>}
      {state?.missing?.length ? <p className="text-sm text-amber-700">Saved. Still needed before it can go to the manager: {state.missing.join(', ')}.</p> : null}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  )
}

/**
 * Type a site, job or work order number (or a street / customer) and pick from the projects and work orders in
 * the system. Picking fills in Job / site, Work order #, Customer and Location; any of them can still be typed over.
 */
function JobPicker({ options, picked, onPick }: { options: PickOption[]; picked: { kind: string; id: string } | null; onPick: (o: PickOption | null) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const current = picked ? options.find(o => o.kind === picked.kind && o.id === picked.id) : null
  const words = q.toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, '')).filter(Boolean)
  const hay = (o: PickOption) => `${o.title} ${o.sub} ${o.wo ?? ''}`.toLowerCase().replace(/[^a-z0-9 ]/g, '')
  const hits = words.length ? options.filter(o => words.every(w => hay(o).replace(/ /g, '').includes(w) || hay(o).includes(w))).slice(0, 30) : []
  return (
    <div className="relative">
      <label className={lbl} htmlFor="jt-pick">Pull from a project or work order</label>
      {current ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm">
          <span className="min-w-0"><span className="mr-1.5 text-[10px] font-semibold uppercase text-blue-700">{current.kind === 'job' ? 'Project' : 'Work order'}</span><span className="font-medium text-gray-900">{current.title}</span><span className="block truncate text-xs text-gray-500">{current.sub}</span></span>
          <button type="button" onClick={() => onPick(null)} className="shrink-0 text-xs text-blue-700 underline">Change</button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input id="jt-pick" value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} autoComplete="off"
              placeholder="Site #, job #, WOT #, street or customer" className={`${inp} pl-9`} />
          </div>
          {open && words.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-gray-200 bg-card shadow-lg">
              {hits.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">Nothing matches. Type the job details below instead.</li> : hits.map(o => (
                <li key={`${o.kind}-${o.id}`}>
                  <button type="button" onClick={() => { onPick(o); setQ(''); setOpen(false) }} className="block w-full px-3 py-2 text-left hover:bg-gray-50">
                    <span className="mr-1.5 text-[10px] font-semibold uppercase text-blue-700">{o.kind === 'job' ? 'Project' : 'WO'}</span>
                    <span className="text-sm font-medium text-gray-900">{o.title}</span>
                    <span className="block truncate text-xs text-gray-500">{o.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

/** Tech signs while the ticket is a draft. */
export function TechSignature({ existing, signedLabel, locked, save }: { existing: string | null; signedLabel: string | null; locked: boolean; save: (dataUrl: string | null) => Promise<{ error?: string }> }) {
  return (
    <div className="space-y-2">
      <SignaturePad title="Tech signature" existingUrl={existing} signedLabel={signedLabel} disabled={locked} onSave={url => save(url)} />
      {existing && !locked && <button type="button" onClick={() => void save(null)} className="text-xs text-gray-500 underline">Re-sign</button>}
    </div>
  )
}

/** Manager signs after the tech sends it. On the tech's phone the manager types their name and title. */
export function ManagerSignature({ existing, signedLabel, ready, askName, save }: {
  existing: string | null; signedLabel: string | null; ready: boolean; askName: boolean
  save: (dataUrl: string, name?: string, title?: string) => Promise<{ error?: string }>
}) {
  if (!existing && !ready) return (
    <div className="rp-card p-4 text-sm text-gray-500"><span className="font-semibold text-gray-700">Manager signature.</span> The tech signs and sends the ticket first; then the manager signs here, on this phone or their own.</div>
  )
  return <SignaturePad title="Manager signature" existingUrl={existing} signedLabel={signedLabel} askName={askName} onSave={save} />
}

/** Email the PDF: only goes to the addresses typed here. */
export function JobTicketEmail({ action, sentTo }: { action: (prev: EmailResult | null, fd: FormData) => Promise<EmailResult>; sentTo: string | null }) {
  const [state, formAction, pending] = useActionState(action, null)
  return (
    <form action={formAction} className="space-y-2">
      <label className={lbl}>Email the PDF to (comma-separated)</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input name="send_to" type="text" inputMode="email" autoComplete="off" placeholder="name@example.com" className={inp} />
        <button disabled={pending} className="shrink-0 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-600/90 disabled:opacity-60">{pending ? 'Sending…' : 'Email PDF'}</button>
      </div>
      {state?.ok && <p className="text-sm text-emerald-700">Sent to {state.sentTo?.join(', ')}.</p>}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {!state && sentTo && <p className="text-xs text-gray-500">Last emailed to {sentTo}.</p>}
    </form>
  )
}
