'use client'

import { useState, useRef, useEffect, Fragment } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Sparkles, X, Send, FileText, RotateCcw, Paperclip, Image as ImageIcon, Loader2 } from 'lucide-react'
import { safeAppPath } from '@/lib/assistant/links'
import type { ChatCard } from '@/lib/assistant/types'
import { ChatCards, cleanCards } from './chat-cards'
import { IS_DEMO } from '@/lib/demo'
import { getMailOpen } from '@/lib/assistant/mail-context'
import { MAIL_SUGGESTIONS } from '@/lib/assistant/suggestions'
import { showInMain } from '@/lib/rpmail/window'
import { createClient } from '@/lib/supabase/client'
import { HR_BUCKET } from '@/lib/compliance'
import { ATTACH_ACCEPT, DEFAULT_ATTACH_TEXT, MAX_PER_MESSAGE, checkNewAttachment, cleanRefs, type AttachKind, type AttachRef } from '@/lib/assistant/attachments'

/**
 * `cards` = the buttons under an answer (a form to print, a message to send). `attachments` = files the person attached to
 * their message: REFERENCES only ({ id, name, kind, size }); the file itself waits in private storage
 * (lib/assistant/attachments.ts). The server only ever gets role + content + those references.
 */
type Msg = { role: 'user' | 'assistant'; content: string; cards?: ChatCard[]; attachments?: AttachRef[] }
/** A file being attached to the next message. */
type Pending = { key: string; name: string; kind: AttachKind; size: number; state: 'uploading' | 'ready' | 'error'; id?: string; error?: string }

const NAVY = 'var(--hero)'
const STORE_KEY = 'askrps:chat'
const KEEP = 40   // messages kept in this tab's memory

/** Read the saved chat for this tab. Only ever this person's own (a different login starts fresh). */
function loadSaved(userId: string): { open: boolean; messages: Msg[] } {
  try {
    const raw = sessionStorage.getItem(STORE_KEY)
    if (!raw) return { open: false, messages: [] }
    const v = JSON.parse(raw)
    if (v?.userId !== userId || !Array.isArray(v.messages)) return { open: false, messages: [] }
    const messages = v.messages.filter((m: any) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
      .map((m: any): Msg => {
        const cards = m.role === 'assistant' ? cleanCards(m.cards) : []
        const attachments = m.role === 'user' ? cleanRefs(m.attachments) : []
        return { role: m.role, content: m.content, ...(cards.length ? { cards } : {}), ...(attachments.length ? { attachments } : {}) }
      })
    return { open: !!v.open, messages }
  } catch { return { open: false, messages: [] } }
}

/** Page paths in an answer (`/construction/jobs/...`) become links into the app; anything else, plain text. */
function AnswerText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const parts = text.split(/(`[^`\n]{1,200}`)/g)
  return (
    <>
      {parts.map((part, i) => {
        const path = /^`[^`]+`$/.test(part) ? safeAppPath(part.slice(1, -1)) : null
        if (path) return <Link key={i} href={path} onClick={onNavigate} className="font-medium text-blue-600 underline underline-offset-2 break-all">{path}</Link>
        if (/^`[^`]+`$/.test(part)) return <code key={i} className="rounded bg-gray-100 px-1 text-[0.85em]">{part.slice(1, -1)}</code>
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

export function AskRps({ suggestions, userId, mail = false, attach = false }: { suggestions: string[]; userId: string
  /** RPMail is turned on for this person: on the RPMail pages the examples are about their mail. */
  mail?: boolean
  /** May attach documents for RP Assist to file into DQF & Certs (canFileDqf). The server checks again. */
  attach?: boolean }) {
  const pathname = usePathname()
  const onMail = pathname === '/mail' || pathname === '/rpmail'
  const examples = mail && onMail ? MAIL_SUGGESTIONS : suggestions
  // The mail window has no menu of its own: a link to another page opens in the main RP Intelligence window, so the
  // mail stays as it was left. (Buttons that open something in a new tab, and RPMail's own, are left alone.)
  const linkClick = (e: React.MouseEvent) => {
    if (pathname !== '/mail') return
    const a = (e.target as HTMLElement).closest?.('a')
    const href = a?.getAttribute('href') ?? ''
    if (!a || a.target === '_blank' || !href.startsWith('/') || href.startsWith('/mail')) return
    e.preventDefault(); showInMain(href)
  }
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [restored, setRestored] = useState(false)
  const [pending, setPending] = useState<Pending[]>([])
  const [dragging, setDragging] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dropped = useRef(new Set<string>())   // chips removed while their file was still uploading
  const uploading = pending.some(p => p.state === 'uploading')
  const ready = pending.filter(p => p.state === 'ready' && p.id)

  // Bring the chat back after moving to another page (same tab only).
  useEffect(() => {
    const saved = loadSaved(userId)
    setMessages(saved.messages)
    setOpen(saved.open)
    setRestored(true)
  }, [userId])

  useEffect(() => {
    if (!restored) return
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ userId, open, messages: messages.slice(-KEEP) })) } catch { /* private window: chat just isn't kept */ }
  }, [restored, userId, open, messages])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading, open])
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])

  /** Delete waiting files that will not be filed (remove button, New chat). Fire and forget: anything missed goes in a day. */
  const dropFiles = (ids: string[]) => {
    if (!ids.length) return
    fetch('/api/assistant/attachments', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }), keepalive: true }).catch(() => {})
  }

  /** Attach files to the next message: get a one-time ticket, then send each file straight to private storage. */
  async function addFiles(files: File[]) {
    if (!attach || !files.length) return
    const room = MAX_PER_MESSAGE - pending.filter(p => p.state !== 'error').length
    const take = files.slice(0, Math.max(0, room))
    const tooMany = files.length - take.length
    if (tooMany > 0) setPending(ps => [...ps, { key: `x${Date.now()}`, name: `${tooMany} more file${tooMany === 1 ? '' : 's'}`, kind: 'pdf', size: 0, state: 'error', error: `Up to ${MAX_PER_MESSAGE} files on one message.` }])
    await Promise.all(take.map(async (file, i) => {
      const key = `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`
      const name = file.name || `pasted picture.${(file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`
      const ok = checkNewAttachment({ name, type: file.type, size: file.size })
      if ('error' in ok) { setPending(ps => [...ps, { key, name, kind: 'pdf', size: file.size, state: 'error', error: ok.error }]); return }
      setPending(ps => [...ps, { key, name, kind: ok.kind, size: file.size, state: 'uploading' }])
      const set = (patch: Partial<Pending>) => setPending(ps => ps.map(p => (p.key === key ? { ...p, ...patch } : p)))
      try {
        const res = await fetch('/api/assistant/attachments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, type: file.type, size: file.size }) })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.path || !data.token) throw new Error(data.error || 'Could not attach that file.')
        const { error } = await createClient().storage.from(HR_BUCKET).uploadToSignedUrl(data.path, data.token, file, { contentType: file.type || undefined })
        if (error) { dropFiles([data.id]); throw new Error('The upload did not finish. Try again.') }
        if (dropped.current.has(key)) { dropFiles([data.id]); return }   // removed while it was uploading
        set({ state: 'ready', id: data.id, name: data.name || name })
      } catch (e) {
        set({ state: 'error', error: e instanceof Error ? e.message : 'Could not attach that file.' })
      }
    }))
  }

  const removePending = (p: Pending) => {
    if (p.id) dropFiles([p.id]); else dropped.current.add(p.key)
    setPending(ps => ps.filter(x => x.key !== p.key))
  }

  const newChat = () => {
    dropFiles([...messages.flatMap(m => m.attachments?.map(a => a.id) ?? []), ...pending.flatMap(p => (p.id ? [p.id] : []))])
    setMessages([]); setPending([])
  }

  async function send(text: string) {
    const refs: AttachRef[] = ready.map(p => ({ id: p.id!, name: p.name, kind: p.kind, size: p.size }))
    const t = text.trim() || (refs.length ? DEFAULT_ATTACH_TEXT : '')
    if (!t || loading || uploading) return
    const next: Msg[] = [...messages, { role: 'user', content: t, ...(refs.length ? { attachments: refs } : {}) }]
    setMessages(next)
    setInput('')
    setPending([])
    setLoading(true)
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // On RPMail, which mailbox and message are open goes along, so "this email" means the one on screen.
        body: JSON.stringify({ messages: next.map(({ role, content, attachments }) => ({ role, content, ...(attachments?.length ? { attachments } : {}) })), page: pathname, mail: getMailOpen() }),
      })
      const data = await res.json().catch(() => ({}))
      const cards = cleanCards(data.cards)
      setMessages([...next, { role: 'assistant', content: data.reply ?? data.error ?? 'Something went wrong.', ...(cards.length ? { cards } : {}) }])
    } catch {
      setMessages([...next, { role: 'assistant', content: 'Network error — please try again.' }])
    } finally {
      setLoading(false)
    }
  }

  async function getUpdateSinceLastSummary() {
    if (loading) return
    const next: Msg[] = [...messages, { role: 'user', content: 'Update since last summary' }]
    setMessages(next)
    setLoading(true)
    try {
      const res = await fetch('/api/daily-summary?dry_run=true')
      const data = await res.json().catch(() => ({}))
      setMessages([...next, { role: 'assistant', content: data.content ?? data.error ?? 'Could not generate an update.' }])
    } catch {
      setMessages([...next, { role: 'assistant', content: 'Network error — please try again.' }])
    } finally {
      setLoading(false)
    }
  }

  // A card under answer `mi` changed. When a message was sent, the "Sent to ..." line is also written into the answer,
  // so the next question carries it and RP Assist knows that message went out.
  const setCard = (mi: number, ci: number, card: ChatCard, note?: string) => setMessages(ms => ms.map((m, i) => i !== mi ? m
    : { ...m, content: note ? `${m.content}\n\n(${note})` : m.content, cards: (m.cards ?? []).map((c, j) => (j === ci ? card : c)) }))

  // On a phone the chat covers the page, so following a link closes it.
  const closeOnPhone = () => { if (typeof window !== 'undefined' && window.innerWidth < 768) setOpen(false) }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        // Rounded like the other main buttons (Trae, 11/25/26): navy at the edges, lighter toward the middle.
        className="rp-round-button rp-round-navy fixed bottom-20 md:bottom-5 right-4 z-40 inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all print:hidden"
      >
        <Sparkles className="w-4 h-4" /> RP Assist
      </button>
    )
  }

  return (
    <div onClickCapture={linkClick}
      onDragOver={(e) => { if (attach && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}
      onDrop={(e) => { if (!attach) return; e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)) }}
      className="rp-card fixed bottom-20 md:bottom-5 right-4 z-40 w-[min(92vw,400px)] h-[min(72vh,600px)] flex flex-col shadow-2xl overflow-hidden print:hidden">
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-blue-50/90 border-2 border-dashed border-blue-400 rounded-[inherit] text-sm font-semibold text-blue-700">
          Drop the PDF or picture to attach it
        </div>
      )}
      <div className="flex items-center justify-between px-4 py-3 text-white" style={{ background: NAVY }}>
        <div className="flex items-center gap-2 font-semibold"><Sparkles className="w-4 h-4" /> RP Assist</div>
        <div className="flex items-center gap-3">
          {messages.length > 0 && (
            <button onClick={newChat} disabled={loading} aria-label="New chat" title="New chat" className="disabled:opacity-50">
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button onClick={() => setOpen(false)} aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50">
        {IS_DEMO && <DemoIntro />}
        {!IS_DEMO && <button
          onClick={getUpdateSinceLastSummary}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors"
        >
          <FileText className="w-4 h-4" /> Update since last summary
        </button>}
        {!IS_DEMO && messages.length === 0 && (
          <div className="text-sm text-gray-500 space-y-2">
            <p>{mail && onMail
              ? 'I can check your email, tell you what is new or waiting on a reply, find a message, and write an email or a reply for you to send. Nothing goes out until you press Send. Try:'
              : `Ask me about anything in the app you can open: jobs, service calls, sites, parts, tickets, your plate, your hours, or how to do something. I can also get a form ready to print${mail ? ', check your email, or write an email or a reply for you to send' : ' or write an email for you to send'}.${attach ? ' Attach a DQF document or certification (the paperclip, paste or drag it here) and I will file it where it belongs once you say yes.' : ''} Try:`}</p>
            <ul className="space-y-1.5">
              {examples.map((s) => (
                <li key={s}>
                  <button onClick={() => send(s)} className="text-left text-blue-600 hover:underline">“{s}”</button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex flex-col items-start'}>
            <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card border border-gray-200 text-gray-800'}`}>
              {m.role === 'user' && m.attachments?.length ? (
                <span className="mb-1 flex flex-col gap-1">
                  {m.attachments.map(a => (
                    <span key={a.id} className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-1 text-xs">
                      {a.kind === 'image' ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{a.name}</span>
                    </span>
                  ))}
                </span>
              ) : null}
              {m.role === 'assistant' ? <AnswerText text={m.content} onNavigate={closeOnPhone} /> : m.content}
            </div>
            {m.role === 'assistant' && m.cards?.length ? (
              <ChatCards cards={m.cards} onChange={(ci, c) => setCard(i, ci, c)} onSent={(ci, c, note) => setCard(i, ci, c, note)} onNavigate={closeOnPhone} />
            ) : null}
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rp-card px-3 py-2 text-sm text-gray-400">Looking that up…</div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {pending.length > 0 && (
        <div className="flex flex-col gap-1 px-2 pt-2 border-t border-gray-100 bg-card">
          {pending.map(p => (
            <div key={p.key} className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-xs ${p.state === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-gray-200 bg-gray-50 text-gray-700'}`}>
              {p.state === 'uploading' ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" /> : p.kind === 'image' ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                {p.state === 'error' && <span className="block">{p.error}</span>}
                {p.state === 'uploading' && <span className="block text-gray-400">Attaching…</span>}
              </span>
              <button type="button" onClick={() => removePending(p)} aria-label={`Remove ${p.name}`} className="shrink-0 p-0.5 text-gray-400 hover:text-gray-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); send(input) }} className={`flex items-center gap-2 p-2 bg-card ${pending.length ? '' : 'border-t border-gray-100'}`}>
        {attach && (
          <>
            <input ref={fileRef} type="file" accept={ATTACH_ACCEPT} multiple className="hidden"
              onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={loading}
              aria-label="Attach a document" title="Attach a PDF or picture to file into DQF & Certs"
              className="p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 disabled:opacity-40">
              <Paperclip className="w-4 h-4" />
            </button>
          </>
        )}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData?.files ?? [])
            if (attach && files.length) { e.preventDefault(); addFiles(files) }
          }}
          maxLength={4000}
          placeholder={attach ? 'Ask, or attach a document…' : 'Ask or tell me to do something…'}
          className="flex-1 min-w-0 px-3 py-2 text-base md:text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button type="submit" disabled={loading || uploading || (!input.trim() && !ready.length)} className="p-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-40" aria-label="Send">
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}

/** Public demo only: the assistant is switched off there (no AI key), so opening it explains what it is. */
function DemoIntro() {
  const does = [
    'Answers questions about anything you can open: jobs, service calls, sites, trucks, repair tickets, parts, driver files, your to-do list.',
    'Knows which page you are on, so "what is left on this job?" just works.',
    'Adds up hours: "what were my hours last week?", or everyone\u2019s for payroll.',
    'Gets a form or a new-hire packet ready to print.',
    'Checks your email: what is new, what is waiting on a reply, and finds a message.',
    'Writes an email or a reply for you and waits for you to press Send.',
    'Explains how to do something in the app, step by step.',
    'Only shows each person what their login is allowed to see. A technician never gets pricing or HR records.',
  ]
  const could = [
    'Add to-dos, job notes and daily updates by voice from the truck.',
    'Draft a quote from a scope of work and your own price list.',
    'Text a customer an arrival time, or chase an overdue invoice.',
    'Reorder parts when stock runs low.',
    'Read incoming paperwork and file it on the right job.',
    'Anything else your business repeats every day.',
  ]
  const li = 'flex gap-2'
  const dot = <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-gray-800 space-y-3">
      <p className="font-semibold">RP Assist is the built-in AI assistant. It is switched off in this public demo.</p>
      <div>
        <p className="font-semibold text-gray-900">What it does in the real app</p>
        <ul className="mt-1.5 space-y-1.5">{does.map(t => <li key={t} className={li}>{dot}<span>{t}</span></li>)}</ul>
      </div>
      <div>
        <p className="font-semibold text-gray-900">What it could be programmed to do for you</p>
        <ul className="mt-1.5 space-y-1.5">{could.map(t => <li key={t} className={li}>{dot}<span>{t}</span></li>)}</ul>
      </div>
      <p className="text-gray-600">It never sends, prints or changes anything by itself: it sets it up and you press the button.</p>
      <a href="https://prestigesitestudio.com" target="_blank" rel="noopener noreferrer" className="inline-block font-semibold text-blue-700 underline">Want one for your business? PrestigeSite Studio</a>
    </div>
  )
}
