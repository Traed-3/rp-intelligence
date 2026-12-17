'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { JobSelect } from '@/components/construction/job-select'
import { SitePicker } from '@/components/forms/site-picker'
import type { JobChoice } from '@/lib/job-choice'
import type { SiteHit } from '@/lib/site-survey'
import {
  CSI_MAX_BATCH, CSI_PATH, CSI_STATUSES, CSI_TYPES, CUSTOMERS, MANUFACTURERS, batchRows, isCsiType, parseSerialLines, rowKey, rowSites, todayET,
  type CsiItem, type CsiStatus, type CsiType,
} from '@/lib/customer-supplied'
import type { CsiResult } from '@/app/(app)/inventory/customer-supplied/actions'

export type CsiSuggestions = { people: string[]; places: string[]; shippers: string[] }
type Act = (prev: CsiResult, fd: FormData) => Promise<CsiResult>

const inp = 'rp-input'
const lbl = 'block text-xs font-medium text-muted-foreground mb-1'
const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-hairline hover:bg-raised'}`

function Lists({ s }: { s: CsiSuggestions }) {
  return (
    <>
      <datalist id="csi-customers">{CUSTOMERS.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="csi-makers">{MANUFACTURERS.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="csi-people">{s.people.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="csi-places">{s.places.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="csi-shippers">{s.shippers.map(c => <option key={c} value={c} />)}</datalist>
    </>
  )
}

function Message({ state }: { state: CsiResult }) {
  if (state?.error) return <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</div>
  if (state?.ok) return <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.ok}</div>
  return null
}

/** Job (optional) + Site #. Picking a job fills the site; the site stays typeable for a site with no job in the app. */
function PlaceFields({ jobs, jobId, setJobId, site, setSite, findSites, required, siteLabel }: {
  jobs: JobChoice[]; jobId: string; setJobId: (v: string) => void; site: string; setSite: (v: string) => void
  findSites: (q: string) => Promise<SiteHit[]>; required?: boolean; siteLabel?: string
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className={lbl}>Job (optional)</label>
        <JobSelect jobs={jobs} name="con_job_id" value={jobId} inp={inp} emptyLabel="No job yet"
          onChange={v => {
            setJobId(v)
            const j = jobs.find(x => x.id === v)
            const s = j?.title.split(' · ')[0]
            if (s && s !== 'Job') setSite(s)
          }} />
      </div>
      <div>
        <label className={lbl}>{siteLabel ?? 'Site #'}{required ? <span className="text-red-500"> *</span> : siteLabel ? '' : ' (optional)'}</label>
        <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => setSite(h.site_number)} search={findSites}
          placeholder="40017, SU-8001 … or leave blank" className={inp} />
      </div>
    </div>
  )
}

const DATE_LABEL: Record<CsiStatus, string> = {
  expected: 'Expected on', at_rps: 'Received on', at_site: 'Delivered to the site on', installed: 'Installed on', returned: 'Returned on',
}
const BY_LABEL: Partial<Record<CsiStatus, string>> = { at_rps: 'Received by', at_site: 'Delivered by (our driver)' }

/** "Log a delivery": what came, how many, serial numbers, where it is, which job. */
export function LogDeliveryForm({ action, findSites, jobs, suggestions, me, preset }: {
  action: Act; findSites: (q: string) => Promise<SiteHit[]>; jobs: JobChoice[]; suggestions: CsiSuggestions; me: string
  preset: { jobId?: string; site?: string; type?: string; status?: string }
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(action, null)
  const [type, setType] = useState<CsiType>(isCsiType(preset.type) ? preset.type : 'dispenser')
  const [status, setStatus] = useState<'expected' | 'at_rps' | 'at_site'>(preset.status === 'expected' || preset.status === 'at_site' ? preset.status : 'at_rps')
  const [qty, setQty] = useState('1')
  const [serials, setSerials] = useState('')
  const [jobId, setJobId] = useState(preset.jobId ?? '')
  const [site, setSite] = useState(preset.site ?? '')
  const [damaged, setDamaged] = useState(false)
  const [dupOk, setDupOk] = useState(false)

  const [rowSite, setRowSite] = useState<Record<string, string>>({})

  const lines = useMemo(() => parseSerialLines(serials), [serials])
  const list = lines.map(l => l.serial)
  const count = Math.max(list.length, Math.max(1, Math.floor(Number(qty) || 1)))
  const rows = batchRows(type, count, list)
  // Each line's own store: what was typed in its box, else the store pasted beside its serial (blank = the Site # above).
  const boxValue = (i: number) => rowSite[rowKey(rows[i].serial, i)] ?? lines[i]?.site ?? ''
  const perRow = rows.length > 1
  const stores = new Set(rowSites(rows.length, lines, perRow ? rows.map((_, i) => boxValue(i)) : [], site).filter(Boolean)).size

  useEffect(() => {
    if (!state?.ids?.length) return
    router.push(state.ids.length === 1 ? `${CSI_PATH}/${state.ids[0]}?logged=1` : `${CSI_PATH}/${state.ids[0]}?logged=${state.ids.length}`)
  }, [state, router])

  return (
    <form action={formAction} className="space-y-5">
      <Lists s={suggestions} />
      <Message state={state?.ids ? null : state} />

      <section className="rp-card p-4 space-y-4">
        <div>
          <span className={lbl}>What is it?</span>
          <div className="flex flex-wrap gap-2">
            {CSI_TYPES.map(t => <button key={t.key} type="button" aria-pressed={type === t.key} onClick={() => setType(t.key)} className={chip(type === t.key)}>{t.label}</button>)}
          </div>
          <input type="hidden" name="item_type" value={type} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className={lbl}>Customer (owner)</label><input name="customer" list="csi-customers" className={inp} placeholder="7-Eleven, Sunoco …" /></div>
          <div><label className={lbl}>Make</label><input name="manufacturer" list="csi-makers" className={inp} placeholder="Gilbarco, Wayne …" /></div>
          <div><label className={lbl}>Model</label><input name="model" className={inp} placeholder="Encore 700 S" /></div>
          <div><label className={lbl}>Description</label><input name="description" className={inp} placeholder={type === 'dispenser' ? '3+0, blender, 4 grade …' : 'What it is'} /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <div>
            <label className={lbl}>How many</label>
            <input name="quantity" type="number" min={1} max={CSI_MAX_BATCH} inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} className={inp} />
          </div>
          <div>
            <label className={lbl}>Serial numbers, one per line (optional; they can be added later)</label>
            <textarea name="serials" rows={Math.min(8, Math.max(2, list.length + 1))} value={serials} onChange={e => setSerials(e.target.value)} className={`${inp} font-mono`} placeholder={'GJ123456\nGJ123457'} />
            <p className="mt-1 text-xs text-muted-foreground">Copying two columns from a spreadsheet (serial, then store) fills in each one&rsquo;s store below.</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          This logs <b className="text-foreground">{rows.length} {rows.length === 1 ? 'line' : 'lines'}</b>{stores > 1 && <> for <b className="text-foreground">{stores} stores</b></>}
          {type === 'dispenser' ? ' (one per dispenser, so each keeps its own serial number and island).' : rows.length === 1 && count > 1 ? `, quantity ${count}.` : '.'}
          {list.length > 0 && list.length !== count && Number(qty) > list.length && <> {Number(qty) - list.length} without a serial number yet.</>}
        </p>
      </section>

      <section className="rp-card p-4 space-y-4">
        <div>
          <span className={lbl}>Where is it now?</span>
          <div className="flex flex-wrap gap-2">
            {(['expected', 'at_rps', 'at_site'] as const).map(k => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={chip(status === k)}>
                {k === 'expected' ? 'Coming, not here yet' : k === 'at_rps' ? 'Here at RPS' : 'Delivered straight to the site'}
              </button>
            ))}
          </div>
          <input type="hidden" name="status" value={status} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className={lbl}>{DATE_LABEL[status]}</label><input name="date" type="date" defaultValue={status === 'expected' ? '' : todayET()} key={status} className={inp} /></div>
          {status !== 'expected' && <div><label className={lbl}>{status === 'at_site' ? 'Received / delivered by' : BY_LABEL[status]}</label><input name="by" list="csi-people" defaultValue={me} className={inp} /></div>}
          {status === 'at_rps' && <div><label className={lbl}>Where it is kept</label><input name="storage_location" list="csi-places" className={inp} placeholder="Office / Hill, back lot …" /></div>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={lbl}>Brought by (freight / vendor)</label><input name="shipped_by" list="csi-shippers" className={inp} placeholder="M&M, Gilbarco …" /></div>
          <div><label className={lbl}>Packing slip / BOL / order #</label><input name="reference" className={inp} /></div>
        </div>
        <PlaceFields jobs={jobs} jobId={jobId} setJobId={setJobId} site={site} setSite={setSite} findSites={findSites} required={status === 'at_site' && !perRow}
          siteLabel={perRow ? 'Site # for all of them (or give each its own below)' : undefined} />
        {perRow && (
          <div>
            <span className={lbl}>Which store is each one for?</span>
            <p className="mb-2 text-xs text-muted-foreground">A blank box takes the Site # above. The job picked stays with that store&rsquo;s lines.</p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {rows.map((r, i) => {
                const key = rowKey(r.serial, i)
                return (
                  <li key={key} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-2">
                    <span className="truncate text-sm">
                      <span className="text-muted-foreground">{i + 1}.</span>{' '}
                      {r.serial ? <span className="font-mono">{r.serial}</span> : <span className="text-muted-foreground">No serial yet{r.quantity > 1 ? ` ×${r.quantity}` : ''}</span>}
                    </span>
                    <SitePicker name="row_site" value={boxValue(i)} search={findSites} className={inp}
                      placeholder={site.trim() ? `${site.trim().toUpperCase()} (same as above)` : 'Store #'}
                      onChange={v => setRowSite(p => ({ ...p, [key]: v }))} onPick={h => setRowSite(p => ({ ...p, [key]: h.site_number }))} />
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </section>

      <section className="rp-card p-4 space-y-3">
        <div>
          <span className={lbl}>Condition when it came</span>
          <div className="flex gap-2">
            <button type="button" aria-pressed={!damaged} onClick={() => setDamaged(false)} className={chip(!damaged)}>Good</button>
            <button type="button" aria-pressed={damaged} onClick={() => setDamaged(true)} className={chip(damaged)}>Damaged</button>
          </div>
          <input type="hidden" name="condition" value={damaged ? 'damaged' : 'good'} />
        </div>
        {damaged && <div><label className={lbl}>What is damaged <span className="text-red-500">*</span></label><textarea name="damage_notes" rows={2} className={inp} placeholder="Door dented on side B, crate broken …" /></div>}
        <div><label className={lbl}>Notes</label><textarea name="notes" rows={2} className={inp} /></div>
        {state?.error?.startsWith('Already logged') && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_dup" value="1" checked={dupOk} onChange={e => setDupOk(e.target.checked)} /> Log it again anyway</label>
        )}
      </section>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonVariants({})}>{pending ? 'Logging…' : `Log ${rows.length} ${rows.length === 1 ? 'line' : 'lines'}`}</button>
        <span className="text-xs text-muted-foreground">Photos of the packing slip, serial plate or damage go on the next screen.</span>
      </div>
    </form>
  )
}

/** Edit one item: every field, every step's date. */
export function ItemForm({ item, action, findSites, jobs, suggestions }: {
  item: CsiItem; action: Act; findSites: (q: string) => Promise<SiteHit[]>; jobs: JobChoice[]; suggestions: CsiSuggestions
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [status, setStatus] = useState<CsiStatus>(item.status)
  const [jobId, setJobId] = useState(item.con_job_id ?? '')
  const [site, setSite] = useState(item.site_number ?? '')
  const [damaged, setDamaged] = useState(item.condition === 'damaged')
  const d = (k: keyof CsiItem) => (item[k] as string | null) ?? ''

  return (
    <form action={formAction} className="space-y-4">
      <Lists s={suggestions} />
      <Message state={state} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={lbl}>What it is</label>
          <select name="item_type" defaultValue={item.item_type} className={inp}>{CSI_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        </div>
        <div>
          <label className={lbl}>Where it is now</label>
          <select name="status" value={status} onChange={e => setStatus(e.target.value as CsiStatus)} className={inp}>
            {CSI_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label} — {s.long}</option>)}
          </select>
        </div>
        <div><label className={lbl}>Quantity</label><input name="quantity" type="number" min={1} max={999} defaultValue={item.quantity} className={inp} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className={lbl}>Customer (owner)</label><input name="customer" list="csi-customers" defaultValue={d('customer')} className={inp} /></div>
        <div><label className={lbl}>Make</label><input name="manufacturer" list="csi-makers" defaultValue={d('manufacturer')} className={inp} /></div>
        <div><label className={lbl}>Model</label><input name="model" defaultValue={d('model')} className={inp} /></div>
        <div><label className={lbl}>Serial #</label><input name="serial_number" defaultValue={d('serial_number')} className={`${inp} font-mono`} /></div>
      </div>
      <div><label className={lbl}>Description</label><input name="description" defaultValue={d('description')} className={inp} /></div>
      <PlaceFields jobs={jobs} jobId={jobId} setJobId={setJobId} site={site} setSite={setSite} findSites={findSites} required={status === 'at_site'} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={lbl}>Brought by (freight / vendor)</label><input name="shipped_by" list="csi-shippers" defaultValue={d('shipped_by')} className={inp} /></div>
        <div><label className={lbl}>Packing slip / BOL / order #</label><input name="reference" defaultValue={d('reference')} className={inp} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className={lbl}>Expected on</label><input name="expected_date" type="date" defaultValue={d('expected_date')} className={inp} /></div>
        <div><label className={lbl}>Received on</label><input name="received_date" type="date" defaultValue={d('received_date')} className={inp} /></div>
        <div><label className={lbl}>Received by</label><input name="received_by" list="csi-people" defaultValue={d('received_by')} className={inp} /></div>
        <div className="sm:col-span-3"><label className={lbl}>Where it is kept (while at RPS)</label><input name="storage_location" list="csi-places" defaultValue={d('storage_location')} className={inp} /></div>
        <div><label className={lbl}>Delivered to the site on</label><input name="delivered_date" type="date" defaultValue={d('delivered_date')} className={inp} /></div>
        <div><label className={lbl}>Delivered by</label><input name="delivered_by" list="csi-people" defaultValue={d('delivered_by')} className={inp} /></div>
        <div><label className={lbl}>Installed on</label><input name="installed_date" type="date" defaultValue={d('installed_date')} className={inp} /></div>
        <div><label className={lbl}>Returned on</label><input name="returned_date" type="date" defaultValue={d('returned_date')} className={inp} /></div>
      </div>
      <div>
        <span className={lbl}>Condition</span>
        <div className="flex gap-2">
          <button type="button" aria-pressed={!damaged} onClick={() => setDamaged(false)} className={chip(!damaged)}>Good</button>
          <button type="button" aria-pressed={damaged} onClick={() => setDamaged(true)} className={chip(damaged)}>Damaged</button>
        </div>
        <input type="hidden" name="condition" value={damaged ? 'damaged' : 'good'} />
      </div>
      {damaged && <div><label className={lbl}>What is damaged</label><textarea name="damage_notes" rows={2} defaultValue={d('damage_notes')} className={inp} /></div>}
      <div><label className={lbl}>Notes</label><textarea name="notes" rows={3} defaultValue={d('notes')} className={inp} /></div>
      <button type="submit" disabled={pending} className={buttonVariants({})}>{pending ? 'Saving…' : 'Save'}</button>
    </form>
  )
}

/**
 * Move one or several: taken to the site, installed, back at RPS, returned. `ids` = the rows it applies to.
 * The site / job boxes show for "At the site" (they keep what the rows already have when left blank).
 */
export function MoveForm({ ids, action, findSites, jobs, suggestions, me, initial, onDone, compact }: {
  ids: string[]; action: Act; findSites: (q: string) => Promise<SiteHit[]>; jobs: JobChoice[]; suggestions: CsiSuggestions; me: string
  initial?: CsiStatus; onDone?: () => void; compact?: boolean
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [status, setStatus] = useState<CsiStatus>(initial ?? 'at_site')
  const [jobId, setJobId] = useState('')
  const [site, setSite] = useState('')
  useEffect(() => { if (state?.ok) onDone?.() }, [state, onDone])

  return (
    <form action={formAction} className="space-y-3">
      <Lists s={suggestions} />
      {ids.map(id => <input key={id} type="hidden" name="ids" value={id} />)}
      <Message state={state} />
      <div className="flex flex-wrap gap-2">
        {CSI_STATUSES.map(s => <button key={s.key} type="button" aria-pressed={status === s.key} onClick={() => setStatus(s.key)} className={chip(status === s.key)}>{s.label}</button>)}
      </div>
      <input type="hidden" name="status" value={status} />
      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        <div><label className={lbl}>{DATE_LABEL[status]}</label><input name="date" type="date" defaultValue={todayET()} className={inp} /></div>
        {BY_LABEL[status] && <div><label className={lbl}>{BY_LABEL[status]}</label><input name="by" list="csi-people" defaultValue={me} className={inp} /></div>}
        {status === 'at_rps' && <div><label className={lbl}>Where it is kept</label><input name="storage_location" list="csi-places" className={inp} /></div>}
      </div>
      {status === 'at_site' && (
        <>
          <PlaceFields jobs={jobs} jobId={jobId} setJobId={setJobId} site={site} setSite={setSite} findSites={findSites} />
          <p className="text-xs text-muted-foreground">Leave both blank to keep the site and job already on {ids.length === 1 ? 'it' : 'them'}.</p>
        </>
      )}
      <div><label className={lbl}>Note (optional)</label><input name="note" className={inp} placeholder="Dispensers 1/2 and 3/4, valances on the truck …" /></div>
      <button type="submit" disabled={pending} className={buttonVariants({})}>{pending ? 'Saving…' : `Mark ${ids.length === 1 ? 'it' : `${ids.length}`} ${CSI_STATUSES.find(s => s.key === status)!.label}`}</button>
    </form>
  )
}
