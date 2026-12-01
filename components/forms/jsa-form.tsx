'use client'

import { useActionState, useMemo, useState, useTransition } from 'react'
import { JSA_LIBRARY, type JsaTemplate } from '@/lib/jsa-library'
import { type JsaRow, type JsaExtra, type JsaCrew, ACK, HAZARDS, CONTROLS, MAX_CREW, MAX_EXTRA, sheetsFor, requiredPpe, requiredTraining, chemicalsFor, fmtStamp } from '@/lib/jsa'
import { SitePicker } from '@/components/forms/site-picker'
import { SignaturePad } from '@/components/svc/signature-pad'
import { inp, lbl } from '@/components/forms/form-bits'
import type { SiteHit } from '@/lib/site-survey'
import type { SubmitResult } from '@/app/(app)/forms/jsa/actions'

const band = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background'
const BLANK: JsaExtra = { task: '', hazard: '', control: '' }

/** One sheet's # / Task / Hazard / Control table, stacked so it reads on a phone. */
export function JsaSheetView({ sheet, open }: { sheet: JsaTemplate; open?: boolean }) {
  return (
    <details open={open} className="border-t border-gray-100 first:border-t-0 group">
      <summary className="px-4 py-3 cursor-pointer select-none flex items-center justify-between gap-3 hover:bg-gray-50">
        <span className="text-sm font-semibold text-gray-900">{sheet.title}</span>
        <span className="text-xs text-gray-500 shrink-0">{sheet.tasks.length} {sheet.tasks.length === 1 ? 'task' : 'tasks'} · <span className="text-blue-600 group-open:hidden">Show</span><span className="text-blue-600 hidden group-open:inline">Hide</span></span>
      </summary>
      <ol className="px-4 pb-4 space-y-3">
        {sheet.tasks.map((t, i) => (
          <li key={i} className="rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 text-sm font-semibold text-gray-900 flex gap-2"><span style={{ color: 'var(--gold)' }}>{i + 1}</span><span>{t.task}</span></div>
            <div className="divide-y divide-gray-100">
              {t.hazards.map((h, j) => (
                <div key={j} className="px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <div>
                    <div className={h.hazard === 'No hazard identified' ? 'text-gray-500' : 'font-medium text-gray-900'}>{h.hazard}</div>
                    {h.notes ? <div className="text-xs text-gray-500">Notes: {h.notes}</div> : null}
                  </div>
                  <ul className="text-gray-700 space-y-0.5">
                    {h.controls.map((c, k) => (
                      <li key={k} className={c.c === 'No controls necessary' ? 'text-gray-500' : ''}>{c.c}{c.notes ? <span className="block text-xs text-gray-500">Notes: {c.notes}</span> : null}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** The JSA in one form: the site, today's work (the sheets), site-specific hazards, and what the day requires. */
export function JsaForm({ row, locked, action, search }: {
  row: JsaRow; locked: boolean
  action: (prev: SubmitResult | null, fd: FormData) => Promise<SubmitResult>
  search: (q: string) => Promise<SiteHit[]>
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [site, setSite] = useState(row.site_number ?? '')
  const [store, setStore] = useState(row.store_name ?? '')
  const [address, setAddress] = useState(row.site_address ?? '')
  const [filled, setFilled] = useState<{ store: string; address: string } | null>(null)   // what the lookup last put in
  const [picked, setPicked] = useState<string[]>(row.templates)
  const [extra, setExtra] = useState<JsaExtra[]>(row.extra.length ? row.extra : [])

  // A finished JSA shows the wording it was signed with; an open one follows the picks as they change.
  const sheets = useMemo(() => (locked && row.sheets.length ? row.sheets : sheetsFor(picked)), [locked, row.sheets, picked])
  const ppe = requiredPpe(sheets, extra), training = requiredTraining(sheets), chemicals = chemicalsFor(sheets)
  const dirty = picked.join() !== row.templates.join() || JSON.stringify(extra.filter(e => e.task || e.hazard || e.control)) !== JSON.stringify(row.extra)

  // A site picked from the list always fills; an exact number typed only fills boxes that are empty or still hold the last lookup.
  const fill = (h: SiteHit, force: boolean) => {
    const s = h.site_name ?? '', a = h.address ?? ''
    if (force || !store.trim() || store === filled?.store) setStore(s)
    if (force || !address.trim() || address === filled?.address) setAddress(a)
    setFilled({ store: s, address: a })
  }
  const toggle = (ref: string) => setPicked(p => (p.includes(ref) ? p.filter(x => x !== ref) : [...p, ref]))
  const setRow = (i: number, k: keyof JsaExtra, v: string) => setExtra(rows => rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)))

  return (
    <form action={formAction} className="space-y-4">
      {picked.map(ref => <input key={ref} type="hidden" name="templates" value={ref} />)}
      <input type="hidden" name="extra" value={JSON.stringify(extra)} />
      <datalist id="jsa-hazards">{HAZARDS.map(h => <option key={h} value={h} />)}</datalist>
      <datalist id="jsa-controls">{CONTROLS.map(c => <option key={c} value={c} />)}</datalist>

      <div className="rp-card overflow-hidden">
        <div className={band}>Job</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Site number</label>
            <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => { setSite(h.site_number); fill(h, true) }} onExact={h => fill(h, false)} search={search} disabled={locked} placeholder="34006, SU-13400" className={inp} />
          </div>
          <div><label className={lbl}>Store / customer</label><input name="store_name" value={store} onChange={e => setStore(e.target.value)} disabled={locked} placeholder="7-Eleven" className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Address</label><input name="site_address" value={address} onChange={e => setAddress(e.target.value)} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Date</label><input name="jsa_date" type="date" defaultValue={row.jsa_date} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Prepared by (crew lead)</label><input name="prepared_by" defaultValue={row.prepared_by ?? ''} disabled={locked} autoComplete="name" className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>What is the crew doing today? (optional)</label><input name="work_description" defaultValue={row.work_description ?? ''} disabled={locked} placeholder="Replace RUL and PUL spill buckets, pour back" className={inp} /></div>
        </div>
      </div>

      {!locked && (
        <div className="rp-card overflow-hidden">
          <div className={`${band} flex justify-between gap-3`}><span>Today&apos;s work: pick every sheet that applies</span><span className="font-normal normal-case tracking-normal opacity-80">{picked.length} picked</span></div>
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {JSA_LIBRARY.map(t => {
              const on = picked.includes(t.ref)
              return (
                <button key={t.ref} type="button" aria-pressed={on} onClick={() => toggle(t.ref)}
                  className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-colors flex items-center gap-2.5 ${on ? 'bg-primary border-primary text-primary-foreground font-semibold' : 'bg-card border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
                  <span aria-hidden className={`shrink-0 w-4 h-4 rounded border flex items-center justify-center text-[11px] leading-none ${on ? 'border-current' : 'border-gray-400'}`}>{on ? '✓' : ''}</span>
                  <span className="min-w-0 flex-1 break-words">{t.title}</span>
                  <span className={`shrink-0 text-xs font-normal ${on ? 'opacity-80' : 'text-gray-400'}`}>{t.tasks.length}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="rp-card overflow-hidden">
        <div className={band}>Tasks, hazards and controls: go over these with the crew</div>
        {sheets.length ? sheets.map(sh => <JsaSheetView key={sh.ref} sheet={sh} open={sheets.length === 1} />)
          : <p className="p-4 text-sm text-gray-400">{locked ? 'No sheets were picked.' : 'Pick the work above and its tasks, hazards and controls show here.'}</p>}
      </div>

      {(!locked || extra.length > 0) && (
        <div className="rp-card overflow-hidden">
          <div className={band}>Site-specific hazards today (optional)</div>
          <p className="px-4 pt-3 text-xs text-gray-500">Anything this site has that the sheets do not cover: traffic through the lot, overhead lines, weather, an open excavation next to the work.</p>
          <div className="p-4 space-y-3">
            {extra.map((e, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-start">
                <input value={e.task} onChange={ev => setRow(i, 'task', ev.target.value)} disabled={locked} placeholder="Task" aria-label={`Row ${i + 1} task`} className={inp} />
                <input value={e.hazard} onChange={ev => setRow(i, 'hazard', ev.target.value)} disabled={locked} list="jsa-hazards" placeholder="Hazard" aria-label={`Row ${i + 1} hazard`} className={inp} />
                <input value={e.control} onChange={ev => setRow(i, 'control', ev.target.value)} disabled={locked} list="jsa-controls" placeholder="Control" aria-label={`Row ${i + 1} control`} className={inp} />
                {!locked && <button type="button" onClick={() => setExtra(rows => rows.filter((_, n) => n !== i))} className="text-xs text-gray-400 hover:text-red-600 underline py-2">Remove</button>}
              </div>
            ))}
            {!locked && extra.length < MAX_EXTRA && <button type="button" onClick={() => setExtra(rows => [...rows, { ...BLANK }])} className="px-3 py-1.5 rounded-lg border border-gray-300 bg-card text-sm text-gray-700 hover:bg-gray-50">+ Add a hazard</button>}
          </div>
        </div>
      )}

      <div className="rp-card overflow-hidden">
        <div className={band}>Required today</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className={lbl}>Required PPE</div>
            {ppe.length ? <ul className="flex flex-wrap gap-1.5">{ppe.map(p => <li key={p} className="px-2.5 py-1 rounded-full text-xs font-semibold text-white" style={{ background: 'var(--gold)' }}>{p}</li>)}</ul> : <p className="text-gray-400">None listed yet.</p>}
          </div>
          <div>
            <div className={lbl}>Required training</div>
            {training.length ? <ul className="list-disc ml-5 text-gray-700">{training.map(t => <li key={t}>{t}</li>)}</ul> : <p className="text-gray-400">None listed.</p>}
          </div>
          {chemicals.length > 0 && (
            <div className="sm:col-span-2">
              <div className={lbl}>Chemicals</div>
              <ul className="space-y-1.5">{chemicals.map(c => <li key={c.name} className="text-gray-700"><span className="font-semibold text-gray-900">{c.name}</span>{c.desc ? <span className="text-xs text-gray-500 block">{c.desc}</span> : null}</li>)}</ul>
            </div>
          )}
        </div>
      </div>

      <div className="rp-card p-4">
        <label className={lbl}>Notes (optional: nearest hospital, who to call, anything the crew should know)</label>
        <textarea name="notes" rows={3} defaultValue={row.notes ?? ''} disabled={locked} className={inp} />
      </div>

      {!locked && (
        <div className="space-y-3">
          {dirty && <p className="text-sm text-amber-800">You changed today&apos;s work. Press Save before the crew signs so they sign what is on the screen.</p>}
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" disabled={pending} className="px-5 py-3 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Save</button>
            <button name="intent" value="finish" disabled={pending} className="px-5 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">{pending ? 'Saving…' : 'Finish JSA'}</button>
          </div>
          {state?.missing?.length ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="font-semibold mb-1">Saved. Still needed to finish:</div>
              <ul className="list-disc ml-5">{state.missing.map(x => <li key={x}>{x}</li>)}</ul>
            </div>
          ) : null}
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.ok && !pending && <p className="text-sm text-emerald-700">Saved.</p>}
        </div>
      )}
    </form>
  )
}

/** Crew sign-in: the paper sheet's Name / Signature / Date table. Each person types their name and signs on the screen. */
export function JsaCrewSignIn({ crew, locked, names, add, remove }: {
  crew: JsaCrew[]; locked: boolean; names: string[]
  add: (name: string, dataUrl: string) => Promise<{ error?: string }>
  remove: (signedAt: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [, start] = useTransition()
  const signed = new Set(crew.map(c => c.name.toLowerCase()))
  return (
    <div className="rp-card overflow-hidden">
      <div className={`${band} flex justify-between gap-3`}><span>Crew sign-in</span><span className="font-normal normal-case tracking-normal opacity-80">{crew.length} signed</span></div>
      <p className="px-4 pt-3 text-sm font-semibold text-gray-900">{ACK}</p>
      {crew.length ? (
        <ul className="px-4 py-2 divide-y divide-gray-100">
          {crew.map(c => (
            <li key={c.signed_at} className="py-2 flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900 truncate">{c.name}</span>
                <span className="block text-xs text-gray-500">{fmtStamp(c.signed_at)}</span>
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.signature} alt={`${c.name} signature`} className="h-10 w-32 object-contain rounded bg-white border border-gray-200" />
              {!locked && <button type="button" onClick={() => start(() => remove(c.signed_at))} className="text-xs text-gray-400 hover:text-red-600 underline">Remove</button>}
            </li>
          ))}
        </ul>
      ) : <p className="px-4 py-3 text-sm text-gray-400">Nobody has signed yet.</p>}

      {!locked && crew.length < MAX_CREW && (
        <div className="p-4 pt-2 space-y-2 border-t border-gray-100">
          <label className={lbl} htmlFor="jsa-crew-name">Next person: print your name, then sign</label>
          <input id="jsa-crew-name" value={name} onChange={e => setName(e.target.value)} list="jsa-crew-names" autoComplete="off" placeholder="Name" className={inp} />
          <datalist id="jsa-crew-names">{names.filter(n => !signed.has(n.toLowerCase())).map(n => <option key={n} value={n} />)}</datalist>
          {/* key: a fresh, empty pad after each person signs */}
          <SignaturePad key={crew.length} title="Signature"
            onSave={async url => {
              if (!name.trim()) return { error: 'Type your name above first.' }
              const r = await add(name, url)
              if (!r.error) setName('')
              return r
            }} />
        </div>
      )}
    </div>
  )
}
