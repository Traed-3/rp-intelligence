'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

/** What the picker needs per job. Build it with `jobChoices` (lib/job-choice.ts). */
export type JobSelectOption = { id: string; title: string; sub?: string; siblings?: number; hay?: string }

/**
 * Phone-friendly job picker (Trae 12/16/26: on the iPhone the native drop-down showed only "40312 · 7-Eleven" twice, with
 * no way to tell the two jobs apart). Tapping opens the list right under the box, in the page (never clipped by a card),
 * and every job shows on two lines: site + WO# on top, job #, stage and scope underneath, with a tag when the site has
 * more than one open job. A search box shows once the list is long. Submits `name` like the <select> it replaces.
 */
export function JobSelect({ jobs, value, onChange, name, emptyLabel, disabled, required, inp, id, allowEmpty = true, emptyPickable = true }: {
  jobs: JobSelectOption[]; value: string; onChange: (id: string) => void
  /** Form field name; leave out when the parent submits the value itself. */
  name?: string
  emptyLabel: string; disabled?: boolean; required?: boolean; inp: string; id?: string
  /** Show the empty choice at the top of the list. */
  allowEmpty?: boolean
  /** The empty choice can be picked (false = it is only the prompt, like a disabled "Pick a job…" option). */
  emptyPickable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const current = value ? jobs.find(j => j.id === value) : undefined

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const searching = q.trim().length > 0
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return jobs
    const squash = (s: string) => s.replace(/[^a-z0-9]/g, '')
    return jobs.filter(j => {
      const hay = (j.hay ?? `${j.title} ${j.sub ?? ''}`).toLowerCase()
      return words.every(w => hay.includes(w) || squash(hay).includes(squash(w)))
    })
  }, [jobs, q])

  function pick(next: string) { onChange(next); setOpen(false); setQ('') }

  return (
    <div ref={box}>
      {name && (required
        // A required pick has to stop the form like a required <select>: a hidden input is never checked, a clipped one is.
        ? <input name={name} value={value} onChange={() => {}} required disabled={disabled} tabIndex={-1} aria-hidden className="sr-only" />
        : <input type="hidden" name={name} value={value} disabled={disabled} />)}
      <button type="button" id={id} disabled={disabled} onClick={() => setOpen(o => !o)} aria-expanded={open}
        className={`${inp} rp-flat flex items-start gap-2 text-left disabled:bg-gray-50 disabled:text-gray-600`}>
        <span className="min-w-0 flex-1">
          {current ? (
            <>
              <span className="block font-medium text-gray-900 break-words">{current.title}</span>
              {current.sub && <span className="block text-xs text-gray-500 line-clamp-2">{current.sub}</span>}
            </>
          ) : value ? (
            <span className="block text-gray-600">Job on file (not open anymore)</span>
          ) : (
            <span className="block text-gray-500">{emptyLabel}</span>
          )}
        </span>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && !disabled && (
        <div className="mt-1 overflow-hidden rounded-lg border border-gray-200 bg-card shadow-lg">
          {jobs.length > 8 && (
            <div className="relative border-b border-gray-100 p-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Site #, WO #, job # or what the job is" autoComplete="off"
                enterKeyHint="search" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (shown.length === 1) pick(shown[0].id) } }}
                className="w-full rounded-md border border-gray-300 bg-card py-2 pl-8 pr-2 text-sm text-gray-900" />
            </div>
          )}
          <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100" role="listbox">
            {allowEmpty && !searching && (
              <li>
                <button type="button" disabled={!emptyPickable} onClick={() => pick('')}
                  className="rp-flat block w-full px-3 py-2.5 text-left text-sm text-gray-500 hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent">
                  {emptyLabel}
                </button>
              </li>
            )}
            {shown.length === 0 && <li className="px-3 py-2.5 text-sm text-gray-500">No open job matches. Leave it blank and type the site below.</li>}
            {shown.map(j => {
              const on = j.id === value
              return (
                <li key={j.id} role="option" aria-selected={on}>
                  <button type="button" onClick={() => pick(j.id)} className={`rp-flat flex w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-gray-50 ${on ? 'bg-blue-50' : ''}`}>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-gray-900 break-words">{j.title}</span>
                        {(j.siblings ?? 1) > 1 && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">{j.siblings} open jobs at this site</span>}
                      </span>
                      {j.sub && <span className="mt-0.5 block text-xs text-gray-500 line-clamp-2">{j.sub}</span>}
                    </span>
                    {on && <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
