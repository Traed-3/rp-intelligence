'use client'

import { useActionState, useState } from 'react'
import { type OpwWarrantyRow, type YesNo, type Question, type CheckList, CHECK_LISTS, TFA_QUESTION, TFA_COUNTS, sectionOf } from '@/lib/opw-warranty'
import { SitePicker } from '@/components/forms/site-picker'
import { inp, lbl } from '@/components/forms/form-bits'
import type { SiteHit } from '@/lib/site-survey'
import type { SubmitResult } from '@/app/(app)/forms/opw-warranty/actions'

const band = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background'
const on = 'bg-primary border-primary text-primary-foreground'
const off = 'bg-card border-gray-300 text-gray-600 hover:bg-gray-50'
const pick = 'rounded-lg border text-sm font-semibold transition-colors disabled:cursor-default'

/** One question with its Yes and No boxes. Tapping the marked one again clears it, as leaving the paper box empty would. */
function YesNoRow({ q, value, locked, set }: { q: Question; value: YesNo | undefined; locked: boolean; set: (v: YesNo | undefined) => void }) {
  return (
    <li className="px-4 py-2.5 flex items-center gap-3">
      <span className="flex-1 text-sm text-gray-800"><span className="text-gray-400 tabular-nums mr-1.5">{q.n}.</span>{q.text}</span>
      <span className="flex gap-1.5 shrink-0" role="group" aria-label={q.text}>
        {(['yes', 'no'] as const).map(v => (
          <button key={v} type="button" disabled={locked} aria-pressed={value === v} onClick={() => set(value === v ? undefined : v)}
            className={`${pick} w-14 py-2 ${value === v ? on : off}`}>{v === 'yes' ? 'Yes' : 'No'}</button>
        ))}
      </span>
    </li>
  )
}

/** The whole sheet in one form, in the paper's order: Contractor, Installation Site, then the four sections of questions. */
export function OpwWarrantyForm({ row, locked, action, search }: {
  row: OpwWarrantyRow; locked: boolean
  action: (prev: SubmitResult | null, fd: FormData) => Promise<SubmitResult>
  search: (q: string) => Promise<SiteHit[]>
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [answers, setAnswers] = useState<Record<string, YesNo>>(row.answers ?? {})
  const [checks, setChecks] = useState<Record<CheckList['key'], string[]>>({ pipe_sizes: row.pipe_sizes, pipe_types: row.pipe_types, fittings: row.fittings, fuels: row.fuels })
  const [tfa, setTfa] = useState<string | null>(row.tfa_count)
  const [site, setSite] = useState(row.site_number ?? '')
  const [store, setStore] = useState(row.store_name ?? '')
  const [address, setAddress] = useState(row.site_address ?? '')
  const [filled, setFilled] = useState<{ store: string; address: string } | null>(null)   // what the lookup last put in

  // A site picked from the list always fills; an exact number typed only fills boxes that are empty or still hold the last lookup.
  const fill = (h: SiteHit, force: boolean) => {
    const s = h.site_name ?? '', a = h.address ?? ''
    if (force || !store.trim() || store === filled?.store) setStore(s)
    if (force || !address.trim() || address === filled?.address) setAddress(a)
    setFilled({ store: s, address: a })
  }
  const answer = (id: string, v: YesNo | undefined) => setAnswers(prev => { const next = { ...prev }; if (v) next[id] = v; else delete next[id]; return next })
  const toggle = (key: CheckList['key'], v: string) => setChecks(prev => ({ ...prev, [key]: prev[key].includes(v) ? prev[key].filter(x => x !== v) : [...prev[key], v] }))
  const count = (key: string) => sectionOf(key).questions.filter(q => answers[q.id]).length
  const head = (key: string) => { const s = sectionOf(key); return <div className={`${band} flex justify-between gap-3`}><span>{s.title}</span><span className="font-normal normal-case tracking-normal opacity-80">{count(key)} of {s.questions.length} answered</span></div> }
  const rows = (key: string, ids?: string[]) => sectionOf(key).questions.filter(q => !ids || ids.includes(q.id)).map(q => <YesNoRow key={q.id} q={q} value={answers[q.id]} locked={locked} set={v => answer(q.id, v)} />)

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="answers" value={JSON.stringify(answers)} />
      {tfa && <input type="hidden" name="tfa_count" value={tfa} />}
      {CHECK_LISTS.flatMap(c => checks[c.key].map(v => <input key={`${c.key}:${v}`} type="hidden" name={c.key} value={v} />))}

      <div className="rp-card overflow-hidden">
        <div className={band}>Installation site</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Site number</label>
            <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => { setSite(h.site_number); fill(h, true) }} onExact={h => fill(h, false)} search={search} disabled={locked} placeholder="11012, 34006, SU-13400" className={inp} />
          </div>
          <div><label className={lbl}>Site name</label><input name="store_name" value={store} onChange={e => setStore(e.target.value)} disabled={locked} placeholder="Global, 7-Eleven" className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Address (street, city, state, zip)</label><input name="site_address" value={address} onChange={e => setAddress(e.target.value)} disabled={locked} placeholder="1401 Dorsey Rd, Hanover, MD 21076" className={inp} /></div>
          <div><label className={lbl}>Installation date</label><input name="install_date" type="date" defaultValue={row.install_date} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Distributor</label><input name="distributor" defaultValue={row.distributor ?? ''} disabled={locked} className={inp} /></div>
        </div>
      </div>

      <div className="rp-card overflow-hidden">
        <div className={band}>Contractor</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2"><label className={lbl}>Name</label><input name="contractor_name" defaultValue={row.contractor_name ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Address</label><input name="contractor_address" defaultValue={row.contractor_address ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>City, state, zip</label><input name="contractor_city" defaultValue={row.contractor_city ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Email</label><input name="contractor_email" type="email" defaultValue={row.contractor_email ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Phone</label><input name="contractor_phone" type="tel" defaultValue={row.contractor_phone ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Fax</label><input name="contractor_fax" type="tel" defaultValue={row.contractor_fax ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Training certification expiration date</label><input name="cert_expiration" defaultValue={row.cert_expiration ?? ''} disabled={locked} placeholder="12/31/2027" className={inp} /></div>
        </div>
        <p className="px-4 pb-3 text-xs text-gray-500">This block carries over from your last registration, so it is usually already right.</p>
      </div>

      <p className="text-sm text-gray-600 px-1">Answer the sections that were part of this job. A section that was not part of it stays blank, the same as on the paper form. Tap an answer again to clear it.</p>

      <div className="rp-card overflow-hidden">
        {head('ts')}
        <ul className="divide-y divide-gray-100">
          {rows('ts', ['ts1', 'ts2'])}
          <li className="px-4 py-2.5 flex items-center gap-3">
            <span className="flex-1 text-sm text-gray-800"><span className="text-gray-400 tabular-nums mr-1.5">3.</span>{TFA_QUESTION}</span>
            <span className="flex gap-1.5 shrink-0" role="group" aria-label={TFA_QUESTION}>
              {TFA_COUNTS.map(n => (
                <button key={n} type="button" disabled={locked} aria-pressed={tfa === n} onClick={() => setTfa(tfa === n ? null : n)} className={`${pick} w-14 py-2 ${tfa === n ? on : off}`}>{n}</button>
              ))}
            </span>
          </li>
          {rows('ts', ['ts4', 'ts5', 'ts6', 'ts7', 'ts8', 'ts9'])}
        </ul>
      </div>

      <div className="rp-card overflow-hidden">{head('ds')}<ul className="divide-y divide-gray-100">{rows('ds')}</ul></div>
      <div className="rp-card overflow-hidden">{head('es')}<ul className="divide-y divide-gray-100">{rows('es')}</ul></div>

      <div className="rp-card overflow-hidden">
        {head('fp')}
        <div className="divide-y divide-gray-100">
          {CHECK_LISTS.map(c => (
            <div key={c.key} className="px-4 py-3">
              <p className="text-sm text-gray-800 mb-2"><span className="text-gray-400 tabular-nums mr-1.5">{c.n}.</span>{c.text} <span className="text-xs text-gray-400">Tap all that apply.</span></p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={c.text}>
                {c.options.map(o => (
                  <button key={o.value} type="button" disabled={locked} aria-pressed={checks[c.key].includes(o.value)} onClick={() => toggle(c.key, o.value)}
                    className={`${pick} px-3 py-2 ${checks[c.key].includes(o.value) ? on : off}`}>{o.label}</button>
                ))}
              </div>
              {c.key === 'pipe_sizes' && (
                <div className="mt-3 max-w-xs"><label className={lbl}>Pipe date code (printed on the pipe)</label><input name="pipe_date_code" defaultValue={row.pipe_date_code ?? ''} disabled={locked} autoComplete="off" placeholder="25051310" className={inp} /></div>
              )}
              {c.key === 'fuels' && checks.fuels.includes('other') && (
                <div className="mt-3 max-w-xs"><label className={lbl}>Other fuel</label><input name="fuel_other" defaultValue={row.fuel_other ?? ''} disabled={locked} maxLength={40} className={inp} /></div>
              )}
            </div>
          ))}
        </div>
        <ul className="divide-y divide-gray-100 border-t border-gray-100">{rows('fp')}</ul>
      </div>

      <div className="rp-card p-4 max-w-xs">
        <label className={lbl}>Date beside the signature</label>
        <input name="sign_date" type="date" defaultValue={row.sign_date ?? ''} disabled={locked} className={inp} />
      </div>

      {!locked && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" disabled={pending} className="px-5 py-3 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Save</button>
            <button name="intent" value="finish" disabled={pending} className="px-5 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">{pending ? 'Saving…' : 'Finish registration'}</button>
          </div>
          {state?.missing?.length ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="font-semibold mb-1">Saved. Fill these in to finish:</div>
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
