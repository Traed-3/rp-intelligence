'use client'

import { useState } from 'react'
import { SignaturePad } from '@/components/svc/signature-pad'
import { SitePicker } from '@/components/forms/site-picker'
import type { SiteHit } from '@/lib/site-survey'

/** Small pieces the newer field forms share (Twist-Lok survey, droptube installation). */
/** An input's look without a width, for the short number boxes at the end of a measurement row. */
export const box = 'rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-card disabled:bg-gray-50 disabled:text-gray-600'
export const inp = `w-full ${box}`
export const lbl = 'block text-xs font-medium text-gray-600 mb-1'

/** The gold dot with a measurement letter in it, the same mark the drawings use. */
export function DimDot({ letter, on }: { letter: string; on?: boolean }) {
  return <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white transition-transform ${on ? 'scale-110' : ''}`} style={{ width: '1.6rem', height: '1.6rem', fontSize: '0.8rem', background: 'var(--gold)' }}>{letter}</span>
}

/** Signature on the phone screen: the service-ticket pad; "Re-sign" clears it while the form is still open. */
export function FormSignature({ title, existing, signedLabel, locked, save }: { title: string; existing: string | null; signedLabel: string | null; locked: boolean; save: (dataUrl: string | null) => Promise<void> }) {
  return (
    <div className="space-y-2">
      <SignaturePad title={title} existingUrl={existing} signedLabel={signedLabel} disabled={locked}
        onSave={async url => { try { await save(url); return {} } catch (e) { return { error: e instanceof Error ? e.message : 'Could not save' } } }} />
      {existing && !locked && <button type="button" onClick={() => void save(null)} className="text-xs text-gray-500 underline">Re-sign</button>}
    </div>
  )
}

/** The "start one" box on a form's list page: find the site, then start. */
export function StartOnSite({ action, search, button, blankHint }: { action: (fd: FormData) => Promise<void>; search: (q: string) => Promise<SiteHit[]>; button: string; blankHint: string }) {
  const [site, setSite] = useState('')
  const [found, setFound] = useState<SiteHit | null>(null)
  const shown = found && found.site_number.toLowerCase() === site.trim().toLowerCase() ? found : null
  return (
    <form action={action} className="rp-card p-4 mb-5 flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[14rem]">
        <label className={lbl}>Find the site: store number, street, city or brand</label>
        <SitePicker name="site_number" value={site} onChange={setSite} onPick={h => { setSite(h.site_number); setFound(h) }} onExact={setFound} search={search}
          placeholder="40017, SU-13400, Patterson Ave, Berryville" className={inp} />
        <p className="text-xs mt-1 min-h-[1rem] text-gray-500">{shown ? <span className="text-emerald-700">{[shown.site_name, shown.address].filter(Boolean).join(' · ') || 'Site found'}</span> : site.trim() ? 'Not in the site list: it starts with this number and you type the store name.' : blankHint}</p>
      </div>
      <button className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 mb-5">{button}</button>
    </form>
  )
}
