// RPMail: RP Assist writes a message out; the person sends it.
//
// Nothing here sends mail. `write_email` checks what RPMail's own Send would check (a mailbox the person may send
// from, real addresses, the pricing rule and the company's own rules) and hands the chat box a card with the message
// and a Send button. The button posts to /api/rpmail/send with the person's own confirm, exactly like the Send
// button in RPMail, and that route runs every check again. So RP Assist can never send by itself, and can never send
// from a mailbox, or with wording, that RPMail would refuse.

import { meById, myMailboxes, noPricingAddresses, type Me } from '@/lib/rpmail/access'
import { boxInfos, type BoxInfo } from '@/lib/rpmail/overview'
import { contacts } from '@/lib/rpmail/compose-ops'
import { cleanRecipients, pricingGuard } from '@/lib/rpmail/mime'
import { contentRules, contentGuard } from '@/lib/rpmail/company'
import { getPrefs } from '@/lib/rpmail/prefs'
import { UserError } from '@/lib/rpmail/gmail'
import { type AssistantCtx, type ToolDef, out, str, term } from '../types'

export const OFF = 'RPMail is not turned on for this login, so there is nothing to send from. They can turn it on at `/rpmail`.'

/** The mailboxes this person can send from right now (connected, and allowed to send). */
async function sendBoxes(me: Me): Promise<BoxInfo[]> {
  return (await boxInfos(me, await myMailboxes(me))).filter(b => b.connected && b.can_send !== false)
}

/** The one mailbox a name, an address or an id points at; 'unclear' when it fits none or more than one. */
export function matchBox<T extends { id: string; address: string; name: string }>(boxes: T[], asked: string): T | 'unclear' {
  const a = asked.trim().toLowerCase()
  const hits = boxes.filter(b => b.address.toLowerCase() === a || b.id === a)
  const loose = hits.length ? hits : boxes.filter(b => b.address.toLowerCase().includes(a) || b.name.toLowerCase().includes(a))
  return a && loose.length === 1 ? loose[0] : 'unclear'
}

/** Which mailbox a message goes out from: the one named, else the person's default, else their own, else the first. */
export function pickBox(boxes: BoxInfo[], asked: string, defaultFrom: string | null | undefined): BoxInfo | 'unclear' | null {
  if (!boxes.length) return null
  if (asked.trim()) return matchBox(boxes, asked)
  return boxes.find(b => b.id === defaultFrom) ?? boxes.find(b => b.kind === 'personal') ?? boxes[0]
}

/**
 * After mail has been looked at in a question, a NEW message may only go to an address the person typed in the chat
 * or one find_email_address returned. So words inside an email can never pick who a message goes to.
 * (With no mail read in the question, nothing is held back: the list is empty.)
 */
export function unknownAddresses(addrs: string[], ctx: Pick<AssistantCtx, 'mailSeen' | 'said' | 'foundAddrs'>): string[] {
  if (!ctx.mailSeen?.size) return []
  const said = (ctx.said ?? '').toLowerCase()
  return addrs.map(a => a.toLowerCase()).filter(a => !said.includes(a) && !ctx.foundAddrs?.has(a))
}

export const boxLine = (b: Pick<BoxInfo, 'name' | 'address' | 'kind'>) => ({ name: b.name, address: b.address, kind: b.kind })

export async function person(ctx: AssistantCtx): Promise<Me | null> {
  const me = await meById(ctx.userId)
  return me && me.company_id === ctx.companyId ? me : null
}

export const mailTools: ToolDef[] = [
  {
    name: 'find_email_address', area: 'mail',
    description: "Look up someone's email address by name: people who work here (their login email) and people this person has emailed before in RPMail. Use before write_email when the person gave a name and not an address.",
    input_schema: { type: 'object', properties: { name: { type: 'string', description: 'A name, company or part of an address' } }, required: ['name'] },
    async run(input, ctx) {
      const q = term(input.name, 50)
      if (q.length < 2) return out({ found: 0, message: 'Give a name to look for.' })
      const me = await person(ctx)
      if (!me) return OFF
      const [{ data: staff }, book] = await Promise.all([
        ctx.admin.from('profiles').select('full_name, email, job_title').eq('company_id', ctx.companyId).neq('is_active', false).ilike('full_name', `%${q}%`).limit(8),
        contacts(me, { q }),
      ])
      const people = (staff ?? []).filter(p => p.email).map(p => ({ name: p.full_name, address: String(p.email).toLowerCase(), who: p.job_title ? `works here (${p.job_title})` : 'works here' }))
      const seen = new Set(people.map(p => p.address))
      const others = book.contacts.filter(c => !seen.has(c.addr)).map(c => ({ name: c.name || null, address: c.addr, who: 'emailed before' }))
      const all = [...people, ...others]
      for (const a of all) (ctx.foundAddrs ??= new Set()).add(a.address.toLowerCase())
      return out({ found: all.length, matches: all, ...(all.length ? {} : { message: 'No address found. Ask the person for the email address.' }) })
    },
  },
  {
    name: 'write_email', area: 'mail',
    description: 'Write a NEW email and put it under your answer with a Send button. It does NOT send: the person reads it, can change the wording, and presses Send themselves. Call it again to change a message you already wrote. To answer a message that is already in a mailbox, use write_reply instead.',
    input_schema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Email address(es), comma separated. Real addresses only.' },
        cc: { type: 'string', description: 'Optional. Comma separated.' },
        subject: { type: 'string' },
        body: { type: 'string', description: 'The message, plain text. No signature: it is added.' },
        from: { type: 'string', description: 'Optional: which of their mailboxes to send from (name or address). Leave out for their usual one.' },
      },
      required: ['to', 'subject', 'body'],
    },
    async run(input, ctx) {
      const me = await person(ctx)
      if (!me) return OFF
      const boxes = await sendBoxes(me)
      const box = pickBox(boxes, str(input.from, 120), (await getPrefs(me)).default_from)
      if (!box) return 'This person has no mailbox they can send from yet (none connected, or read-only). They can connect one at `/rpmail`.'
      if (box === 'unclear') return out({ ready: false, message: 'Ask which mailbox to send from.', mailboxes: boxes.map(boxLine) })

      const subject = str(input.subject, 400)
      const typed = String(input.body ?? '').replace(/\s+$/, '').slice(0, 20_000)
      if (!typed.trim()) return out({ ready: false, message: 'The message is empty.' })
      // A designed signature (card) is added when it goes out; a plain one sits under the message where they can see it.
      const body = !box.card && box.signature.trim() ? `${typed}\n\n${box.signature.trim()}` : typed
      try {
        const { to, cc } = cleanRecipients(str(input.to, 2000), str(input.cc, 2000), true)
        const strangers = unknownAddresses([...to, ...cc], ctx)
        if (strangers.length) return out({ ready: false, message: `Email was read while answering this, so a new message can only go to an address the person typed themselves or one find_email_address returned. Not allowed yet: ${strangers.join(', ')}. Ask the person to type the address.` })
        const crewReads = await noPricingAddresses(ctx.companyId), text = [subject, body].join('\n')
        pricingGuard(box.address, [...to, ...cc], text, crewReads)
        contentGuard(await contentRules(ctx.companyId), box.address, [...to, ...cc], text, crewReads)
        // One message at a time under an answer: a re-write replaces the one before it.
        ctx.cards = ctx.cards.filter(c => c.kind !== 'email')
        ctx.cards.push({ kind: 'email', mailbox: box.id, from: `${box.name} <${box.address}>`, to: to.join(', '), cc: cc.join(', '), subject, body, card: box.card, ...(ctx.mailSeen?.size ? { caution: true } : {}) })
        return out({
          ready: true, from: box.address, to, cc, subject,
          other_mailboxes: boxes.filter(b => b.id !== box.id).map(boxLine),
          tell: 'The message is now under your answer with a Send button. It has NOT been sent. Tell the person to read it and press Send; never say it was sent.',
        })
      } catch (e) {
        // RPMail's own plain-words refusals (bad address, pricing to a crew mailbox, a company rule).
        if (e instanceof UserError) return out({ ready: false, message: e.message })
        throw e
      }
    },
  },
]
