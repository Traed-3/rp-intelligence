import sharp from 'sharp'
import { createAdminClient } from '@/lib/supabase/admin'
import { UserError } from './gmail'
import { mailboxFor, type Me } from './access'
import { dropBlocks } from './parse'
import { attrOf, decodeEntities, escAttr, escHtml, safeHref } from './rich'

// RPMail: a designed signature, the "signature card" (Trae, 11/30/26: "copy my work proton signature into rpmail", then
// "Yes, build it"). Proton and Gmail let people build signatures with a logo, columns, colours and script fonts. RPMail's
// own formatting (bold, italic, lists, links) cannot hold one, so a card is kept beside the plain signature:
//   * it is rebuilt here from a short list of safe tags, attributes and styles (nothing that can run, load from the
//     internet or reach outside the card), whatever was pasted;
//   * its one picture (the logo) is kept beside it and travels inside the message as an attached picture, so it shows
//     without "show pictures" and is never fetched from anywhere;
//   * it is added under what the person wrote when the message goes out, and is never put in the message box, where
//     the editor would flatten it. The page shows it only inside a locked frame that cannot run anything.

export const LOGO_CID = 'rpcard-logo'
const MAX_HTML = 30_000
const MAX_LOGO = 300_000
const LOGO_WIDTH = 400          // pixels: twice the size a signature logo shows at, so it stays sharp on fine screens

const TAGS = new Set(['table', 'tbody', 'thead', 'tfoot', 'tr', 'td', 'th', 'div', 'span', 'p', 'a', 'b', 'strong', 'i', 'em', 'u', 'br', 'img', 'font', 'center', 'hr', 'small', 'sup', 'sub'])
const VOID = new Set(['br', 'img', 'hr'])
const CSS = new Set(['color', 'background', 'background-color', 'font', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'line-height',
  'letter-spacing', 'word-spacing', 'text-align', 'text-decoration', 'text-decoration-line', 'text-decoration-style', 'text-decoration-thickness',
  'text-decoration-color', 'text-transform', 'white-space', 'vertical-align', 'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'width', 'max-width', 'min-width', 'height', 'max-height', 'min-height',
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'border-style', 'border-width', 'border-collapse',
  'border-spacing', 'border-radius', 'display', 'table-layout', 'overflow'])
const NUM = /^\d{1,4}%?$/
const MAX_RAW = 200_000          // a pasted signature, once its picture is taken out

/** Comments taken out in one pass (one that is never closed takes the rest with it). */
function withoutComments(s: string): string {
  let out = '', i = 0
  for (;;) {
    const a = s.indexOf('<!--', i)
    if (a < 0) return out + s.slice(i)
    out += s.slice(i, a)
    const b = s.indexOf('-->', a + 4)
    if (b < 0) return out
    i = b + 3
  }
}

/** Only plain looks: no url(), no expressions, nothing that loads or runs, no breaking out of the attribute. */
function cleanStyle(raw: string): string {
  const out: string[] = []
  for (const decl of decodeEntities(raw).split(';')) {
    const i = decl.indexOf(':')
    if (i < 1) continue
    const prop = decl.slice(0, i).trim().toLowerCase(), value = decl.slice(i + 1).trim()
    if (!CSS.has(prop) || !value || value.length > 200) continue
    if (/url\s*\(|expression|javascript|vbscript|@import|behavior|[<>\\{}]|position|-moz-binding/i.test(value)) continue
    if (!/^[#(),.%\w\s"'+/-]+$/.test(value)) continue
    out.push(`${prop}: ${value}`)
  }
  return out.join('; ')
}

/**
 * A pasted or stored designed signature, written again from scratch with only safe parts. The logo must already be
 * pointed at as cid:rpcard-logo (cardFromPaste does that); any other picture is left out.
 */
export function cleanCard(input: string): string {
  const s = dropBlocks(dropBlocks(withoutComments(String(input ?? '').slice(0, MAX_RAW)), 'script|style|iframe|object|embed|noscript|template|svg|math|head|title|textarea|select|button'), 'form')
  // A tag's attributes never run past the next "<", so a broken quote cannot make one tag swallow the rest (or take long).
  const token = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>|<|[^<]+/g
  const stack: string[] = []
  let out = ''
  for (let m = token.exec(s); m; m = token.exec(s)) {
    const t = m[0]
    if (!m[1]) { out += t === '<' ? '&lt;' : escHtml(decodeEntities(t)); continue }
    const name = m[1].toLowerCase(), closing = t.startsWith('</')
    if (!TAGS.has(name)) continue
    if (closing) {
      const at = stack.lastIndexOf(name)
      if (at < 0) continue
      while (stack.length > at) out += `</${stack.pop()}>`
      continue
    }
    if (stack.length >= 40) continue
    const attrs = m[2] ?? '', keep: string[] = []
    const style = attrOf(attrs, 'style')
    if (style) { const c = cleanStyle(style); if (c) keep.push(`style="${escAttr(c)}"`) }
    for (const a of ['width', 'height', 'cellpadding', 'cellspacing', 'border', 'colspan', 'rowspan']) {
      const v = attrOf(attrs, a)?.trim()
      if (v && NUM.test(v)) keep.push(`${a}="${v}"`)
    }
    for (const a of ['align', 'valign']) {
      const v = attrOf(attrs, a)?.trim().toLowerCase()
      if (v && /^(left|right|center|top|middle|bottom|baseline|justify)$/.test(v)) keep.push(`${a}="${v}"`)
    }
    if (name === 'font') {
      const color = attrOf(attrs, 'color')?.trim(), size = attrOf(attrs, 'size')?.trim(), face = attrOf(attrs, 'face')?.trim()
      if (color && /^#?[\w]{1,20}$/.test(color)) keep.push(`color="${escAttr(color)}"`)
      if (size && /^[1-7]$/.test(size)) keep.push(`size="${size}"`)
      if (face && /^[\w\s,"'-]{1,120}$/.test(face)) keep.push(`face="${escAttr(face)}"`)
    }
    if (name === 'a') {
      const href = attrOf(attrs, 'href')
      const tel = href && /^tel:\+?[\d\s().-]{3,30}$/i.test(decodeEntities(href).trim()) ? decodeEntities(href).trim() : null
      const safe = href ? tel ?? safeHref(href) : null
      if (safe) keep.push(`href="${escAttr(safe)}"`, 'rel="noreferrer"', 'target="_blank"')
    }
    if (name === 'img') {
      if ((attrOf(attrs, 'src') ?? '').trim() !== 'cid:' + LOGO_CID) continue        // only the card's own logo
      keep.unshift(`src="cid:${LOGO_CID}"`)
      const alt = attrOf(attrs, 'alt')
      keep.push(`alt="${escAttr(decodeEntities(alt ?? '').slice(0, 200))}"`)
    }
    out += `<${name}${keep.length ? ' ' + keep.join(' ') : ''}>`
    if (!VOID.has(name)) stack.push(name)
  }
  while (stack.length) out += `</${stack.pop()}>`
  return out
}

/**
 * The card's wording as plain lines, for the text copy of a message and for the checks a message gets before it goes
 * out (pricing and the company's own rules). Always made from the card itself, so the checks read what is shown.
 */
export function cardWords(html: string): string {
  const alts = [...html.matchAll(/<img\b[^>]*\salt="([^"]*)"/gi)].map(m => m[1]).filter(Boolean).join('\n')
  const t = (alts ? alts + '\n' : '') + html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|tr|table|center|h\d)>/gi, '\n').replace(/<\/t[dh]>/gi, '\n').replace(/<[^>]+>/g, '')
  return decodeEntities(t).split('\n').map(l => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean).join('\n')
}

export type Card = { html: string; text: string; logo: string | null; logo_type: string | null }

/**
 * A designed signature as copied from Proton or Gmail: the first picture written into it (data:image/...) becomes the
 * card's logo, made no wider than 400 pixels; a picture that lives on the internet cannot be kept and is left out.
 */
export async function cardFromPaste(html: string): Promise<Card> {
  let raw = String(html ?? '')
  if (raw.length > 2_000_000) throw new UserError('That signature is too large to keep.')
  let logo: string | null = null, logo_type: string | null = null
  const pic = /<img\b[^>]*?\ssrc\s*=\s*(["'])\s*data:image\/(png|jpe?g|gif|webp);base64,([A-Za-z0-9+/=\s]+)\1[^>]*>/i.exec(raw)
  if (pic) {
    try {
      const img = sharp(Buffer.from(pic[3].replace(/\s+/g, ''), 'base64'))
      const meta = await img.metadata()
      const out = await img.resize({ width: Math.min(LOGO_WIDTH, meta.width ?? LOGO_WIDTH), withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer()
      if (out.length > MAX_LOGO) throw new UserError('The picture in that signature is too large to keep.')
      logo = out.toString('base64'); logo_type = 'image/png'
      raw = raw.slice(0, pic.index) + pic[0].replace(/\ssrc\s*=\s*(["'])[\s\S]*?\1/i, ` src="cid:${LOGO_CID}"`) + raw.slice(pic.index + pic[0].length)
    } catch (e) { if (e instanceof UserError) throw e }
  }
  if (raw.length > MAX_RAW) throw new UserError('That signature is too large to keep.')
  const clean = cleanCard(raw)
  if (clean.length > MAX_HTML) throw new UserError('That signature is too large to keep.')
  const words = cardWords(clean)
  if (!words && !logo) throw new UserError('Nothing was found in that signature. Copy it from Proton or Gmail settings and paste it again.')
  return { html: clean, text: words.slice(0, 4000), logo, logo_type }
}

export async function getCard(who: Me, boxId: string): Promise<Card | null> {
  const { data } = await createAdminClient().from('rpmail_signatures').select('card_html, card_text, card_logo, card_logo_type')
    .eq('profile_id', who.id).eq('mailbox_id', boxId).maybeSingle()
  if (!data?.card_html) return null
  return { html: data.card_html as string, text: (data.card_text as string) ?? '', logo: (data.card_logo as string | null) ?? null, logo_type: (data.card_logo_type as string | null) ?? null }
}

/** Keep a designed signature for this person in this mailbox (only a mailbox on their own login). */
export async function saveCard(who: Me, p: { mailbox?: unknown; html?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  if (typeof p.html !== 'string' || !p.html.trim()) throw new UserError('Paste the signature first.')
  const card = await cardFromPaste(p.html)
  const { error } = await createAdminClient().from('rpmail_signatures').upsert({ profile_id: who.id, mailbox_id: box.id,
    card_html: card.html, card_text: card.text, card_logo: card.logo, card_logo_type: card.logo_type }, { onConflict: 'profile_id,mailbox_id' })
  if (error) throw new Error('Could not keep the signature.')
  return { ok: true, preview: cardPreview(card), text: card.text }
}

export async function removeCard(who: Me, p: { mailbox?: unknown }) {
  const box = await mailboxFor(who, p.mailbox)
  await createAdminClient().from('rpmail_signatures').update({ card_html: null, card_text: null, card_logo: null, card_logo_type: null })
    .eq('profile_id', who.id).eq('mailbox_id', box.id)
  return { ok: true }
}

/** The card as the page shows it (inside a locked frame): the logo written in, since the frame loads nothing. */
export function cardPreview(card: Card): string {
  return card.logo ? card.html.split(`cid:${LOGO_CID}`).join(`data:${card.logo_type ?? 'image/png'};base64,${card.logo}`) : card.html
}

export async function cardView(who: Me, p: Record<string, string>) {
  const box = await mailboxFor(who, p.mailbox)
  const card = await getCard(who, box.id)
  return card ? { card: true, preview: cardPreview(card), text: card.text } : { card: false }
}

// The card in a message is marked, so a draft opened again in RPMail can take it back out of the text (and put the
// "add my signature" tick back) instead of flattening it into the message box.
const START = '<!--rpmail-card-->', END = '<!--/rpmail-card-->'

/** What goes into a message: the marked card, its plain wording (made from the card), and its logo as a picture inside the message. */
export function cardForSend(card: Card, cid: string) {
  const html = `${START}<div data-rpmail-card="1">${card.html.split(`cid:${LOGO_CID}`).join(`cid:${cid}`)}</div>${END}`
  const picture = card.logo ? { name: 'signature-logo.png', type: card.logo_type ?? 'image/png', data: Buffer.from(card.logo, 'base64'), cid } : null
  return { html, text: cardWords(card.html), picture }
}

/** A message's HTML without the card RPMail put in it, and whether one was there. */
export function withoutCard(html: string): { html: string; had: boolean } {
  const a = html.indexOf(START)
  if (a < 0) return { html, had: false }
  const b = html.indexOf(END, a)
  return { html: html.slice(0, a) + (b < 0 ? '' : html.slice(b + END.length)), had: true }
}
