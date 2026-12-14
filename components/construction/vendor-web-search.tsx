'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from 'react'
import { Globe, Loader2, Phone, MapPin, Mail, ExternalLink, Check, RotateCw } from 'lucide-react'
import { saveWebVendor } from '@/app/(app)/construction/vendors/lookup/actions'
import { vendorOf, type WebSearchResult, type WebVendorHit } from '@/lib/vendor-web-search'
import type { AreaType } from '@/lib/vendor-area'
import { cn } from '@/lib/utils'

/**
 * "Search the web" on Vendors by Area (Trae, 12/14/26). Shown once the place is found; drawn big when nothing on file
 * is close. Each press is a paid web search, so the results are kept for this tab (sessionStorage) and only a person's
 * own press runs another. Saving a result is for people who can edit vendors.
 */

type Saved = Record<string, string>   // result key -> con_vendors id
type Kept = { result: WebSearchResult; saved: Saved }

const keyOf = (v: WebVendorHit) => `${v.name}|${v.city}`.toLowerCase()
const store = (type: AreaType, q: string) => `vendor-web:${type}:${q.trim().toLowerCase()}`
const mi = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n).toString())
const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, '') } catch { return url } }

// Kept results live in sessionStorage (with a copy in memory for private windows), read through useSyncExternalStore.
const memory = new Map<string, string>()
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const readKept = (key: string) => { if (memory.has(key)) return memory.get(key)!; try { return sessionStorage.getItem(key) } catch { return null } }
function writeKept(key: string, k: Kept) {
  const raw = JSON.stringify(k)
  memory.set(key, raw)
  try { sessionStorage.setItem(key, raw) } catch { /* full or private mode: the memory copy still shows it */ }
  listeners.forEach(fn => fn())
}

export function VendorWebSearch({ type, q, noun, canSave, prominent }: { type: AreaType; q: string; noun: string; canSave: boolean; prominent: boolean }) {
  const key = store(type, q)
  const raw = useSyncExternalStore(subscribe, () => readKept(key), () => null)
  const kept = useMemo(() => { try { return raw ? JSON.parse(raw) as Kept : null } catch { return null } }, [raw])
  const keep = (k: Kept) => writeKept(key, k)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [secs, setSecs] = useState(0)

  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [busy])

  async function run() {
    setSecs(0)
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/construction/vendors/web-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, type }),
      })
      const j = await res.json().catch(() => ({ error: 'The web search could not finish. Try again.' }))
      if (!res.ok || j.error) setError(j.error ?? 'The web search could not finish. Try again.')
      else keep({ result: j as WebSearchResult, saved: kept?.saved ?? {} })
    } catch {
      setError('Could not reach RP Intelligence. Check the connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const result = kept?.result
  return (
    <section className={cn(prominent ? 'mb-6' : 'mb-20', prominent && !result && 'rp-card px-4 py-4 border-l-4 border-amber-brand')}>
      {!result && (
        <div className={cn('flex flex-wrap items-center gap-3', !prominent && 'border-t border-gray-200 pt-4')}>
          <div className="flex-1 min-w-[14rem]">
            <p className={cn('font-semibold text-gray-900', prominent ? 'text-base' : 'text-sm')}>
              {prominent ? `Nobody close on file? Search the web for ${noun} vendors near here.` : `Need more? Search the web for ${noun} vendors near here.`}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">Finds plants, yards and the people to call. Takes about a minute. Check the details when you call.</p>
          </div>
          <button
            type="button" onClick={run} disabled={busy}
            className={cn('inline-flex items-center gap-2 rounded-2xl px-4 py-2 font-semibold disabled:opacity-70',
              prominent ? 'bg-primary text-primary-foreground text-base' : 'bg-card text-gray-800 border border-gray-300 text-sm')}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            {busy ? `Searching the web… ${secs}s` : 'Search the web'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      {result && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="rp-card-title mb-0.5 inline-flex items-center gap-2"><Globe className="w-5 h-5 text-gold" />Found on the web</h2>
              <p className="text-xs text-gray-500">Near {result.place}. Not on file yet unless marked. Miles are straight-line.</p>
            </div>
            <button type="button" onClick={run} disabled={busy} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
              {busy ? `Searching… ${secs}s` : 'Search again'}
            </button>
          </div>
          {result.note && <p className="mt-2 text-sm text-gray-700">{result.note}</p>}
          {result.vendors.length === 0 && <p className="mt-3 text-sm text-gray-600">Nothing turned up online near here. Try a bigger town nearby.</p>}
          <ul className="space-y-2 mt-3">
            {result.vendors.map(v => (
              <WebVendorCard
                key={keyOf(v)} v={v} type={type} place={result.place} canSave={canSave}
                savedId={kept?.saved[keyOf(v)] ?? null}
                onSaved={id => keep({ result, saved: { ...(kept?.saved ?? {}), [keyOf(v)]: id } })}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function WebVendorCard({ v, type, place, canSave, savedId, onSaved }: {
  v: WebVendorHit; type: AreaType; place: string; canSave: boolean; savedId: string | null; onSaved: (id: string) => void
}) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const plant = [v.address, [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', ')
  const onFileHere = v.onFile?.samePlace ? v.onFile : null
  const fileId = savedId ?? onFileHere?.id ?? null

  const save = () => start(async () => {
    setErr(null)
    const r = await saveWebVendor(type, vendorOf(v), place)
    if (r.ok) onSaved(r.id)
    else setErr(r.error)
  })

  return (
    <li className="rp-card px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
          <span className="text-lg font-bold text-gray-900">{v.name}</span>
          {v.subtype && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">{v.subtype}</span>}
          {fileId && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">{savedId && !onFileHere ? 'Saved' : 'On file'}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {v.miles != null && <span className="font-semibold text-gray-900 tabular-nums">{mi(v.miles)} mi <span className="font-normal text-gray-500">away</span></span>}
          {fileId
            ? <Link href={`/construction/vendors/${fileId}`} className="text-blue-600 hover:text-blue-800">Open in Vendors →</Link>
            : canSave && (
              <button type="button" onClick={save} disabled={pending} className="inline-flex items-center gap-1.5 rounded-2xl bg-primary text-primary-foreground px-3 py-1.5 text-sm font-semibold disabled:opacity-70">
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {pending ? 'Saving…' : 'Save to vendors'}
              </button>
            )}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {v.phone && (
          <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-900">
            <Phone className="w-4 h-4 shrink-0" />{v.phone}
          </a>
        )}
        {plant && (
          <a href={`https://maps.apple.com/?q=${encodeURIComponent(`${v.name}, ${plant}`)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700">
            <MapPin className="w-4 h-4 text-gray-400 shrink-0" />{plant}
          </a>
        )}
        {v.email && <a href={`mailto:${v.email}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700"><Mail className="w-4 h-4 text-gray-400 shrink-0" />{v.email}</a>}
        {v.website && <a href={v.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-gray-700 hover:text-blue-700"><ExternalLink className="w-4 h-4 text-gray-400 shrink-0" />{hostOf(v.website)}</a>}
      </div>

      {v.services && <p className="mt-1 text-sm text-gray-600">{v.services}</p>}

      {v.contacts.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm">
          {v.contacts.map((c, i) => (
            <li key={i} className="flex flex-wrap gap-x-3 gap-y-0.5">
              <span className="font-semibold text-gray-900">{c.name}</span>
              {c.title && <span className="text-gray-500">{c.title}</span>}
              {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="text-blue-700 hover:text-blue-900 tabular-nums">{c.phone}</a>}
              {c.email && <a href={`mailto:${c.email}`} className="text-gray-700 hover:text-blue-700">{c.email}</a>}
            </li>
          ))}
        </ul>
      )}

      {v.onFile && !v.onFile.samePlace && !savedId && (
        <p className="mt-2 text-xs text-gray-500">
          <Link href={`/construction/vendors/${v.onFile.id}`} className="text-blue-600 hover:text-blue-800">{v.onFile.name}</Link> is on file at another location.
        </p>
      )}
      {v.source && <p className="mt-1 text-xs text-gray-400">Source: {v.source}</p>}
      {err && <p className="mt-1 text-sm text-danger">{err}</p>}
    </li>
  )
}
