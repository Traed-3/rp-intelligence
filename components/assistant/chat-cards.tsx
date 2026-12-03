'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Printer, ExternalLink, Send, Mail, Check, MailOpen } from 'lucide-react'
import { safeCardHref } from '@/lib/assistant/links'
import { cleanCards } from '@/lib/assistant/cards'
import type { ChatCard } from '@/lib/assistant/types'
import { askMail, mailOnScreen, openParam } from '@/lib/assistant/mail-context'

// The buttons RP Assist puts under an answer. RP Assist never prints or sends by itself: these are for the person to press.
//   open  = a form or page. Print brings up the print window; Open shows it in a new tab.
//   email = a message written out, with Send. Send asks once more, then goes through RPMail's own send, so RPMail's
//           rules (which mailbox, pricing, the company's blocked words) are checked again on the server. Save draft
//           puts it in the mailbox's Drafts instead. A reply (card.reply) answers a message already in the mailbox.
//   mail  = a message already in a mailbox. Open shows it in RPMail.

type OpenCard = Extract<ChatCard, { kind: 'open' }>
type EmailCard = Extract<ChatCard, { kind: 'email' }>
type MailCard = Extract<ChatCard, { kind: 'mail' }>

const btn = 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50'
const solid = `${btn} bg-primary text-primary-foreground hover:opacity-90`
const plain = `${btn} border border-gray-300 bg-card text-gray-700 hover:bg-gray-50`

/** Fetch the PDF and bring up the browser's print window on it, without leaving the page. */
async function printPdf(href: string) {
  const res = await fetch(href)
  if (!res.ok) throw new Error(res.status === 403 ? 'That form is not part of your login.' : 'That form could not be loaded.')
  const data = await res.blob()
  const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
  const frame = document.createElement('iframe')
  // Not display:none (some browsers will not print a hidden frame): a zero-size frame in the corner.
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  await new Promise<void>((done, fail) => {
    frame.onload = () => setTimeout(() => {
      try { frame.contentWindow!.focus(); frame.contentWindow!.print(); done() } catch (e) { fail(e) }
    }, 400)
    frame.onerror = () => fail(new Error('load'))
    frame.src = url
    document.body.appendChild(frame)
  })
  // The print window reads the file while it is open: leave it in place for a good while, then tidy up.
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 10 * 60_000)
}

function OpenRow({ card }: { card: OpenCard }) {
  const href = safeCardHref(card.href)
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  if (!href) return null
  const isFile = href.startsWith('/api/')
  async function print() {
    // A phone has no print window to bring up over the page: open the file and print from the share menu.
    if (window.matchMedia?.('(pointer: coarse)').matches) { window.open(href!, '_blank', 'noopener'); return }
    setBusy(true); setMsg('')
    try { await printPdf(href!) } catch (e) {
      setMsg(e instanceof Error && /login|loaded/.test(e.message) ? e.message : 'Could not bring up the print window here. Press Open, then print from there.')
    } finally { setBusy(false) }
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-card px-3 py-2">
      <div className="text-sm font-medium text-gray-800">{card.label}</div>
      {card.note && <div className="text-xs text-gray-500">{card.note}</div>}
      <div className="mt-2 flex flex-wrap gap-2">
        {card.print && <button type="button" onClick={print} disabled={busy} className={solid}><Printer className="w-3.5 h-3.5" /> {busy ? 'Getting it ready…' : 'Print'}</button>}
        <a href={href} target={isFile ? '_blank' : undefined} rel="noopener" className={card.print ? plain : solid}><ExternalLink className="w-3.5 h-3.5" /> Open</a>
      </div>
      {msg && <p className="mt-1.5 text-xs text-red-600">{msg}</p>}
    </div>
  )
}

function EmailBox({ card, onChange, onSent, onNavigate }: { card: EmailCard; onChange: (c: EmailCard) => void; onSent: (c: EmailCard, note: string) => void; onNavigate: () => void }) {
  const router = useRouter()
  const [body, setBody] = useState(card.body)
  const [stage, setStage] = useState<'idle' | 'confirm' | 'sending' | 'saving'>('idle')
  const [err, setErr] = useState('')

  if (card.sent) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
        <div className="flex items-center gap-1.5 font-semibold"><Check className="w-4 h-4" /> {card.sent}</div>
        <div className="mt-0.5 text-xs text-green-700 truncate">{card.subject}</div>
      </div>
    )
  }

  // What RPMail's send takes. A reply names the message it answers; RPMail quotes it and keeps the conversation.
  const message = () => ({ mailbox: card.mailbox, to: card.to, cc: card.cc, subject: card.subject, body, card: card.card,
    ...(card.reply ? { mode: 'reply', id: card.reply } : { mode: 'new' }) })

  /** Keep it in the mailbox's Drafts (in Gmail and in RPMail), to finish or send later. Nothing goes out. */
  async function saveDraft() {
    setStage('saving'); setErr('')
    try {
      const res = await fetch('/api/rpmail/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...message(), draft: true }) })
      const data = await res.json().catch(() => ({})) as { from?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'It was not saved. Try again.')
      const note = `Saved to Drafts in ${data.from ?? card.from}. Not sent.`
      onSent({ ...card, body, sent: note }, note)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'It was not saved. Try again.')
      setStage('idle')
    }
  }

  async function send() {
    setStage('sending'); setErr('')
    try {
      const res = await fetch('/api/rpmail/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // confirmed: true is only ever set here, after the person pressed Send and then "Send now".
        body: JSON.stringify({ ...message(), confirmed: true }),
      })
      const data = await res.json().catch(() => ({})) as { to?: string; from?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'It did not send. Try again.')
      const note = `Sent to ${data.to ?? card.to} from ${data.from ?? card.from}.`
      onSent({ ...card, body, sent: note }, note)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'It did not send. Try again.')
      setStage('idle')
    }
  }

  /** Hand the message to RPMail's own message box (attachments, formatting, schedule). Never over an unsent one. */
  function editInRpmail() {
    const key = `rpmail:draft:new:${card.mailbox}:new`
    try {
      if (localStorage.getItem(key)) { setErr('RPMail already has an unsent new message for this mailbox. Finish or discard that one first, or send this one from here.'); return }
      localStorage.setItem(key, JSON.stringify({ to: card.to, cc: card.cc, subject: card.subject, body, from: card.mailbox, files: [], card: card.card, at: Date.now() }))
    } catch { setErr('This browser would not hand the message to RPMail. Send it from here instead.'); return }
    onNavigate()
    // RPMail already on screen (its page or the mail window): it opens the message box itself, nothing reloads.
    if (mailOnScreen()) askMail({ do: 'compose', mailbox: card.mailbox })
    else router.push(`/rpmail?compose=${card.mailbox}`)
  }

  const row = 'flex gap-2 text-xs'
  const lab = 'w-12 shrink-0 text-gray-500'
  return (
    <div className="rounded-xl border border-blue-200 bg-card overflow-hidden">
      <div className="flex items-center gap-1.5 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800"><Mail className="w-3.5 h-3.5" /> {card.reply ? 'Reply' : 'Email'}, not sent yet</div>
      <div className="px-3 py-2 space-y-1">
        <div className={row}><span className={lab}>From</span><span className="break-all text-gray-800">{card.from}</span></div>
        <div className={row}><span className={lab}>To</span><span className="break-all text-gray-800">{card.to}</span></div>
        {card.cc && <div className={row}><span className={lab}>Cc</span><span className="break-all text-gray-800">{card.cc}</span></div>}
        <div className={row}><span className={lab}>Subject</span><span className="font-medium text-gray-800">{card.subject || '(no subject)'}</span></div>
        <textarea
          value={body} onChange={e => setBody(e.target.value)} onBlur={() => body !== card.body && onChange({ ...card, body })}
          disabled={stage !== 'idle'} rows={Math.min(12, Math.max(4, body.split('\n').length + 1))} maxLength={20_000} aria-label="Message"
          className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-base md:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {card.caution && <p className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-900">Written after reading your mail. Check who it goes to and what it says before you send it.</p>}
        {(card.card || card.reply) && <p className="text-xs text-gray-500">{[card.card ? 'Your signature is added when it goes out.' : '', card.reply ? 'The message you are answering is quoted underneath.' : ''].filter(Boolean).join(' ')}</p>}
        {stage === 'idle' || stage === 'saving' ? (
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => { setErr(''); setStage('confirm') }} disabled={!body.trim() || stage === 'saving'} className={solid}><Send className="w-3.5 h-3.5" /> Send</button>
            <button type="button" onClick={saveDraft} disabled={!body.trim() || stage === 'saving'} className={plain}>{stage === 'saving' ? 'Saving…' : 'Save draft'}</button>
            {!card.reply && <button type="button" onClick={editInRpmail} disabled={stage === 'saving'} className={plain}>Edit in RPMail</button>}
          </div>
        ) : (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-2 py-1.5 space-y-1.5">
            <p className="text-xs text-amber-900">Send this to <b className="break-all">{card.to}</b>{card.cc ? <> (cc <span className="break-all">{card.cc}</span>)</> : null} from <b className="break-all">{card.from}</b>?</p>
            <div className="flex gap-2">
              <button type="button" onClick={send} disabled={stage === 'sending'} className={solid}>{stage === 'sending' ? 'Sending…' : 'Send now'}</button>
              <button type="button" onClick={() => setStage('idle')} disabled={stage === 'sending'} className={plain}>Cancel</button>
            </div>
          </div>
        )}
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </div>
  )
}

/** A message in one of the person's mailboxes: Open shows it in RPMail (the one on screen, or the RPMail page). */
function MailRow({ card, onNavigate }: { card: MailCard; onNavigate: () => void }) {
  const router = useRouter()
  function open() {
    onNavigate()
    if (mailOnScreen()) askMail({ do: 'open', mailbox: card.mailbox, id: card.id })
    else router.push(`/rpmail?open=${openParam(card.mailbox, card.id)}`)
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-card px-3 py-2">
      <div className="text-sm font-medium text-gray-800 break-words">{card.label}</div>
      {card.note && <div className="text-xs text-gray-500">{card.note}</div>}
      <div className="mt-2"><button type="button" onClick={open} className={plain}><MailOpen className="w-3.5 h-3.5" /> Open in RPMail</button></div>
    </div>
  )
}

export { cleanCards }

export function ChatCards({ cards, onChange, onSent, onNavigate }: {
  cards: ChatCard[]
  /** A card changed (the person edited the message). */
  onChange: (index: number, card: ChatCard) => void
  /** A message went out: `note` is the line to keep in the chat ("Sent to ... from ..."). */
  onSent: (index: number, card: ChatCard, note: string) => void
  onNavigate: () => void
}) {
  if (!cards.length) return null
  return (
    <div className="mt-2 space-y-2 w-full">
      {cards.map((c, i) => c.kind === 'open' ? <OpenRow key={i} card={c} />
        : c.kind === 'mail' ? <MailRow key={i} card={c} onNavigate={onNavigate} />
        : <EmailBox key={`${i}:${c.subject}:${c.to}`} card={c} onChange={n => onChange(i, n)} onSent={(n, note) => onSent(i, n, note)} onNavigate={onNavigate} />)}
    </div>
  )
}
