'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Plus, X } from 'lucide-react'
import { RingCheck } from '@/components/ui/ring-loader'
import { inp, lbl } from '@/components/forms/form-bits'
import { MAX_UPDATE_PHOTOS, manHours, parseRecipients, updateSubject } from '@/lib/daily-project-update'
import type { SaveResult, SendResult } from '@/app/(app)/forms/daily-update/actions'
import { JobSelect } from '@/components/construction/job-select'

/** `title` / `sub` / `siblings` / `hay` = the picker's two lines (`jobChoices` in lib/job-choice.ts). */
export type UpdateJob = { id: string; site: string | null; number: string | null; scope: string | null; title: string; sub: string; siblings: number; hay: string }
type TechRow = { name: string; hours: string }
type Done = { id: string; job: string; subject: string; sentTo: string[] | null; emailError: string | null; problems: string[]; to: string }

/** Shrinks a phone photo in the browser (long side 1600 px, JPEG) so each one uploads quickly on a weak signal. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file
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

const section = 'text-sm font-semibold text-gray-900'
const hint = 'text-xs text-gray-500 mt-1'

export function DailyProjectUpdateForm({ jobs, me, people, defaultTo, startJob, save, addFile, send }: {
  jobs: UpdateJob[]
  me: string
  people: string[]
  defaultTo: string
  startJob?: string
  save: (fd: FormData) => Promise<SaveResult>
  addFile: (id: string, fd: FormData) => Promise<{ error?: string }>
  send: (id: string, to: string) => Promise<SendResult>
}) {
  const today = useMemo(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), [])
  const [jobId, setJobId] = useState(startJob && jobs.some(j => j.id === startJob) ? startJob : '')
  const [date, setDate] = useState(today)
  const [about, setAbout] = useState('')
  const [work, setWork] = useState('')
  const [returnNeeded, setReturnNeeded] = useState<'' | 'yes' | 'no'>('')
  const [stillToDo, setStillToDo] = useState('')
  const [techs, setTechs] = useState<TechRow[]>([{ name: me, hours: '' }])
  const [notes, setNotes] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [ticket, setTicket] = useState<File | null>(null)
  const [emailOn, setEmailOn] = useState(true)
  const [to, setTo] = useState(defaultTo)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)

  const job = jobs.find(j => j.id === jobId) ?? null
  const subject = updateSubject(job?.site ?? null, job?.number ?? null, about)
  const total = manHours(techs.map(t => ({ name: t.name, hours: parseFloat(t.hours) || 0 })))
  const setRow = (i: number, patch: Partial<TechRow>) => setTechs(rows => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const addPhotos = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (!picked.length) return
    setPhotos(cur => [...cur, ...picked].slice(0, MAX_UPDATE_PHOTOS))
    if (photoInput.current) photoInput.current.value = ''
  }

  const reset = () => {
    setJobId(''); setDate(today); setAbout(''); setWork(''); setReturnNeeded(''); setStillToDo('')
    setTechs([{ name: me, hours: '' }]); setNotes(''); setPhotos([]); setTicket(null); setEmailOn(true); setTo(defaultTo)
    setError(null); setDone(null)
  }

  const submit = async () => {
    setError(null)
    const need: string[] = []
    if (!jobId) need.push('Pick the job')
    if (!work.trim()) need.push('Type what was done today')
    if (!returnNeeded) need.push('Answer "Return trip needed?"')
    if (returnNeeded === 'yes' && !stillToDo.trim()) need.push('Say what the return trip is for')
    if (emailOn) {
      const r = parseRecipients(to)
      if (r.bad.length) need.push(`Fix the email address: ${r.bad.join(', ')}`)
      else if (!r.to.length) need.push('Type an email address, or untick "Email this update"')
    }
    if (ticket && !ticket.type.startsWith('image/') && ticket.size > 900_000) need.push('That ticket file is too large. Take a picture of the ticket instead')
    if (need.length) { setError(`${need.join('. ')}.`); return }

    setBusy('Saving the update…')
    try {
      const fd = new FormData()
      fd.set('job_id', jobId); fd.set('work_date', date); fd.set('about', about); fd.set('work', work)
      fd.set('return_needed', returnNeeded); fd.set('still_to_do', stillToDo); fd.set('notes', notes)
      for (const t of techs) if (t.name.trim()) { fd.append('tech_name', t.name.trim()); fd.append('tech_hours', t.hours || '0') }
      const saved = await save(fd)
      if (!saved.id) { setError(saved.error ?? 'Could not save the update'); return }
      const problems: string[] = saved.error ? [saved.error] : []

      // One file per request keeps each upload small.
      for (let i = 0; i < photos.length; i++) {
        setBusy(`Uploading photo ${i + 1} of ${photos.length}…`)
        const f = new FormData(); f.set('kind', 'photo'); f.set('file', await shrink(photos[i]!))
        const r = await addFile(saved.id, f).catch(e => ({ error: e instanceof Error ? e.message : 'upload failed' }))
        if (r.error) problems.push(`Photo ${i + 1} did not upload: ${r.error}`)
      }
      if (ticket) {
        setBusy('Uploading the ticket…')
        const f = new FormData(); f.set('kind', 'ticket'); f.set('file', await shrink(ticket))
        const r = await addFile(saved.id, f).catch(e => ({ error: e instanceof Error ? e.message : 'upload failed' }))
        if (r.error) problems.push(`The ticket did not upload: ${r.error}`)
      }

      let sentTo: string[] | null = null
      let emailError: string | null = null
      if (emailOn) {
        setBusy('Emailing the update…')
        const r = await send(saved.id, to).catch(e => ({ ok: false, error: e instanceof Error ? e.message : 'the email did not go' } as SendResult))
        if (r.ok) sentTo = r.sentTo ?? []
        else emailError = r.error ?? 'The email did not go'
      }
      setDone({ id: saved.id, job: [job?.site ?? job?.number, saved.number].filter(Boolean).join(' · '), subject, sentTo, emailError, problems, to })
      window.scrollTo({ top: 0 })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Check your signal and try again.')
    } finally {
      setBusy(null)
    }
  }

  const retryEmail = async () => {
    if (!done) return
    setBusy('Emailing the update…')
    const r = await send(done.id, done.to).catch(e => ({ ok: false, error: e instanceof Error ? e.message : 'the email did not go' } as SendResult))
    setDone({ ...done, sentTo: r.ok ? r.sentTo ?? [] : null, emailError: r.ok ? null : r.error ?? 'The email did not go' })
    setBusy(null)
  }

  if (done) {
    return (
      <div className="rp-card p-6 text-center space-y-3" role="status">
        <RingCheck className="mx-auto text-rps-green-dark" />
        <div>
          <p className="text-lg font-bold text-gray-900">Daily update saved</p>
          <p className="text-sm text-gray-500 mt-0.5">{done.job}</p>
        </div>
        {done.sentTo && <p className="text-sm text-emerald-700">Emailed to {done.sentTo.join(', ')} as &ldquo;{done.subject}&rdquo;.</p>}
        {!done.sentTo && !done.emailError && <p className="text-sm text-gray-500">Not emailed. It is on the job in RP Intelligence.</p>}
        {done.emailError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-left space-y-2">
            <p className="text-sm text-red-700"><b>The email did not go.</b> The update is saved on the job. {done.emailError}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input value={done.to} onChange={e => setDone({ ...done, to: e.target.value })} type="text" inputMode="email" autoComplete="off" className={inp} aria-label="Email this update to" />
              <button type="button" onClick={retryEmail} disabled={!!busy} className="shrink-0 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-600/90 disabled:opacity-60">{busy ? 'Sending…' : 'Send the email again'}</button>
            </div>
          </div>
        )}
        {done.problems.map(p => <p key={p} className="text-sm text-red-600">{p}</p>)}
        <div className="flex items-center justify-center gap-3 pt-2">
          <button type="button" onClick={reset} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50">File another</button>
          <Link href="/forms" className="px-4 py-2 text-sm font-medium rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground">Done</Link>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={e => { e.preventDefault(); void submit() }} className="space-y-4">
      {/* 1. The job */}
      <div className="rp-card p-4 space-y-3">
        <p className={section}>1. The job</p>
        <div>
          <label className={lbl} htmlFor="du-job">Job</label>
          <JobSelect id="du-job" jobs={jobs} value={jobId} onChange={setJobId} emptyLabel="Pick a job…" emptyPickable={false} inp={inp} />
          <p className={hint}>Jobs that are Scheduled, In Progress, Return Needed or On Hold. Not here? Ask the office to schedule it.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="du-date">Date worked</label>
            <input id="du-date" type="date" value={date} max={today} onChange={e => setDate(e.target.value || today)} className={inp} />
          </div>
          <div>
            <label className={lbl} htmlFor="du-about">What this update is (optional)</label>
            <input id="du-about" value={about} onChange={e => setAbout(e.target.value)} maxLength={80} placeholder="day 3, RUL drop tube, sensor wire pull" className={inp} />
          </div>
        </div>
      </div>

      {/* 2. The work */}
      <div className="rp-card p-4 space-y-3">
        <p className={section}>2. Work performed today</p>
        <div>
          <label className={lbl} htmlFor="du-work">What was done</label>
          <textarea id="du-work" value={work} onChange={e => setWork(e.target.value)} rows={5} maxLength={4000} className={inp}
            placeholder={'- Removed and replaced the broken RUL ATG cap\n- Hydro tested UDC 3/4 and 9/10, both passed\n- Verified all functions normal'} />
        </div>
        <div>
          <span className={lbl}>Return trip needed?</span>
          <div className="flex gap-2" role="group" aria-label="Return trip needed?">
            {([['no', 'No, done for now'], ['yes', 'Yes, return needed']] as const).map(([v, text]) => (
              <button key={v} type="button" aria-pressed={returnNeeded === v} onClick={() => setReturnNeeded(v)}
                className={`flex-1 px-3 py-2 rounded-lg border text-sm font-medium ${returnNeeded === v ? (v === 'yes' ? 'bg-amber-500 border-amber-500 text-white' : 'bg-emerald-600 border-emerald-600 text-white') : 'border-gray-300 text-gray-700 bg-card'}`}>{text}</button>
            ))}
          </div>
        </div>
        <div>
          <label className={lbl} htmlFor="du-todo">{returnNeeded === 'yes' ? 'What the return trip is for, and parts or material needed' : 'Still to do, or parts and material needed (optional)'}</label>
          <textarea id="du-todo" value={stillToDo} onChange={e => setStillToDo(e.target.value)} rows={2} maxLength={2000} className={inp}
            placeholder="Will return to install the new dispenser. Need three boxes of sensor wire." />
        </div>
      </div>

      {/* 3. Crew */}
      <div className="rp-card p-4 space-y-2">
        <div className="flex items-center justify-between">
          <p className={section}>3. Crew and hours on site</p>
          <span className="text-xs text-gray-500">Man-hours: <b className="text-gray-800">{total}</b></span>
        </div>
        <datalist id="du-people">{people.map(n => <option key={n} value={n} />)}</datalist>
        {techs.map((t, i) => (
          <div key={i} className="flex items-center gap-2">
            <input list="du-people" value={t.name} onChange={e => setRow(i, { name: e.target.value })} placeholder="Name" aria-label={`Crew member ${i + 1}`} className={inp} />
            <input type="number" inputMode="decimal" step="0.25" min="0" max="24" value={t.hours} onChange={e => setRow(i, { hours: e.target.value })} placeholder="Hrs" aria-label={`Hours for crew member ${i + 1}`} className={`${inp} !w-24 shrink-0`} />
            <button type="button" onClick={() => setTechs(rows => (rows.length === 1 ? [{ name: '', hours: '' }] : rows.filter((_, j) => j !== i)))} className="shrink-0 p-1 text-gray-400 hover:text-red-600" aria-label="Remove crew member"><X size={16} /></button>
          </div>
        ))}
        <button type="button" onClick={() => setTechs(rows => [...rows, { name: '', hours: '' }])} className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"><Plus size={14} /> Add crew member</button>
      </div>

      {/* 4. Photos */}
      <div className="rp-card p-4 space-y-3">
        <p className={section}>4. Photos and ticket</p>
        <div>
          <label className={lbl} htmlFor="du-photos">Job photos · {photos.length} of {MAX_UPDATE_PHOTOS}</label>
          <input id="du-photos" ref={photoInput} type="file" accept="image/*" multiple onChange={e => addPhotos(e.target.files)} disabled={photos.length >= MAX_UPDATE_PHOTOS}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm hover:file:bg-gray-200" />
          {photos.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {photos.map((f, i) => (
                <li key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-gray-100 pl-2.5 pr-1 py-0.5 text-xs text-gray-700">
                  <span className="max-w-[9rem] truncate">{f.name}</span>
                  <button type="button" onClick={() => setPhotos(cur => cur.filter((_, j) => j !== i))} className="p-0.5 text-gray-400 hover:text-red-600" aria-label={`Remove ${f.name}`}><X size={12} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <label className={lbl} htmlFor="du-ticket">Picture of today&apos;s ticket (optional)</label>
          <input id="du-ticket" type="file" accept="image/*,application/pdf" onChange={e => setTicket(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm hover:file:bg-gray-200" />
        </div>
        <div>
          <label className={lbl} htmlFor="du-notes">Notes for the office (optional)</label>
          <input id="du-notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} className={inp} placeholder="Anything else the office should know" />
        </div>
      </div>

      {/* 5. Email */}
      <div className="rp-card p-4 space-y-3">
        <p className={section}>5. Email the update</p>
        <label className="flex items-start gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={emailOn} onChange={e => setEmailOn(e.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>Email this update when I save it</span>
        </label>
        {emailOn && (
          <>
            <div>
              <label className={lbl} htmlFor="du-to">Email to (comma between addresses)</label>
              <input id="du-to" value={to} onChange={e => setTo(e.target.value)} type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} className={inp} />
              <p className={hint}>Starts as the Construction Department mailbox. Add people who have a login after a comma. The photos and ticket go with it.</p>
            </div>
            <p className="text-xs text-gray-500">Subject: <span className="font-medium text-gray-800">{subject}</span></p>
          </>
        )}
      </div>

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button type="submit" disabled={!!busy} className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg disabled:opacity-60">
        {busy ?? (emailOn ? 'Save and email update' : 'Save update')}
      </button>
    </form>
  )
}
