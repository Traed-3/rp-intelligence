'use client'

import { useActionState, useMemo, useState } from 'react'
import { type TwistlokRow, type DimKey, type SumpType, DIMS, SUMP_TYPES, dimWarnings } from '@/lib/twistlok'
import { twistlokSection, twistlokPlan } from '@/lib/form-diagram'
import { FormDiagram } from '@/components/forms/diagram'
import { SitePicker } from '@/components/forms/site-picker'
import { DimDot, box, inp, lbl } from '@/components/forms/form-bits'
import type { SiteHit } from '@/lib/site-survey'
import type { SubmitResult } from '@/app/(app)/forms/twist-lok/actions'

const band = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background'

/** The whole sheet in one form: the two drawings, measurements A to E, sump information, contact information. */
export function TwistlokForm({ row, locked, action, search }: {
  row: TwistlokRow; locked: boolean
  action: (prev: SubmitResult | null, fd: FormData) => Promise<SubmitResult>
  search: (q: string) => Promise<SiteHit[]>
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [dims, setDims] = useState<Record<DimKey, string>>(() => Object.fromEntries(DIMS.map(d => [d.key, row[d.key] ?? ''])) as Record<DimKey, string>)
  const [active, setActive] = useState<string | null>(null)
  const [site, setSite] = useState(row.site_number ?? '')
  const [store, setStore] = useState(row.store_name ?? '')
  const [address, setAddress] = useState(row.site_address ?? '')
  const [filled, setFilled] = useState<{ store: string; address: string } | null>(null)   // what the lookup last put in
  const [sump, setSump] = useState<SumpType | null>(row.sump_type)
  const section = useMemo(() => twistlokSection(), []), plan = useMemo(() => twistlokPlan(), [])
  const warnings = dimWarnings(dims as Pick<TwistlokRow, DimKey>)

  // A site picked from the list always fills; an exact number typed only fills boxes that are empty or still hold the last lookup.
  const fill = (h: SiteHit, force: boolean) => {
    const s = h.site_name ?? '', a = h.address ?? ''
    if (force || !store.trim() || store === filled?.store) setStore(s)
    if (force || !address.trim() || address === filled?.address) setAddress(a)
    setFilled({ store: s, address: a })
  }

  return (
    <form action={formAction} className="space-y-4">
      {sump && <input type="hidden" name="sump_type" value={sump} />}

      <div className="rp-card overflow-hidden">
        <div className={band}>Where to measure</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <FormDiagram diagram={section} active={active} className="w-full h-auto" />
          <FormDiagram diagram={plan} active={active} className="w-full h-auto max-w-[19rem] mx-auto" />
        </div>
        <p className="px-4 pb-3 text-xs text-gray-500">Take the lid off the sump first. B and C are measured down from the bottom of the manhole cover. D and E are the same opening measured twice, a quarter turn apart.</p>
      </div>

      <div className="rp-card overflow-hidden">
        <div className={`${band} flex justify-between gap-3`}><span>Measurements</span><span className="font-normal normal-case tracking-normal opacity-80">inches</span></div>
        <ul className="divide-y divide-gray-100">
          {DIMS.map(d => (
            <li key={d.key} className={`px-4 py-2.5 flex items-center gap-3 ${active === d.letter ? 'bg-amber-50/70' : ''}`}>
              <DimDot letter={d.letter} on={active === d.letter} />
              <label htmlFor={d.key} className="flex-1 text-sm text-gray-800">{d.label}</label>
              <input id={d.key} name={d.key} value={dims[d.key]} disabled={locked} inputMode="decimal" autoComplete="off" placeholder={d.letter === 'A' ? '36 1/2' : ''}
                onChange={e => setDims(prev => ({ ...prev, [d.key]: e.target.value }))} onFocus={() => setActive(d.letter)} onBlur={() => setActive(null)}
                className={`${box} w-28 shrink-0 text-right font-semibold`} />
            </li>
          ))}
        </ul>
        {warnings.length > 0 && (
          <div className="m-4 mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <ul className="list-disc ml-5 space-y-0.5">{warnings.map(w => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
      </div>

      <div className="rp-card overflow-hidden">
        <div className={band}>Sump information</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={lbl}>Survey by (print name)</label><input name="survey_by" defaultValue={row.survey_by ?? ''} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Date</label><input name="survey_date" type="date" defaultValue={row.survey_date} disabled={locked} className={inp} /></div>
          <div>
            <label className={lbl}>Store number</label>
            <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => { setSite(h.site_number); fill(h, true) }} onExact={h => fill(h, false)} search={search} disabled={locked} placeholder="34006, SU-13400" className={inp} />
          </div>
          <div><label className={lbl}>Store name</label><input name="store_name" value={store} onChange={e => setStore(e.target.value)} disabled={locked} placeholder="7-Eleven" className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Store address</label><input name="site_address" value={address} onChange={e => setAddress(e.target.value)} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Sump identification</label><input name="sump_id" defaultValue={row.sump_id ?? ''} disabled={locked} placeholder="RUL STP, Tank 2 fill, DSL" className={inp} /></div>
          <div>
            <span className={lbl}>Sump type (check one)</span>
            <div className="flex gap-2" role="group" aria-label="Sump type">
              {SUMP_TYPES.map(t => (
                <button key={t.value} type="button" disabled={locked} aria-pressed={sump === t.value} onClick={() => setSump(sump === t.value ? null : t.value)}
                  className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${sump === t.value ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-gray-300 text-gray-600 hover:bg-gray-50'} disabled:cursor-default`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rp-card overflow-hidden">
        <div className={band}>Contact information</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
          <div className="sm:col-span-3"><label className={lbl}>Name</label><input name="contact_name" defaultValue={row.contact_name ?? ''} disabled={locked} autoComplete="name" className={inp} /></div>
          <div className="sm:col-span-3"><label className={lbl}>Phone</label><input name="contact_phone" type="tel" defaultValue={row.contact_phone ?? ''} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-6"><label className={lbl}>Address</label><input name="contact_address" defaultValue={row.contact_address ?? ''} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-3"><label className={lbl}>City</label><input name="contact_city" defaultValue={row.contact_city ?? ''} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-1"><label className={lbl}>State</label><input name="contact_state" defaultValue={row.contact_state ?? ''} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Zip code</label><input name="contact_zip" defaultValue={row.contact_zip ?? ''} disabled={locked} inputMode="numeric" className={inp} /></div>
          <div className="sm:col-span-6"><label className={lbl}>Email</label><input name="contact_email" type="email" defaultValue={row.contact_email ?? ''} disabled={locked} className={inp} /></div>
        </div>
      </div>

      <div className="rp-card p-4">
        <label className={lbl}>Notes (optional: anything PCI should know about this sump)</label>
        <textarea name="notes" rows={3} defaultValue={row.notes ?? ''} disabled={locked} className={inp} />
      </div>

      {!locked && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" disabled={pending} className="px-5 py-3 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Save</button>
            <button name="intent" value="finish" disabled={pending} className="px-5 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">{pending ? 'Saving…' : 'Finish survey'}</button>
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
