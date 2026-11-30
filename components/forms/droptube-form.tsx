'use client'

import { useActionState, useMemo, useState, useTransition } from 'react'
import { Camera, Check, Trash2 } from 'lucide-react'
import {
  type DroptubeRow, type DroptubeBrand, type DroptubePhoto, type Step, BRANDS, STEPS, CHECKS, PHOTO_SLOTS, OPW_FIELDS, OPW_NOTE, TOOLS, INTRO, IMPORTANT,
  MAX_PER_SLOT, MAX_SHUTOFF_PCT, ullageGallons, opwCalc, opwUsed, droptubeWarnings,
} from '@/lib/droptube'
import { droptubeTank, droptubeLayout } from '@/lib/form-diagram'
import { FormDiagram } from '@/components/forms/diagram'
import { SitePicker } from '@/components/forms/site-picker'
import { DimDot, box, inp, lbl } from '@/components/forms/form-bits'
import type { SiteHit } from '@/lib/site-survey'
import type { SubmitResult } from '@/app/(app)/forms/droptube/actions'

const band = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background'
const stepNo = 'inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold'

function StepText({ step }: { step: Step }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-700">{step.body}</p>
      {step.note && <p className="text-sm text-gray-800 rounded-lg border-l-4 pl-3 py-1.5 bg-amber-50/70" style={{ borderColor: 'var(--gold)' }}><b>Note:</b> {step.note}</p>}
    </div>
  )
}
function StepCard({ step, children }: { step: Step; children?: React.ReactNode }) {
  return (
    <div className="rp-card overflow-hidden">
      <div className={`${band} flex items-center gap-2.5`}><span className={stepNo} style={{ width: '1.5rem', height: '1.5rem', fontSize: '0.75rem', background: 'var(--gold)', color: '#fff' }}>{step.n}</span>Step {step.n}: {step.title}</div>
      <div className="p-4 space-y-4">{children}</div>
    </div>
  )
}

/** The procedure as one form: site and tank, then the five steps with their boxes, then the OPW worksheet and notes. */
export function DroptubeForm({ row, locked, action, search }: {
  row: DroptubeRow; locked: boolean
  action: (prev: SubmitResult | null, fd: FormData) => Promise<SubmitResult>
  search: (q: string) => Promise<SiteHit[]>
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [site, setSite] = useState(row.site_number ?? '')
  const [store, setStore] = useState(row.store_name ?? '')
  const [address, setAddress] = useState(row.site_address ?? '')
  const [filled, setFilled] = useState<{ store: string; address: string } | null>(null)
  const [brand, setBrand] = useState<DroptubeBrand | null>(row.brand)
  const [a, setA] = useState(row.dim_a ?? '')
  const [b, setB] = useState(row.dim_b ?? '')
  const [total, setTotal] = useState(row.total_gallons ?? '')
  // The 93% box follows the total until the tech types their own number in it.
  const [ullage, setUllage] = useState(row.ullage_gallons ?? '')
  const [ownUllage, setOwnUllage] = useState(!!row.ullage_gallons && row.ullage_gallons !== ullageGallons(row.total_gallons))
  const [checks, setChecks] = useState<Record<string, boolean>>(row.checks ?? {})
  const [opw, setOpw] = useState<Record<string, string>>(row.opw ?? {})
  const [active, setActive] = useState<string | null>(null)
  const tank = useMemo(() => droptubeTank(), []), layout = useMemo(() => droptubeLayout(), [])
  const shownUllage = ownUllage ? ullage : ullageGallons(total)
  const calc = opwCalc(opw)
  const warnings = droptubeWarnings({ dim_a: a, dim_b: b, total_gallons: total, ullage_gallons: shownUllage, opw })
  const step = (n: number) => STEPS.find(s => s.n === n)!
  const focus = (letter: string) => ({ onFocus: () => setActive(letter), onBlur: () => setActive(null) })

  const fill = (h: SiteHit, force: boolean) => {
    const s = h.site_name ?? '', ad = h.address ?? ''
    if (force || !store.trim() || store === filled?.store) setStore(s)
    if (force || !address.trim() || address === filled?.address) setAddress(ad)
    setFilled({ store: s, address: ad })
  }

  return (
    <form action={formAction} className="space-y-4">
      {brand && <input type="hidden" name="brand" value={brand} />}

      <div className="rp-card p-4 space-y-2 bg-amber-50/60">
        <p className="text-sm font-semibold text-gray-900">Important: {IMPORTANT}</p>
        <p className="text-sm text-gray-700">{INTRO}</p>
        <p className="text-sm text-gray-700"><b>Tools needed:</b> {TOOLS.join(', ')}.</p>
      </div>

      <div className="rp-card overflow-hidden">
        <div className={band}>Site and tank</div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Store number</label>
            <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => { setSite(h.site_number); fill(h, true) }} onExact={h => fill(h, false)} search={search} disabled={locked} placeholder="34006, SU-13400" className={inp} />
          </div>
          <div><label className={lbl}>Store name</label><input name="store_name" value={store} onChange={e => setStore(e.target.value)} disabled={locked} placeholder="7-Eleven" className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Store address</label><input name="site_address" value={address} onChange={e => setAddress(e.target.value)} disabled={locked} className={inp} /></div>
          <div><label className={lbl}>Tank / product</label><input name="tank_label" defaultValue={row.tank_label ?? ''} disabled={locked} placeholder="Tank 1 RUL, PUL, DSL" className={inp} /></div>
          <div>
            <span className={lbl}>Droptube brand</span>
            <div className="flex gap-2" role="group" aria-label="Droptube brand">
              {BRANDS.map(t => (
                <button key={t.value} type="button" disabled={locked} aria-pressed={brand === t.value} onClick={() => setBrand(brand === t.value ? null : t.value)}
                  className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${brand === t.value ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-gray-300 text-gray-600 hover:bg-gray-50'} disabled:cursor-default`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div><label className={lbl}>Model (optional)</label><input name="model" defaultValue={row.model ?? ''} disabled={locked} placeholder="71SO, Defender Series" className={inp} /></div>
          <div><label className={lbl}>Date</label><input name="install_date" type="date" defaultValue={row.install_date} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Installed by</label><input name="installed_by" defaultValue={row.installed_by ?? ''} disabled={locked} className={inp} /></div>
        </div>
      </div>

      <StepCard step={step(1)}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <StepText step={step(1)} />
          <FormDiagram diagram={tank} active={active} className="w-full h-auto max-w-[18rem] mx-auto" />
        </div>
        <div className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${active === 'A' ? 'bg-amber-50' : 'bg-gray-50'}`}>
          <DimDot letter="A" on={active === 'A'} />
          <label htmlFor="dim_a" className="flex-1 text-sm font-medium text-gray-800">Total measurement: bottom of tank to sealing surface (inches)</label>
          <input id="dim_a" name="dim_a" value={a} onChange={e => setA(e.target.value)} disabled={locked} inputMode="decimal" autoComplete="off" {...focus('A')} className={`${box} w-28 shrink-0 text-right font-semibold`} />
        </div>
      </StepCard>

      <StepCard step={step(2)}>
        <StepText step={step(2)} />
        <div className="rounded-lg bg-gray-50 divide-y divide-gray-200">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <label htmlFor="total_gallons" className="flex-1 text-sm font-medium text-gray-800">Total gallons of tank (TG)</label>
            <input id="total_gallons" name="total_gallons" value={total} onChange={e => setTotal(e.target.value)} disabled={locked} inputMode="decimal" autoComplete="off" placeholder="12,044" className={`${box} w-32 shrink-0 text-right font-semibold`} />
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <label htmlFor="ullage_gallons" className="flex-1 text-sm font-medium text-gray-800">TG x .93 = 93% ullage, gallons{!ownUllage && shownUllage ? <span className="block text-xs font-normal text-gray-500">Worked out for you. Type over it if your chart says different.</span> : null}</label>
            <input id="ullage_gallons" name="ullage_gallons" value={shownUllage} disabled={locked} inputMode="decimal" autoComplete="off"
              onChange={e => { setOwnUllage(e.target.value.trim() !== ''); setUllage(e.target.value) }} className={`${box} w-32 shrink-0 text-right font-semibold`} />
          </div>
          <div className={`flex items-center gap-3 px-3 py-2.5 ${active === 'B' ? 'bg-amber-50' : ''}`}>
            <DimDot letter="B" on={active === 'B'} />
            <label htmlFor="dim_b" className="flex-1 text-sm font-medium text-gray-800">93% measurement: inches on the tank chart closest to those gallons</label>
            <input id="dim_b" name="dim_b" value={b} onChange={e => setB(e.target.value)} disabled={locked} inputMode="decimal" autoComplete="off" placeholder="105" {...focus('B')} className={`${box} w-28 shrink-0 text-right font-semibold`} />
          </div>
        </div>
        <p className="text-xs text-gray-500">Example from the procedure: a 12,044 gallon tank x .93 = 11,200 gallons, which the chart shows at 105 inches.</p>
      </StepCard>

      <StepCard step={step(3)}>
        <StepText step={step(3)} />
        <FormDiagram diagram={layout} active={active} className="w-full h-auto" />
      </StepCard>

      <StepCard step={step(4)}><StepText step={step(4)} /></StepCard>

      <StepCard step={step(5)}>
        <StepText step={step(5)} />
        <ul className="space-y-2">
          {CHECKS.map(c => (
            <li key={c.key}>
              <label className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm cursor-pointer ${checks[c.key] ? 'border-emerald-300 bg-emerald-50 text-gray-900' : 'border-gray-300 bg-card text-gray-700'}`}>
                <input type="checkbox" name={`check_${c.key}`} checked={!!checks[c.key]} disabled={locked} onChange={e => setChecks(prev => ({ ...prev, [c.key]: e.target.checked }))} className="h-5 w-5 shrink-0 accent-emerald-600" />
                {c.label}
              </label>
            </li>
          ))}
        </ul>
      </StepCard>

      {warnings.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <ul className="list-disc ml-5 space-y-0.5">{warnings.map(w => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      <details className="rp-card overflow-hidden" open={opwUsed(row.opw)}>
        <summary className="px-4 py-3 text-sm font-semibold text-gray-800 cursor-pointer">OPW 71SO complete shut-off level worksheet <span className="font-normal text-gray-500">(only for an OPW 71SO set up for complete shut-off)</span></summary>
        <div className="px-4 pb-4 space-y-3">
          <p className="text-xs text-gray-500">{OPW_NOTE} Take these measurements with the valve installed in the tank.</p>
          <div className="rounded-lg bg-gray-50 divide-y divide-gray-200">
            {OPW_FIELDS.filter(f => f.unit === 'in').map(f => (
              <div key={f.key} className="flex items-center gap-3 px-3 py-2.5">
                <DimDot letter={f.letter} />
                <label htmlFor={`opw_${f.key}`} className="flex-1 text-sm text-gray-800">{f.label}</label>
                <input id={`opw_${f.key}`} name={`opw_${f.key}`} value={opw[f.key] ?? ''} onChange={e => setOpw(prev => ({ ...prev, [f.key]: e.target.value }))} disabled={locked} inputMode="decimal" autoComplete="off" className={`${box} w-28 shrink-0 text-right font-semibold`} />
              </div>
            ))}
            <div className="flex items-center gap-3 px-3 py-2.5">
              <DimDot letter="X" />
              <span className="flex-1 text-sm text-gray-800">X = B − D + 1.5&quot; <span className="text-gray-500">(worked out)</span></span>
              <span className="w-28 text-right text-sm font-semibold text-gray-900">{calc.x === null ? '' : `${calc.x}"`}</span>
            </div>
            {OPW_FIELDS.filter(f => f.unit === 'gal').map(f => (
              <div key={f.key} className="flex items-center gap-3 px-3 py-2.5">
                <label htmlFor={`opw_${f.key}`} className="flex-1 text-sm text-gray-800">({f.letter}) {f.label}, gallons</label>
                <input id={`opw_${f.key}`} name={`opw_${f.key}`} value={opw[f.key] ?? ''} onChange={e => setOpw(prev => ({ ...prev, [f.key]: e.target.value }))} disabled={locked} inputMode="decimal" autoComplete="off" className={`${box} w-32 shrink-0 text-right font-semibold`} />
              </div>
            ))}
            <div className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex-1 text-sm text-gray-800">Complete shut-off % = X capacity ÷ Y capacity × 100 <span className="text-gray-500">(must be {MAX_SHUTOFF_PCT}% or lower)</span></span>
              <span className={`w-28 text-right text-sm font-bold ${calc.pct === null ? '' : calc.pct > MAX_SHUTOFF_PCT ? 'text-red-600' : 'text-emerald-700'}`}>{calc.pct === null ? '' : `${calc.pct}%`}</span>
            </div>
          </div>
        </div>
      </details>

      <div className="rp-card p-4">
        <label className={lbl}>Notes (optional)</label>
        <textarea name="notes" rows={3} defaultValue={row.notes ?? ''} disabled={locked} className={inp} />
      </div>

      {!locked && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" disabled={pending} className="px-5 py-3 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Save</button>
            <button name="intent" value="finish" disabled={pending} className="px-5 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">{pending ? 'Saving…' : 'Finish installation'}</button>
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

/** Shrinks a phone photo in the browser (long side 1600 px, JPEG) so it uploads quickly on a weak signal. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.8))
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}

/** The required photos, one card each, in the procedure's order. A card turns green once it has a photo. */
export function DroptubePhotos({ installId, photos, locked, add, remove }: {
  installId: string; photos: DroptubePhoto[]; locked: boolean
  add: (fd: FormData) => Promise<{ error?: string }>
  remove: (path: string) => Promise<void>
}) {
  const [busy, start] = useTransition()
  const [busySlot, setBusySlot] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const upload = (slot: string, list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    setError(null); setBusySlot(slot)
    start(async () => {
      for (const f of files) {
        const fd = new FormData()
        fd.append('slot', slot); fd.append('photo', await shrink(f))
        const res = await add(fd)
        if (res.error) { setError(res.error); break }
      }
      setBusySlot(null)
    })
  }
  const done = PHOTO_SLOTS.filter(s => photos.some(p => p.slot === s.key)).length
  return (
    <div className="rp-card overflow-hidden">
      <div className={`${band} flex justify-between gap-3`}><span>Photos for management</span><span className="font-normal normal-case tracking-normal opacity-80">{done} of {PHOTO_SLOTS.length}</span></div>
      <ul className="divide-y divide-gray-100">
        {PHOTO_SLOTS.map((slot, i) => {
          const mine = photos.map((p, idx) => ({ ...p, idx })).filter(p => p.slot === slot.key)
          return (
            <li key={slot.key} className="p-4 space-y-3">
              <div className="flex items-start gap-3">
                <span className={`${stepNo} ${mine.length ? '!bg-emerald-600' : ''}`} style={{ width: '1.6rem', height: '1.6rem', fontSize: '0.8rem' }}>{mine.length ? <Check className="w-4 h-4" /> : i + 1}</span>
                <p className="flex-1 text-sm text-gray-800">{slot.label}</p>
              </div>
              {mine.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:pl-10">
                  {mine.map(ph => (
                    <div key={ph.path} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element -- private photo behind a signed redirect */}
                      <a href={`/forms/droptube/${installId}/photo/${ph.idx}`} target="_blank" rel="noopener"><img src={`/forms/droptube/${installId}/photo/${ph.idx}`} alt={slot.short} className="w-full aspect-square object-cover rounded-lg border border-gray-200" loading="lazy" /></a>
                      {!locked && <button type="button" disabled={busy} onClick={() => { if (confirm('Delete this photo?')) start(() => remove(ph.path)) }} className="absolute top-1 right-1 bg-card/90 rounded-full p-1.5 text-gray-600 hover:text-red-600" title="Delete photo"><Trash2 className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                </div>
              )}
              {!locked && mine.length < MAX_PER_SLOT && (
                <div className="flex gap-2 sm:pl-10">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground py-2.5 text-sm font-semibold cursor-pointer hover:bg-primary/90"><Camera className="w-4 h-4" /> {busySlot === slot.key ? 'Uploading…' : mine.length ? 'Add another' : 'Take photo'}<input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy} onChange={ev => { upload(slot.key, ev.currentTarget.files); ev.currentTarget.value = '' }} /></label>
                  <label className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-card px-4 py-2.5 text-sm cursor-pointer hover:bg-gray-50">From roll<input type="file" accept="image/*" multiple className="hidden" disabled={busy} onChange={ev => { upload(slot.key, ev.currentTarget.files); ev.currentTarget.value = '' }} /></label>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="px-4 pb-3 text-xs text-gray-500">The paper also asks for a picture of the completed results sheet. This form is that sheet, so there is no sixth photo.</p>
      {error && <p className="px-4 pb-3 text-sm text-red-600">{error}</p>}
    </div>
  )
}
