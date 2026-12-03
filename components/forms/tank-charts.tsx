'use client'

import { useActionState, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Upload } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { type TankChartRow, TANK_CHART_BUCKET, CHART_FILE_TYPES, MAX_CHART_FILE, chartTableText, chartProblems } from '@/lib/tank-charts'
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
