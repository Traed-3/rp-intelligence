// RPMail: pure helpers for reading mail headers and sorting what a message is about. No server-only imports.

export const PRICE_RE = /\$\s?\d|\b(quote[ds]?|invoice[ds]?|pricing|price[ds]?|markup|estimate)\b/i
export const ADDR_RE = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/
export const CTRL_RE = /[\x00-\x1f\x7f]/
const WAIT_RE = /\?|please (advise|confirm|let|send|call)|let (me|us) know|can you|could you|waiting (on|for)|need(s|ed)? (you|this|an answer|a response)|asap|get back to/i
export const AUTO_RE = /no-?reply|do-?not-?reply|notifications?@|automation@|mailer|newsletter|exactix@|smartsheet/i
const QUOTE_RE = /\nOn .{0,90}wrote:|\n>|\nFrom: |-----Original|\n_{5,}/
const DEADLINE_RE = /\b(deadline|due (by|on|date)|no later than|expires? (on|in)|by end of (day|week)|by (monday|tuesday|wednesday|thursday|friday)|bid due|must be (received|submitted|completed) by)\b/i

export type Addr = { name: string; addr: string }

/** Split a header such as `"Smith, Jo" <jo@x.com>, bob@y.com` into names and addresses. */
export function parseAddrs(value: string | undefined | null): Addr[] {
  const out: Addr[] = []
  if (!value) return out
  let cur = '', inQ = false, depth = 0
  const parts: string[] = []
  for (const ch of value) {
    if (ch === '"') inQ = !inQ
    else if (ch === '<' && !inQ) depth++
    else if (ch === '>' && !inQ) depth = Math.max(0, depth - 1)
    if ((ch === ',' || ch === ';') && !inQ && depth === 0) { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur)
  for (const raw of parts) {
    const p = raw.trim()
    if (!p) continue
    const m = p.match(/^(.*)<([^<>]+)>\s*$/)
    const addr = (m ? m[2] : p).trim().toLowerCase()
    if (!ADDR_RE.test(addr)) continue
    const name = m ? decodeWords(m[1].trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')) : ''
    out.push({ name, addr })
  }
  return out
}

/** Decode =?utf-8?B?...?= style header words. Gmail usually hands headers over already decoded; this covers the rest. */
export function decodeWords(s: string): string {
  return s.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=(\s+(?==\?))?/g, (_all, cs: string, enc: string, text: string) => {
    try {
      const bytes = enc.toLowerCase() === 'b'
        ? Buffer.from(text, 'base64')
        : Buffer.from(text.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_x, h: string) => String.fromCharCode(parseInt(h, 16))), 'latin1')
      return new TextDecoder(cs.toLowerCase() === 'utf8' ? 'utf-8' : cs).decode(bytes)
    } catch { return text }
  })
}

// Received mail is read with the two functions below, and anyone can send mail. They are written as single passes on
// purpose: a pattern such as /<(script)\b[\s\S]*?<\/\1>/ or /<[^>]+>/ starts its search again at every "<", so mail
// built from tens of thousands of unclosed tags took a minute of server time, in the reader and in the background check.

const CLOSERS = new Map<string, RegExp>()
/**
 * `html` without whole blocks of the named kinds (`names` is a pattern such as "script|style"): opening tag, what is
 * inside, closing tag. `put` goes in place of each. A block that is never closed is left alone, opening tag and all.
 */
export function dropBlocks(html: string, names: string, put = ''): string {
  const open = new RegExp(`<(${names})\\b`, 'gi')
  const neverCloses = new Set<string>()        // a kind with no closing tag ahead: looked for once, not once per opening tag
  let out = '', i = 0
  for (;;) {
    open.lastIndex = i
    const m = open.exec(html)
    if (!m) return out + html.slice(i)
    const name = m[1].toLowerCase(), after = open.lastIndex
    let end = -1
    if (!neverCloses.has(name)) {
      let close = CLOSERS.get(name)
      if (!close) CLOSERS.set(name, close = new RegExp(`</${name}\\s*>`, 'gi'))
      close.lastIndex = after
      const c = close.exec(html)
      if (c) end = c.index + c[0].length; else neverCloses.add(name)
    }
    out += end < 0 ? html.slice(i, after) : html.slice(i, m.index) + put
    i = end < 0 ? after : end
  }
}

const LINE_END = /^<(?:br\s*\/?|\/p|\/div|\/tr|\/li|\/h\d)>$/i

export function htmlToText(h: string): string {
  const src = dropBlocks(h, 'script|style|head', ' ')
  // Every tag becomes a space, or a line break where a line ends. A "<" with no ">" after it is not a tag: it stays as it is.
  let t = '', i = 0
  for (;;) {
    const lt = src.indexOf('<', i)
    if (lt < 0) { t += src.slice(i); break }
    const gt = src.indexOf('>', lt + 1)
    if (gt < 0) { t += src.slice(i); break }
    if (gt === lt + 1) { t += src.slice(i, gt + 1); i = gt + 1; continue }      // "<>" holds nothing
    t += src.slice(i, lt) + (gt - lt < 40 && LINE_END.test(src.slice(lt, gt + 1)) ? '\n' : ' ')
    i = gt + 1
  }
  t = t.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&#(\d+);/g, (_m, n: string) => { try { return String.fromCodePoint(+n) } catch { return ' ' } })
  return t.replace(/[ \t ]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim()
}

/** The part of a message its sender wrote, without the quoted mail underneath. */
export function topOf(text: string, max = 900): string {
  return ('\n' + (text || '').slice(0, max * 2)).split(QUOTE_RE)[0].replace(/<?https?:\/\/\S+/g, ' ').slice(0, max)
}

export const asksForSomething = (top: string) => WAIT_RE.test(top) && !/reacted via Gmail/i.test(top)

export function deadlineHint(subject: string, top: string): string | null {
  const text = `${subject} \n${top}`
  const m = DEADLINE_RE.exec(text)
  if (!m) return null
  return text.slice(Math.max(0, m.index - 50), m.index + m[0].length + 70).replace(/\s+/g, ' ').trim().slice(0, 160)
}

/** Subject without Re: / Fwd: / [External], lower case: two mails with the same key are the same conversation. */
export function subjectKey(s: string | null | undefined): string {
  let t = (s || '').toLowerCase().replace(/\[external\]/g, ' ').trim()
  t = t.replace(/^(\s*(re|fwd?|fw)\s*:\s*)+/, '')
  return t.replace(/\s+/g, ' ').trim()
}

/** Site number a message is about: SU-1234, a known 5-digit store number, or "Sheetz 259". */
export function findSite(subject: string, top: string, known: Set<string>): string | null {
  for (const [text, strict] of [[subject, false], [top.slice(0, 1500), true]] as const) {
    let m = /\bSU[- ]?(\d{3,5}[A-C]?)\b/i.exec(text)
    if (m) return 'SU-' + m[1].toUpperCase()
    for (const n of text.match(/(?<![\d$.,/-])\d{5}(?![\d.,/-])/g) ?? []) if (known.has(n)) return n
    m = /\b(Sheetz|Wawa|Global|CPG)\s*#?\s*(\d{2,5})\b/i.exec(text)
    if (m) return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2]
    if (!strict) {
      m = /(?:store|site|7-?eleven|7-?11|sei)\s*#?\s*(\d{5})\b/i.exec(text)
      if (m) return m[1]
    }
  }
  return null
}

export function findPo(text: string): string | null {
  const m = /\bP\.?O\.?\s*(?:#|number|no\.?)?\s*:?\s*(\d{4,6})\b/i.exec(text)
  return m ? m[1] : null
}

/** Newsletters, receipts from machines and other mail nobody is waiting on an answer to. */
export function isBulk(headers: Record<string, string>, fromAddr: string): boolean {
  const h = (k: string) => headers[k] ?? ''
  return !!(h('list-unsubscribe') || h('list-id') || ['bulk', 'list', 'junk'].includes(h('precedence').toLowerCase())
    || (h('auto-submitted') || 'no').toLowerCase() !== 'no' || AUTO_RE.test(fromAddr))
}

export const splitAddrList = (s: string | null | undefined) => (s || '').split(/[,;]/).map(a => a.trim()).filter(Boolean)

/** The name each provider's receiving servers put at the start of the Authentication-Results header they add (checked on
 *  real mail 12/4/26: Gmail and Google Workspace "mx.google.com", Proton "mail.protonmail.ch"). */
export const AUTH_SERVERS = { gmail: ['mx.google.com'], proton: ['mail.protonmail.ch'] } as const

/** A domain name: two or more labels of letters, digits and inner hyphens, at most 253 characters. */
function asDomain(v: string): string {
  const d = v.replace(/^[^@]*@/, '').toLowerCase()
  if (!d || d.length > 253) return ''
  const labels = d.split('.')
  return labels.length >= 2 && labels.every(l => /^[a-z0-9-]{1,63}$/.test(l) && !l.startsWith('-') && !l.endsWith('-')) ? d : ''
}

/** Authentication-Results split the way RFC 8601 reads it: parts at each ";", words at spaces, "quoted strings" kept whole
 *  (even with ";" or spaces inside), (comments) dropped, nested ones too. Null when a quote or comment never closes. One pass. */
function authParts(s: string): string[][] | null {
  const parts: string[][] = [[]]
  let tok = '', depth = 0, quoted = false
  const push = () => { if (tok) { parts[parts.length - 1].push(tok); tok = '' } }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) { if (c === '\\' && i + 1 < s.length) tok += s[++i]; else if (c === '"') quoted = false; else tok += c; continue }
    if (depth) { if (c === '\\') i++; else if (c === '(') depth++; else if (c === ')') depth--; continue }
    if (c === '"') quoted = true
    else if (c === '(') { push(); depth = 1 }
    else if (c === ';') { push(); parts.push([]) }
    else if (c === ' ' || c === '\t' || c === '\r' || c === '\n') push()
    else tok += c
  }
  if (quoted || depth) return null
  push()
  return parts
}

/**
 * Did the mail server that received this message confirm it really comes from the domain in its From address? Anyone can
 * type any From address, so "Always show pictures from <sender>" (12/4/26) only acts on mail that passed this check; a
 * forged message from a trusted address keeps its pictures hidden.
 *
 * `results` is the TOPMOST Authentication-Results header only (Gmail or Proton adds it on arrival above everything the
 * sender wrote), and it counts only when it names one of `servers`, the mailbox's own provider: a header the sender wrote
 * in, on mail the provider added none to, does not. Then yes when DMARC passed with header.from exactly the From domain,
 * or DKIM (header.d / header.i) or SPF (smtp.mailfrom) passed for the From domain, a domain inside it, or the domain it is
 * inside. Every value must be a plain domain name. Anything else, a broken header, or none at all, is no.
 */
export function senderConfirmed(results: string | null | undefined, fromAddr: string, servers: readonly string[]): boolean {
  const from = fromAddr.includes('@') ? asDomain(fromAddr.trim().replace(/>$/, '')) : ''
  if (!results || !from) return false
  const parts = authParts(results.slice(0, 6000))
  if (!parts || !servers.includes((parts[0][0] ?? '').toLowerCase())) return false
  const aligned = (v: string) => { const d = asDomain(v); return !!d && (d === from || from.endsWith('.' + d) || d.endsWith('.' + from)) }
  for (const words of parts.slice(1)) {
    const [head, result] = (words[0] ?? '').toLowerCase().split('=')
    if (result !== 'pass') continue
    const method = head.split('/')[0]
    const prop = (k: string) => words.slice(1).find(w => w.toLowerCase().startsWith(k + '='))?.slice(k.length + 1) ?? ''
    if (method === 'dmarc' && asDomain(prop('header.from')) === from) return true
    if (method === 'dkim' && (aligned(prop('header.d')) || aligned(prop('header.i')))) return true
    if (method === 'spf' && aligned(prop('smtp.mailfrom'))) return true
  }
  return false
}
