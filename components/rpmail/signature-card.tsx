'use client'

import { useEffect, useState } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { api } from './rpmail-app'

const btn = (variant: 'outline' | 'ghost' = 'outline', size: 'sm' | 'xs' = 'sm') => buttonVariants({ variant, size })

// RPMail: the designed signature ("signature card") on screen. The card is shown only inside a locked frame (no
// scripts, nothing loaded, cut off from the page), the same way received mail is shown.

/** The card as it will look in the message. */
export function CardFrame({ html, title = 'Your signature' }: { html: string; title?: string }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:4px 2px;background:#fff;font-family:Arial,Helvetica,sans-serif}</style></head><body>${html}</body></html>`
  return <iframe title={title} sandbox="" srcDoc={doc} className="block h-[150px] w-full rounded-md border border-hairline bg-white" />
}

/** Load the card kept for this mailbox (null while loading, '' when there is none). */
export function useCard(mailbox: string | undefined, has: boolean | undefined): string | null {
  const [preview, setPreview] = useState<{ box: string; html: string } | null>(null)
  useEffect(() => {
    if (!mailbox || !has) return
    let live = true
    api<{ card: boolean; preview?: string }>('signature_card', undefined, { mailbox }).then(r => { if (live) setPreview({ box: mailbox, html: r.card ? r.preview ?? '' : '' }) }).catch(() => { if (live) setPreview({ box: mailbox, html: '' }) })
    return () => { live = false }
  }, [mailbox, has])
  if (!mailbox || !has) return ''
  return preview && preview.box === mailbox ? preview.html : null
}

/**
 * Settings for one mailbox: the designed signature, if any, and a place to paste one. Copying the signature from
 * Proton (Settings, Identity and addresses) or Gmail (Settings, Signature) and pasting it here keeps its logo, colours,
 * fonts and layout.
 */
export function CardSettings({ box, has, onChange, say, fail }: { box: { id: string; name: string }; has: boolean
  onChange: (has: boolean) => void; say: (t: string) => void; fail: (t: string) => void }) {
  const loaded = useCard(box.id, has)
  const [fresh, setFresh] = useState<string | null>(null)   // a card pasted just now (shown before the next reload)
  const [busy, setBusy] = useState(false)
  const preview = fresh ?? loaded
  const paste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain')
    if (!html.trim()) { fail('That paste had no formatting in it. Copy the signature from Proton or Gmail settings (select it all, then copy) and paste it here.'); return }
    setBusy(true)
    void api<{ preview: string }>('signature_card', { mailbox: box.id, html, text })
      .then(r => { setFresh(r.preview); onChange(true); say(`Designed signature for ${box.name} saved. It is added under what you write from this mailbox.`) })
      .catch(x => fail((x as Error).message)).finally(() => setBusy(false))
  }
  const remove = () => {
    setBusy(true)
    void api('signature_card_remove', { mailbox: box.id }).then(() => { setFresh(null); onChange(false); say(`Designed signature for ${box.name} removed. The plain signature is used again.`) })
      .catch(x => fail((x as Error).message)).finally(() => setBusy(false))
  }
  return (
    <div className="space-y-1.5">
      <p className="rp-label">Designed signature (logo and layout)</p>
      {has && preview === null && <p className="text-xs text-muted-foreground">Loading...</p>}
      {has && preview ? (<>
        <CardFrame html={preview} title={'Designed signature for ' + box.name} />
        <p className="text-xs text-muted-foreground">Added under what you write from this mailbox, in place of the plain signature. Each message has a tick to leave it off.</p>
        <button className={btn('outline', 'xs')} type="button" disabled={busy} onClick={remove}>Remove the designed signature</button>
      </>) : null}
      <div contentEditable suppressContentEditableWarning onPaste={paste} role="textbox" aria-label={'Paste a designed signature for ' + box.name}
        className="min-h-12 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary">
        {busy ? 'Saving...' : has ? 'To change it, paste a new one here.' : 'Copy your signature from Proton or Gmail settings and paste it here to keep its logo, colours and layout.'}
      </div>
    </div>
  )
}
