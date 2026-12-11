'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, Palette, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ACCENTS, ACCENT_KEY, COLOR_ATTRS, COLOR_DEFAULTS, DARK_SCHEMES, LIGHT_SCHEMES, SCHEME_DARK_KEY, SCHEME_LIGHT_KEY, type Scheme } from '@/lib/color-schemes'

const CHANGE = 'rp-colors-change'
function subscribe(cb: () => void) {
  window.addEventListener(CHANGE, cb)
  window.addEventListener('storage', cb)
  return () => { window.removeEventListener(CHANGE, cb); window.removeEventListener('storage', cb) }
}
/** One string for all three choices, so the store hands React a stable value. */
function read(): string {
  return COLOR_ATTRS.map(c => {
    let v: string | null = null
    try { v = localStorage.getItem(c.store) } catch {}
    return v && c.keys.includes(v) ? v : c.fallback
  }).join('|')
}
function choose(store: string, value: string) {
  const c = COLOR_ATTRS.find(x => x.store === store)
  if (!c || !c.keys.includes(value)) return
  try { localStorage.setItem(store, value) } catch {}
  if (value === c.standard) document.documentElement.removeAttribute(c.attr)
  else document.documentElement.setAttribute(c.attr, value)
  window.dispatchEvent(new Event(CHANGE))
}

function SchemeTile({ s, on, accent, onPick }: { s: Scheme; on: boolean; accent: string; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} title={s.desc}
      className={cn('rp-flat relative rounded-xl border p-1.5 text-left transition-shadow', on ? 'border-foreground ring-2 ring-foreground' : 'border-border hover:border-muted-foreground')}>
      {/* A small picture of the scheme: menu strip, backing, one box with a number line and the accent. */}
      <span aria-hidden className="flex h-14 overflow-hidden rounded-lg border border-black/15" style={{ background: s.swatch.paper }}>
        <span className="w-4 shrink-0 border-r border-black/10" style={{ background: s.swatch.side }} />
        <span className="m-1.5 flex flex-1 flex-col justify-between rounded-md p-1.5 shadow-sm" style={{ background: s.swatch.card }}>
          <span className="h-2 w-7 rounded-sm" style={{ background: s.swatch.ink }} />
          <span className="h-1 w-full rounded-full" style={{ background: accent }} />
        </span>
      </span>
      <span className="mt-1.5 block px-0.5 text-xs font-semibold leading-tight text-foreground">{s.label}</span>
      {on && <span className="absolute right-2.5 top-2.5 inline-flex size-5 items-center justify-center rounded-full bg-foreground text-background"><Check className="size-3.5" strokeWidth={3} /></span>}
    </button>
  )
}

/** The Colors button and its sheet: accent, dark scheme, light scheme. Remembered on this device only, like light / dark. */
export function ColorPicker({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const value = useSyncExternalStore<string | null>(subscribe, read, () => null)
  const [light, dark, accent] = (value ?? COLOR_DEFAULTS).split('|')
  const accentColor = ACCENTS.find(a => a.key === accent)?.color ?? ACCENTS[0].color

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={cn('flex items-center justify-center gap-2 rounded-lg border border-sidebar-border px-2.5 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:bg-sidebar-accent hover:text-foreground', className)}>
        <Palette className="size-4 text-gold" />Colors
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center print:hidden sm:items-center" role="dialog" aria-modal="true" aria-label="Colors">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-foreground shadow-xl sm:max-w-xl sm:rounded-2xl sm:pb-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold uppercase tracking-wide">Colors</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rp-flat inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-5" /></button>
            </div>

            <p className="rp-label mb-1.5">Accent</p>
            <div role="radiogroup" aria-label="Accent" className="mb-4 flex flex-wrap gap-2">
              {ACCENTS.map(a => (
                <button key={a.key} type="button" role="radio" aria-checked={accent === a.key} onClick={() => choose(ACCENT_KEY, a.key)}
                  className={cn('rp-flat inline-flex items-center gap-2 rounded-full border py-1.5 pl-2 pr-3.5 text-sm font-semibold', accent === a.key ? 'border-foreground ring-2 ring-foreground' : 'border-border hover:border-muted-foreground')}>
                  <span aria-hidden className="size-5 rounded-full border border-black/20" style={{ background: a.color }} />{a.label}
                </button>
              ))}
            </div>

            <p className="rp-label mb-1.5">Dark</p>
            <div role="radiogroup" aria-label="Dark scheme" className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {DARK_SCHEMES.map(s => <SchemeTile key={s.key} s={s} on={dark === s.key} accent={accentColor} onPick={() => choose(SCHEME_DARK_KEY, s.key)} />)}
            </div>

            <p className="rp-label mb-1.5">Light</p>
            <div role="radiogroup" aria-label="Light scheme" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {LIGHT_SCHEMES.map(s => <SchemeTile key={s.key} s={s} on={light === s.key} accent={accentColor} onPick={() => choose(SCHEME_LIGHT_KEY, s.key)} />)}
            </div>

            <p className="mt-4 text-xs text-muted-foreground">The dark choice shows when the screen is dark, the light one when it is light. Remembered on this phone or computer only.</p>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
