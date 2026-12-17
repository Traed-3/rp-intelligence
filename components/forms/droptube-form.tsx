'use client'

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react'
import { Camera, Check, Trash2 } from 'lucide-react'
import {
  type DroptubeRow, type DroptubeBrand, type DroptubePhoto, type Step, BRANDS, MODELS, MODEL_OTHER, TANKS, GRADES, splitTankLabel, STEPS, CHECKS, PHOTO_SLOTS, OPW_FIELDS, OPW_NOTE, TOOLS, INTRO, IMPORTANT,
  MAX_PER_SLOT, MAX_SHUTOFF_PCT, BOTTOM_GAP, num, ullageGallons, maxShutoffGallons, cutMarks, showGal, opwCalc, opwUsed, droptubeWarnings,
} from '@/lib/droptube'
import { droptubeTank, droptubeLayout } from '@/lib/form-diagram'
import { FormDiagram } from '@/components/forms/diagram'
import { SitePicker } from '@/components/forms/site-picker'
import { DimDot, box, inp, lbl } from '@/components/forms/form-bits'
import type { SiteHit } from '@/lib/site-survey'
import { type ChartHit, pickChart } from '@/lib/tank-charts'
import { ChartUploadForTank } from '@/components/forms/tank-charts'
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
export function DroptubeForm({ row, locked, action, search, charts, siteCharts, upload }: {
  row: DroptubeRow; locked: boolean
  action: (prev: SubmitResult | null, fd: FormData) => Promise<SubmitResult>
  search: (q: string) => Promise<SiteHit[]>
  /** Tank charts on file for a tank of exactly these gallons, with the inches each shows for the 93% gallons. */
  charts?: (totalGallons: string, ullageGallons: string) => Promise<ChartHit[]>
  /** Tank charts linked to this site (offered ahead of the gallons matches). */
  siteCharts?: (site: string, ullageGallons: string, totalGallons: string) => Promise<ChartHit[]>
  /** Upload a chart from the form: it goes into the library tied to this site and tank. */
  upload?: {
    prepare: (filename: string) => Promise<{ path?: string; token?: string; error?: string }>
    add: (path: string, filename: string, link?: { site?: string | null; tankLabel?: string | null }) => Promise<{ id?: string; error?: string }>
  }
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [site, setSite] = useState(row.site_number ?? '')
  const [store, setStore] = useState(row.store_name ?? '')
  const [address, setAddress] = useState(row.site_address ?? '')
  const [filled, setFilled] = useState<{ store: string; address: string } | null>(null)
  const [brand, setBrand] = useState<DroptubeBrand | null>(row.brand)
  const [tl] = useState(() => splitTankLabel(row.tank_label))
  const [tank, setTank] = useState(tl.tank)
  const [grade, setGrade] = useState(tl.grade)
  const [otherTank, setOtherTank] = useState(tl.other)
  const [tankText, setTankText] = useState(tl.other ? row.tank_label ?? '' : '')
  const tankLabel = otherTank ? tankText : [tank, grade].filter(Boolean).join(' ')
  const pickTank = (which: 'tank' | 'grade', v: string) => {
    if (v === MODEL_OTHER) { setTankText(tankLabel); setOtherTank(true); return }
    if (otherTank) { setOtherTank(false); setTank(''); setGrade('') }
    if (which === 'tank') setTank(v); else setGrade(v)
  }
  const [model, setModel] = useState(row.model ?? '')
  const [otherModel, setOtherModel] = useState(!!row.model?.trim() && !MODELS.some(m => m.value === row.model))
  const pickBrand = (v: DroptubeBrand | null) => {
    setBrand(v)
    // A listed model belongs to one brand: changing the brand clears a model from another.
    if (!otherModel && MODELS.some(m => m.value === model && m.brand !== v)) setModel('')
  }
  const pickModel = (v: string) => {
    if (v === MODEL_OTHER) { setOtherModel(true); setModel(''); return }
    setOtherModel(false); setModel(v)
    const hit = MODELS.find(m => m.value === v)
    if (hit) setBrand(hit.brand)
  }
  const [a, setA] = useState(row.dim_a ?? '')
  const [b, setB] = useState(row.dim_b ?? '')
  const [total, setTotal] = useState(row.total_gallons ?? '')
  // The 93% box follows the total until the tech types their own number in it.
  const [ullage, setUllage] = useState(row.ullage_gallons ?? '')
  const [ownUllage, setOwnUllage] = useState(!!row.ullage_gallons && row.ullage_gallons !== ullageGallons(row.total_gallons))
  const [checks, setChecks] = useState<Record<string, boolean>>(row.checks ?? {})
  const [opw, setOpw] = useState<Record<string, string>>(row.opw ?? {})
  const [active, setActive] = useState<string | null>(null)
  const tankDrawing = useMemo(() => droptubeTank(), []), layout = useMemo(() => droptubeLayout(), [])
  const shownUllage = ownUllage ? ullage : ullageGallons(total)
  // Tank charts for this tank, looked up a moment after the gallons stop changing.
  const [found, setFound] = useState<{ key: string; hits: ChartHit[] } | null>(null)
  const [pickedId, setPickedId] = useState<string | null>(row.tank_chart_id ?? null)
  const [again, setAgain] = useState(0)   // bumped after an upload so both look-ups run again
  const chartKey = `${total.trim()}|${shownUllage.trim()}|${again}`
  useEffect(() => {
    if (!charts || locked || !total.trim()) return
    let live = true
    const t = setTimeout(() => { charts(total, shownUllage).then(hits => { if (live) setFound({ key: chartKey, hits }) }).catch(() => { if (live) setFound({ key: chartKey, hits: [] }) }) }, 500)
    return () => { live = false; clearTimeout(t) }
  }, [charts, locked, total, shownUllage, chartKey])
  const hits = found && found.key === chartKey ? found.hits : null
  // The charts tied to this site, looked up a moment after the store number stops changing.
  const [siteFound, setSiteFound] = useState<{ key: string; hits: ChartHit[] } | null>(null)
  const siteQ = site.trim()
  const siteChartKey = `${siteQ.toLowerCase()}|${total.trim()}|${shownUllage.trim()}|${again}`
  useEffect(() => {
    if (!siteCharts || locked || siteQ.length < 2) return
    let live = true
    const t = setTimeout(() => { siteCharts(siteQ, shownUllage, total).then(h => { if (live) setSiteFound({ key: siteChartKey, hits: h }) }).catch(() => { if (live) setSiteFound({ key: siteChartKey, hits: [] }) }) }, 500)
    return () => { live = false; clearTimeout(t) }
  }, [siteCharts, locked, siteQ, total, shownUllage, siteChartKey])
  const siteHits = siteFound && siteFound.key === siteChartKey && siteQ.length >= 2 ? siteFound.hits : []
  // The site's chart for this tank is the chart; failing that, the one chart for these gallons. Several: the tech picks.
  const { all: allCharts, picked } = pickChart(siteHits, hits ?? [], { pickedId, tankLabel, totalGallons: num(total) })
  const chooseChart = (h: ChartHit) => {
    setPickedId(h.id)
    // A site chart for a tank of other gallons than typed (or none typed yet): the chart's own gallons go in Step 2.
    if (h.capacity && h.capacity_gallons !== num(total) && h.nominal_gallons !== num(total)) { setTotal(h.capacity); setOwnUllage(false); setUllage('') }
  }
  // B follows the picked chart until the tech types their own.
  const bFromChart = !b.trim() && !!picked?.b
  const shownB = b.trim() ? b : picked?.b ?? ''
  const marks = cutMarks(a, shownB), maxGal = maxShutoffGallons(total)
  // The worksheet's 100% capacity is the tank's total gallons; it follows Step 2 once the worksheet is in use, until typed over.
  const opwStarted = OPW_FIELDS.some(f => f.key !== 'y_gal' && (opw[f.key] ?? '').trim())
  const [ownYGal, setOwnYGal] = useState(!!row.opw?.y_gal?.trim() && row.opw.y_gal !== showGal(row.total_gallons))
  const yGalFollows = !ownYGal && opwStarted && !!showGal(total)
  const opwNow = ownYGal ? opw : { ...opw, y_gal: opwStarted ? showGal(total) : '' }
  const calc = opwCalc(opwNow)
  const warnings = droptubeWarnings({ dim_a: a, dim_b: shownB, total_gallons: total, ullage_gallons: shownUllage, opw: opwNow })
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
          <div>
            <span className={lbl}>Tank / grade</span>
            <input type="hidden" name="tank_label" value={tankLabel} />
            <div className="flex gap-2">
              <select aria-label="Tank" value={otherTank ? MODEL_OTHER : tank} onChange={e => pickTank('tank', e.target.value)} disabled={locked} className={inp}>
                <option value="">Tank</option>
                {TANKS.map(t => <option key={t} value={t}>{t}</option>)}
                <option value={MODEL_OTHER}>Other (type it in)</option>
              </select>
              <select aria-label="Grade" value={otherTank ? MODEL_OTHER : grade} onChange={e => pickTank('grade', e.target.value)} disabled={locked} className={inp}>
                <option value="">Grade</option>
                {GRADES.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
                <option value={MODEL_OTHER}>Other (type it in)</option>
              </select>
            </div>
            {otherTank && <input value={tankText} onChange={e => setTankText(e.target.value)} disabled={locked} placeholder="Type the tank and grade" aria-label="Tank and grade" autoComplete="off" className={`${inp} mt-2`} />}
          </div>
          <div>
            <span className={lbl}>Droptube brand</span>
            <div className="flex gap-2" role="group" aria-label="Droptube brand">
              {BRANDS.map(t => (
                <button key={t.value} type="button" disabled={locked} aria-pressed={brand === t.value} onClick={() => pickBrand(brand === t.value ? null : t.value)}
                  className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${brand === t.value ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-gray-300 text-gray-600 hover:bg-gray-50'} disabled:cursor-default`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="model_pick" className={lbl}>Model (optional)</label>
            <input type="hidden" name="model" value={model} />
            <select id="model_pick" value={otherModel ? MODEL_OTHER : model} onChange={e => pickModel(e.target.value)} disabled={locked} className={inp}>
              <option value="">Pick a model</option>
              {BRANDS.filter(t => t.value !== 'other' && (!brand || brand === t.value)).map(t => (
                <optgroup key={t.value} label={t.label}>
                  {MODELS.filter(m => m.brand === t.value).map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </optgroup>
              ))}
              <option value={MODEL_OTHER}>Other (type it in)</option>
            </select>
            {otherModel && <input value={model} onChange={e => setModel(e.target.value)} disabled={locked} placeholder="Type the model" aria-label="Model" autoComplete="off" className={`${inp} mt-2`} />}
          </div>
          <div><label className={lbl}>Date</label><input name="install_date" type="date" defaultValue={row.install_date} disabled={locked} className={inp} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Installed by</label><input name="installed_by" defaultValue={row.installed_by ?? ''} disabled={locked} className={inp} /></div>
        </div>
      </div>

      <StepCard step={step(1)}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <StepText step={step(1)} />
          <FormDiagram diagram={tankDrawing} active={active} className="w-full h-auto max-w-[18rem] mx-auto" />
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
            <label htmlFor="dim_b" className="flex-1 text-sm font-medium text-gray-800">93% measurement: inches on the tank chart closest to those gallons{bFromChart ? <span className="block text-xs font-normal text-gray-500">Read from the tank chart below. Type over it if your chart says different.</span> : null}</label>
            <input id="dim_b" name="dim_b" value={shownB} onChange={e => setB(e.target.value)} disabled={locked} inputMode="decimal" autoComplete="off" placeholder="105" {...focus('B')} className={`${box} w-28 shrink-0 text-right font-semibold`} />
          </div>
        </div>
        {picked && <input type="hidden" name="tank_chart_id" value={picked.id} />}
        {(hits || allCharts.length > 0) && (
          <div className="rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide bg-gray-50 text-gray-500">{allCharts.length === 0 ? 'Tank chart' : siteHits.length ? `Tank charts on file for site ${siteQ}${allCharts.length > siteHits.length ? `, then others for ${showGal(total)} gallons` : ''}` : allCharts.length === 1 ? 'Tank chart for this tank' : `${allCharts.length} tank charts match ${showGal(total)} gallons. Pick the one for this tank`}</div>
            {allCharts.length === 0 ? (
              <p className="px-3 py-2.5 text-sm text-gray-600">No tank chart on file for exactly {showGal(total)} gallons. <a href="/forms/tank-charts" target="_blank" rel="noopener" className="text-blue-600 underline">Look it up in the library</a>{upload ? ', or upload it below.' : ''}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {allCharts.map(h => {
                  const on = picked?.id === h.id
                  return (
                    <li key={h.id} className={`px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 ${on ? 'bg-emerald-50' : ''}`}>
                      <span className="min-w-0 flex-1 basis-48">
                        {h.siteTanks && <span className="block text-[11px] font-semibold uppercase tracking-wide text-gold">This site{h.siteTanks.length ? ` · ${h.siteTanks.join(', ')}` : ''}</span>}
                        <span className="block text-sm font-medium text-gray-900">{h.size}</span>
                        <span className="block text-xs text-gray-500">{[h.title, h.manufacturer].filter(Boolean).join(' · ')}</span>
                        <span className="block text-xs text-gray-700">{h.b ? <>Reads <b>{h.b}&quot;</b> at {h.bGallons} gallons</> : !h.hasTable ? 'Chart not read yet: open it and read B off the page' : shownUllage.trim() ? 'The 93% gallons are not on this chart’s table' : 'Fill in the total gallons to read B off this chart'}</span>
                      </span>
                      <a href={`/forms/tank-charts/${h.id}${h.hasFile || h.hasTable ? '/chart' : ''}`} target="_blank" rel="noopener" className="text-xs text-blue-600 underline">Open chart</a>
                      {!locked && (allCharts.length > 1 || !on) && (
                        <button type="button" aria-pressed={on} onClick={() => on ? setPickedId(null) : chooseChart(h)} className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${on ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-card border-gray-300 text-gray-700 hover:bg-gray-50'}`}>{on ? 'Using this chart' : 'Use this chart'}</button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {picked?.actual && (
              <p className="px-3 py-2 text-sm text-amber-900 bg-amber-50 border-t border-amber-200">{showGal(total)} is this tank&apos;s nominal size. The chart&apos;s last line, the actual capacity, is {picked.actual} gallons. <button type="button" onClick={() => setTotal(picked.actual!)} className="underline font-semibold">Use {picked.actual}</button></p>
            )}
            {picked?.b && b.trim() && num(b) !== num(picked.b) && (
              <p className="px-3 py-2 text-sm text-amber-900 bg-amber-50 border-t border-amber-200">B is typed as {b.trim()}, but this chart reads {picked.b}&quot;. <button type="button" onClick={() => setB('')} className="underline font-semibold">Use {picked.b}&quot;</button></p>
            )}
            {picked?.diameter_in && num(a) !== null && num(a)! <= picked.diameter_in && (
              <p className="px-3 py-2 text-sm text-amber-900 bg-amber-50 border-t border-amber-200">A ({a.trim()}&quot;) is not more than this tank&apos;s {picked.diameter_in}&quot; diameter. Check A, or that this is the right chart.</p>
            )}
          </div>
        )}
        {upload && !locked && <ChartUploadForTank prepare={upload.prepare} add={upload.add} site={site} tankLabel={tankLabel} onDone={id => { setPickedId(id); setAgain(n => n + 1) }} />}
        {maxGal && <p className="text-sm text-gray-700">95% of this tank is <b>{maxGal} gallons</b>. The valve may never shut off above that.</p>}
        <p className="text-xs text-gray-500">Example from the procedure: a 12,044 gallon tank x .93 = 11,200 gallons, which the chart shows at 105 inches.</p>
      </StepCard>

      <StepCard step={step(3)}>
        <StepText step={step(3)} />
        <FormDiagram diagram={layout} active={active} className="w-full h-auto" />
        <div className="rounded-lg bg-gray-50 divide-y divide-gray-200">
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Worked out from A and B</div>
          {[
            ['Sealing surface mark down to the top of the overfill valve (A − B)', marks.valve, 'Fill in A and B'],
            [`Sealing surface mark down to the bottom cut (A − ${BOTTOM_GAP})`, marks.length, 'Fill in A'],
            [`Top of the overfill valve down to the bottom cut (B − ${BOTTOM_GAP})`, marks.bottom, 'Fill in A and B'],
          ].map(([label, value, hint]) => (
            <div key={label} className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex-1 text-sm text-gray-800">{label}</span>
              <span className={`shrink-0 text-right text-sm ${value ? 'font-bold text-gray-900' : 'text-gray-400'}`}>{value || hint}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500">These are for marking and double-checking. Still lay the droptube next to the tank stick before you cut.</p>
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
                <label htmlFor={`opw_${f.key}`} className="flex-1 text-sm text-gray-800">({f.letter}) {f.label}, gallons{f.key === 'y_gal' && yGalFollows ? <span className="block text-xs text-gray-500">Taken from Step 2. Type over it if your chart says different.</span> : null}</label>
                <input id={`opw_${f.key}`} name={`opw_${f.key}`} value={opwNow[f.key] ?? ''} onChange={e => { if (f.key === 'y_gal') setOwnYGal(e.target.value.trim() !== ''); setOpw(prev => ({ ...prev, [f.key]: e.target.value })) }} disabled={locked} inputMode="decimal" autoComplete="off" className={`${box} w-32 shrink-0 text-right font-semibold`} />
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
