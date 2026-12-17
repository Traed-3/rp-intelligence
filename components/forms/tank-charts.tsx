'use client'

import { useActionState, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, Upload, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { type TankChartRow, TANK_CHART_BUCKET, CHART_FILE_TYPES, MAX_CHART_FILE, chartTableText, chartProblems } from '@/lib/tank-charts'
import { TANKS, GRADES } from '@/lib/droptube'
import { SitePicker } from '@/components/forms/site-picker'
import type { SiteHit } from '@/lib/site-survey'
import { inp, lbl } from '@/components/forms/form-bits'
import type { SaveResult } from '@/app/(app)/forms/tank-charts/actions'

type Line = { name: string; state: 'sending' | 'reading' | 'done' | 'failed'; note?: string; id?: string }

/** Ask the server to read a chart's file. The answer is a plain sentence either way. */
async function readChart(id: string): Promise<{ ok: boolean; note: string }> {
  try {
    const res = await fetch(`/forms/tank-charts/${id}/read`, { method: 'POST' })
    const body = await res.json().catch(() => ({})) as { charts?: number; error?: string }
    if (!res.ok) return { ok: false, note: body.error ?? 'The chart could not be read. Fill it in by hand.' }
    return { ok: true, note: body.charts && body.charts > 1 ? `Read. ${body.charts} charts were in this file; each is listed on its own.` : 'Read. Check it against the chart.' }
  } catch { return { ok: false, note: 'Lost the connection while reading. Open the chart and press "Read the chart" again.' } }
}

/** Upload box: any number of PDFs or pictures. Each goes to storage, into the library, and is then read. */
export function ChartUploader({ prepare, add }: {
  prepare: (filename: string) => Promise<{ path?: string; token?: string; error?: string }>
  add: (path: string, filename: string) => Promise<{ id?: string; error?: string }>
}) {
  const router = useRouter()
  const [lines, setLines] = useState<Line[]>([])
  const [busy, setBusy] = useState(false)
  const set = (k: number, patch: Partial<Line>) => setLines(prev => prev.map((l, i) => i === k ? { ...l, ...patch } : l))

  const send = async (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    setBusy(true)
    const start = lines.length
    setLines(prev => [...prev, ...files.map(f => ({ name: f.name, state: 'sending' as const }))])
    for (const [n, file] of files.entries()) {
      const k = start + n
      if (!CHART_FILE_TYPES.test(file.name)) { set(k, { state: 'failed', note: 'Not a PDF or a picture.' }); continue }
      if (file.size > MAX_CHART_FILE) { set(k, { state: 'failed', note: 'Over 30 MB. Split it into smaller files.' }); continue }
      const prep = await prepare(file.name)
      if (prep.error || !prep.path || !prep.token) { set(k, { state: 'failed', note: prep.error ?? 'Upload failed.' }); continue }
      const up = await createClient().storage.from(TANK_CHART_BUCKET).uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type || undefined })
      if (up.error) { set(k, { state: 'failed', note: up.error.message }); continue }
      const made = await add(prep.path, file.name)
      if (made.error || !made.id) { set(k, { state: 'failed', note: made.error ?? 'Could not save.' }); continue }
      set(k, { state: 'reading', id: made.id })
      router.refresh()
      const read = await readChart(made.id)
      set(k, { state: read.ok ? 'done' : 'failed', note: read.ok ? read.note : `Saved, but not read: ${read.note}` })
      router.refresh()
    }
    setBusy(false)
  }

  return (
    <div className="rp-card p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-gray-900">Add tank charts</p>
        <p className="text-sm text-gray-600 mt-0.5">PDFs or pictures, as many as you like at once. Each one is saved, then read: the tank&apos;s gallons, its diameter and the chart line by line. A file with several tank sizes becomes one chart per size.</p>
      </div>
      <label className={`inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold ${busy ? 'opacity-60' : 'cursor-pointer hover:bg-primary/90'}`}>
        <Upload className="w-4 h-4" /> {busy ? 'Working…' : 'Choose files'}
        <input type="file" multiple accept=".pdf,image/*,.heic,.heif" className="hidden" disabled={busy} onChange={e => { void send(e.currentTarget.files); e.currentTarget.value = '' }} />
      </label>
      {lines.length > 0 && (
        <ul className="text-sm divide-y divide-gray-100 rounded-lg border border-gray-200">
          {lines.map((l, i) => (
            <li key={i} className="px-3 py-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="font-medium text-gray-900 break-all">{l.name}</span>
              <span className={l.state === 'failed' ? 'text-amber-800' : l.state === 'done' ? 'text-emerald-700' : 'text-gray-500'}>
                {l.state === 'sending' ? 'Uploading…' : l.state === 'reading' ? 'Saved. Reading the chart, this can take a few minutes…' : l.note}
              </span>
              {l.id && l.state !== 'reading' && <a href={`/forms/tank-charts/${l.id}`} className="text-blue-600">Open →</a>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Read the chart" on a chart's own page, for a file that was never read or did not read the first time. */
export function ReadChartButton({ id, label }: { id: string; label: string }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => start(async () => { const r = await readChart(id); setNote({ ok: r.ok, text: r.note }); router.refresh() })}
        className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-60">{busy ? 'Reading, this can take a few minutes…' : label}</button>
      {note && <span className={`text-xs ${note.ok ? 'text-emerald-700' : 'text-amber-800'}`}>{note.text}</span>}
    </span>
  )
}

/** A chart's details and its table, all editable. The table is one mark per line: inches, then gallons. */
export function ChartEditForm({ row, action }: { row: TankChartRow; action: (prev: SaveResult | null, fd: FormData) => Promise<SaveResult> }) {
  const [state, formAction, pending] = useActionState(action, null)
  const problems = chartProblems(row)
  const n = (v: number | null) => v === null || v === undefined ? '' : String(Number(v))
  return (
    <form action={formAction} className="rp-card overflow-hidden">
      <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background">Tank and chart</div>
      <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2"><label className={lbl}>Name</label><input name="title" defaultValue={row.title} className={inp} placeholder="Xerxes 12,000 gal DW 10 ft" /></div>
        <div><label className={lbl}>Manufacturer</label><input name="manufacturer" defaultValue={row.manufacturer ?? ''} className={inp} /></div>
        <div><label className={lbl}>Max gallons (actual, the chart&apos;s last line)</label><input name="capacity_gallons" defaultValue={n(row.capacity_gallons)} inputMode="decimal" className={inp} placeholder="11904" /></div>
        <div><label className={lbl}>Nominal gallons (the size it is sold as)</label><input name="nominal_gallons" defaultValue={n(row.nominal_gallons ?? null)} inputMode="decimal" className={inp} placeholder="12000" /></div>
        <div><label className={lbl}>Diameter (inches)</label><input name="diameter_in" defaultValue={n(row.diameter_in)} inputMode="decimal" className={inp} placeholder="120" /></div>
        <div><label className={lbl}>Length (inches, optional)</label><input name="length_in" defaultValue={n(row.length_in)} inputMode="decimal" className={inp} /></div>
        <div className="sm:col-span-3"><label className={lbl}>Notes (optional)</label><input name="notes" defaultValue={row.notes ?? ''} className={inp} placeholder="Single wall, where it came from, which sites have this tank" /></div>
        {row.file_path && (
          <label className="sm:col-span-3 flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" name="file_not_chart" defaultChecked={row.file_is_chart === false} className="mt-0.5" />
            <span>The file is not a picture of the chart (a printed email or typed-out numbers). Show the chart sheet made from these numbers instead.</span>
          </label>
        )}
        <div className="sm:col-span-3">
          <label className={lbl}>Chart: one mark per line, inches then gallons ({(row.points ?? []).length} lines on file)</label>
          <textarea name="table" rows={12} defaultValue={chartTableText(row.points)} spellCheck={false} placeholder={'104  11100\n105  11200\n106  11305'} className={`${inp} font-mono`} />
          <p className="text-xs text-gray-500 mt-1">Fix a wrong line here, or paste a chart in. This table is what the droptube form reads the 93% inches from.</p>
          {problems.length > 0 && <ul className="list-disc ml-5 mt-2 text-sm text-amber-800">{problems.map(x => <li key={x}>{x}</li>)}</ul>}
        </div>
        <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
          <button disabled={pending} className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-600/90 disabled:opacity-60">{pending ? 'Saving…' : 'Save'}</button>
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          {state?.ok && !pending && <span className="text-sm text-emerald-700">Saved.{state.note ? ` ${state.note}` : ''}</span>}
        </div>
      </div>
    </form>
  )
}

export type ChartSiteRow = { id: string; site_number: string; tank_label: string | null; source: string; install_id: string | null; site_name: string | null; address: string | null; note?: string | null }

/** "Sites that use this chart": the list, a remove on each, and the add row (site search + which tank). */
export function ChartSites({ links, canWrite, add, remove, search, seeInstalls }: {
  links: ChartSiteRow[]; canWrite: boolean; seeInstalls: boolean
  add: (site: string, tankLabel: string) => Promise<SaveResult>
  remove: (linkId: string) => Promise<void>
  search: (q: string) => Promise<SiteHit[]>
}) {
  const [site, setSite] = useState('')
  const [tank, setTank] = useState('')
  const [grade, setGrade] = useState('')
  const [busy, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const save = () => {
    if (!site.trim()) { setMsg({ ok: false, text: 'Pick a site, or type its number.' }); return }
    start(async () => {
      const r = await add(site, [tank, grade].filter(Boolean).join(' '))
      if (r.ok) { setSite(''); setTank(''); setGrade(''); setMsg({ ok: true, text: r.note ?? 'Added.' }) } else setMsg({ ok: false, text: r.error ?? 'Could not add the site.' })
    })
  }
  return (
    <div className="rp-card overflow-hidden">
      <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide bg-foreground text-background flex justify-between gap-3"><span>Sites that use this chart</span><span className="font-normal normal-case tracking-normal opacity-80">{links.length || 'none yet'}</span></div>
      {links.length > 0 ? (
        <ul className="divide-y divide-gray-100">
          {links.map(l => (
            <li key={l.id} className="px-4 py-2.5 flex items-start gap-3">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-400" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900">{l.site_number}{l.tank_label ? <span className="ml-2 inline-block rounded-full border border-gold/30 bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-gold align-middle">{l.tank_label}</span> : null}</span>
                <span className="block text-xs text-gray-500">{[l.site_name, l.address].filter(Boolean).join(' · ') || 'not in the site list'}</span>
                {l.source !== 'manual' && <span className="block text-xs text-gray-400 break-words">{l.source === 'import' ? `Found in ${l.note ?? 'old paperwork'}` : l.source === 'upload' ? 'Linked when the chart was uploaded from a droptube form' : 'Linked by a droptube installation'}{l.install_id && seeInstalls ? <> · <a href={`/forms/droptube/${l.install_id}`} className="text-blue-600 underline">open it</a></> : null}</span>}
              </span>
              {canWrite && <button type="button" disabled={busy} title="Take this site off the chart" aria-label={`Take ${l.site_number} off this chart`} onClick={() => { if (confirm(`Take ${l.site_number}${l.tank_label ? ` (${l.tank_label})` : ''} off this chart?`)) start(() => remove(l.id)) }} className="shrink-0 p-1.5 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="px-4 py-3 text-sm text-gray-500">No site is tied to this chart yet. Add the sites that have this tank, and the droptube form will offer this chart first at those sites.</p>}
      {canWrite && (
        <div className="p-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
          <div>
            <label className={lbl}>Add a site: store number, street, city or brand</label>
            <SitePicker value={site} onChange={v => { setSite(v); setMsg(null) }} onPick={h => setSite(h.site_number)} search={search} disabled={busy} placeholder="34006, SU-13400, Berryville" className={inp} />
          </div>
          <div>
            <span className={lbl}>Which tank (optional)</span>
            <div className="flex gap-2">
              <select aria-label="Tank" value={tank} onChange={e => setTank(e.target.value)} disabled={busy} className={inp}><option value="">Tank</option>{TANKS.map(t => <option key={t} value={t}>{t}</option>)}</select>
              <select aria-label="Grade" value={grade} onChange={e => setGrade(e.target.value)} disabled={busy} className={inp}><option value="">Grade</option>{GRADES.map(g => <option key={g.value} value={g.value}>{g.value}</option>)}</select>
            </div>
          </div>
          <button type="button" onClick={save} disabled={busy} className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60">{busy ? 'Saving…' : 'Add site'}</button>
          {msg && <p className={`sm:col-span-3 text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
        </div>
      )}
    </div>
  )
}

/**
 * The droptube form's own upload: one chart (PDF or a picture of the paper chart) for the tank being worked on.
 * It goes into the library tied to the form's site and tank, is read, and the form is told so it can use it.
 */
export function ChartUploadForTank({ prepare, add, site, tankLabel, onDone }: {
  prepare: (filename: string) => Promise<{ path?: string; token?: string; error?: string }>
  add: (path: string, filename: string, link?: { site?: string | null; tankLabel?: string | null }) => Promise<{ id?: string; error?: string }>
  site: string; tankLabel: string; onDone: (id: string) => void
}) {
  const [line, setLine] = useState<Line | null>(null)
  const busy = line?.state === 'sending' || line?.state === 'reading'
  const where = site.trim() ? `site ${site.trim()}${tankLabel.trim() ? `, ${tankLabel.trim()}` : ''}` : ''
  const send = async (file: File | undefined) => {
    if (!file) return
    const fail = (note: string) => setLine({ name: file.name, state: 'failed', note })
    setLine({ name: file.name, state: 'sending' })
    if (!CHART_FILE_TYPES.test(file.name)) return fail('Not a PDF or a picture.')
    if (file.size > MAX_CHART_FILE) return fail('Over 30 MB. Split it into smaller files.')
    const prep = await prepare(file.name)
    if (prep.error || !prep.path || !prep.token) return fail(prep.error ?? 'Upload failed.')
    const up = await createClient().storage.from(TANK_CHART_BUCKET).uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type || undefined })
    if (up.error) return fail(up.error.message)
    const made = await add(prep.path, file.name, { site, tankLabel })
    if (made.error || !made.id) return fail(made.error ?? 'Could not save.')
    setLine({ name: file.name, state: 'reading', id: made.id })
    const read = await readChart(made.id)
    setLine({ name: file.name, state: read.ok ? 'done' : 'failed', id: made.id, note: read.ok ? `${read.note}${where ? ` It is now tied to ${where}.` : ''}` : `Saved${where ? ` and tied to ${where}` : ''}, but not read: ${read.note}` })
    onDone(made.id)
  }
  return (
    <div className="rounded-lg border border-dashed border-gray-300 px-3 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-full sm:w-auto sm:min-w-0 sm:flex-1 text-sm text-gray-700">Have this tank&apos;s chart with you? Add it{where ? <> and it is tied to <b>{where}</b></> : <> (fill in the store number first so it is tied to the site)</>}.</span>
        <label className={`inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-card px-3 py-2 text-sm font-semibold text-gray-800 ${busy ? 'opacity-60' : 'cursor-pointer hover:bg-gray-50'}`}>
          <Upload className="w-4 h-4" /> {busy ? 'Working…' : 'Upload tank chart'}
          <input type="file" accept=".pdf,image/*,.heic,.heif" className="hidden" disabled={busy} onChange={e => { void send(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} />
        </label>
      </div>
      {line && (
        <p className="text-sm">
          <span className="font-medium text-gray-900 break-all">{line.name}</span>{' '}
          <span className={line.state === 'failed' ? 'text-amber-800' : line.state === 'done' ? 'text-emerald-700' : 'text-gray-500'}>{line.state === 'sending' ? 'Uploading…' : line.state === 'reading' ? 'Saved. Reading the chart, this can take a few minutes. Keep filling in the form.' : line.note}</span>
          {line.id && line.state !== 'reading' && <> <a href={`/forms/tank-charts/${line.id}`} target="_blank" rel="noopener" className="text-blue-600 underline">Open chart</a></>}
        </p>
      )}
    </div>
  )
}
