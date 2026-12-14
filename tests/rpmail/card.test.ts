import { beforeEach, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { world, addCrewRule, addPerson, addBox, type Person } from './fakes'
import { requireMe, mailboxFor, type Me } from '@/lib/rpmail/access'
import { syncMailbox } from '@/lib/rpmail/sync'
import { sendMail } from '@/lib/rpmail/mail-ops'
import { draftOpen } from '@/lib/rpmail/drafts'
import { boxInfos } from '@/lib/rpmail/overview'
import { cleanCard, cardFromPaste, saveCard, removeCard, cardView, LOGO_CID } from '@/lib/rpmail/card'

// A designed signature (logo, columns, colours, script fonts) kept beside the plain one and added under a message when it
// goes out (Trae, 11/30/26: "copy my work proton signature into rpmail", then "Yes, build it").

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
let ann: Person, bob: Person, me: Me, box: string, bobBox: string, m1: string
let logo: string

const partOf = (raw: string, type: string) => {
  const m = new RegExp(`Content-Type: ${type.replace('/', '\\/')}; charset=UTF-8\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+)`).exec(raw)
  return m ? Buffer.from(m[1].replace(/\r\n/g, ''), 'base64').toString('utf8').replace(/\r\n/g, '\n') : ''
}

// Close to the real Proton card: a logo written into it, a two-column table, colours and script fonts.
const PROTON = () => `<div class="protonmail_signature_block-user"><table style="border-collapse: collapse; width: 520px; font-family: Arial, Helvetica, sans-serif"><tbody><tr>
<td style="vertical-align: middle; padding: 16px 20px; width: 200px"><img src="data:image/png;base64,${logo}" alt="Rappahannock Petroleum, LLC." width="190" style="display: block; width: 190px; height: auto">
<div style="font-size: 9px; font-weight: bold; color: rgb(10, 31, 68);">Professional Petroleum Equipment</div></td>
<td style="width: 1px"><div style="height: 84px; background: #0a1f44">&nbsp;</div></td>
<td style="vertical-align: middle; padding: 16px 22px"><div style="font-family: &quot;Mr Dafoe&quot;, &quot;Brush Script MT&quot;, cursive; font-size: 32px; color: rgb(10, 31, 68);">Trae Dodson</div>
<div><span style="font-weight: bold">Cell:</span> <a style="text-decoration: none">(406) 519-8639</a></div>
<a href="mailto:tdodson.rp@proton.me" style="font-weight: bold; text-decoration: none; color: rgb(10, 31, 68);">tdodson.rp@proton.me</a></td></tr></tbody></table></div>`

beforeEach(async () => {
  ann = addPerson(A, 'owner', 'Ann Owner', 'ann@gmail.com'); bob = addPerson(A, 'manager', 'Bob Manager', 'bob@gmail.com')
  box = addBox(A, 'ann@gmail.com', 'personal', [ann]); bobBox = addBox(A, 'bob@gmail.com', 'personal', [bob])
  m1 = world.gmail.add('ann@gmail.com', { from: 'Pat Vendor <pat@vendor.com>', subject: 'Parts for 34006', body: 'Can you confirm the order?' }).id
  logo = (await sharp({ create: { width: 1568, height: 502, channels: 3, background: '#0a1f44' } }).png().toBuffer()).toString('base64')
  world.user = ann.id
  me = await requireMe()
  await syncMailbox(await mailboxFor(me, box))
})

describe('the designed signature is rebuilt safely', () => {
  it('keeps layout, colours, fonts, links and the logo; drops anything that could run or load', () => {
    const out = cleanCard(`<table style="width: 520px; background: url(https://evil.example/x.png); color: #0a1f44" onclick="steal()"><tr><td style="font-family: &quot;Mr Dafoe&quot;, cursive; position: fixed">Trae</td>
      <td><img src="cid:${LOGO_CID}" alt="logo" onerror="x()"><img src="https://tracker.example/p.gif"><a href="javascript:alert(1)">bad</a><a href="tel:+1 406 519 8639">call</a>
      <script>alert(1)</script><style>body{display:none}</style><iframe src="https://x"></iframe><a href="https://rpintelligence.app">site</a></td></tr></table>`)
    expect(out).toContain('font-family: &quot;Mr Dafoe&quot;, cursive')     // quotes kept, written safely inside the attribute
    expect(out).toContain('color: #0a1f44')
    expect(out).toContain(`<img src="cid:${LOGO_CID}" alt="logo">`)
    expect(out).toContain('href="tel:+1 406 519 8639"')
    expect(out).toContain('href="https://rpintelligence.app"')
    expect(out).not.toMatch(/url\(|onclick|onerror|steal|javascript|tracker|<script|<style|<iframe|position/i)
    expect(out).toContain('<a>bad</a>')                       // the words stay, the link does not
  })

  it('takes the logo out of a pasted Proton signature and makes it small', async () => {
    const card = await cardFromPaste(PROTON())
    expect(card.html).toContain(`src="cid:${LOGO_CID}"`)
    expect(card.html).not.toContain('data:image')
    expect(card.logo_type).toBe('image/png')
    expect((await sharp(Buffer.from(card.logo!, 'base64')).metadata()).width).toBe(400)
    expect(card.text).toContain('Trae Dodson')
    expect(card.text).toContain('tdodson.rp@proton.me')
  })
})

describe('sending with the designed signature', () => {
  it('adds the card under what was written, with its logo inside the message, only when asked', async () => {
    await saveCard(me, { mailbox: box, html: PROTON() })
    await sendMail(me, { mailbox: box, mode: 'new', to: 'pat@vendor.com', subject: 'Hi', body: 'Hello there', card: true, confirmed: true })
    const raw = world.gmail.sent.at(-1)!.raw
    const html = partOf(raw, 'text/html')
    expect(html).toMatch(/Hello there[\s\S]*<!--rpmail-card-->[\s\S]*Trae Dodson[\s\S]*<!--\/rpmail-card-->/)
    const cid = /src="cid:([^"]+)"/.exec(html)![1]
    expect(raw).toContain(`Content-ID: <${cid}>`)
    expect(raw).toContain('multipart/related')
    expect(partOf(raw, 'text/plain')).toMatch(/^Hello there\n\n[\s\S]*Trae Dodson[\s\S]*tdodson\.rp@proton\.me/)
    await sendMail(me, { mailbox: box, mode: 'new', to: 'pat@vendor.com', subject: 'Hi', body: 'No card', confirmed: true })
    expect(world.gmail.sent.at(-1)!.raw).not.toContain('rpmail-card')
  })

  it('puts the card above the quoted mail in a reply', async () => {
    await saveCard(me, { mailbox: box, html: PROTON() })
    await sendMail(me, { mailbox: box, mode: 'reply', id: m1, to: 'pat@vendor.com', body: 'Confirmed.', card: true, confirmed: true })
    const html = partOf(world.gmail.sent.at(-1)!.raw, 'text/html')
    expect(html.indexOf('rpmail-card')).toBeGreaterThan(html.indexOf('Confirmed.'))
    expect(html.indexOf('rpmail-card')).toBeLessThan(html.indexOf('Can you confirm the order?'))
  })

  it('a draft opened again gets the card back out of its text and the tick back on', async () => {
    const d = world.gmail.addDraft('ann@gmail.com', { to: 'pat@vendor.com', subject: 'Later', body: 'See you\n\nTrae Dodson',
      html: '<div>See you</div><div><br></div><!--rpmail-card--><div data-rpmail-card="1"><table><tr><td><img src="cid:logo1@rpmail">Trae Dodson</td></tr></table></div><!--/rpmail-card-->',
      files: [{ name: 'signature-logo.png', type: 'image/png', data: Buffer.from(logo, 'base64'), cid: 'logo1@rpmail' }] })
    const r = await draftOpen(me, { mailbox: box, draft: d.id })
    expect(r.card).toBe(true)
    expect(r.html).not.toContain('Trae Dodson')
    expect(r.html).toContain('See you')
    expect(r.attachments).toEqual([])
  })
})

describe('the checks a message gets still read the card', () => {
  it('a company rule for the crew reads the card too', async () => {
    const crew = addBox(A, 'econstruction.rp@gmail.com', 'shared', [ann], { crew_reads: true })
    addCrewRule(A, ['labor'])
    await saveCard(me, { mailbox: box, html: '<table><tr><td>Trae</td><td>Labor $95.00/hr, total $1,250.00</td></tr></table>' })
    await expect(sendMail(me, { mailbox: box, mode: 'new', to: 'econstruction.rp@gmail.com', subject: 'Hi', body: 'See below', card: true, confirmed: true })).rejects.toThrow()
    expect(world.gmail.sent.filter(s => s.raw.includes('rpmail-card'))).toEqual([])
    void crew
  })

  it('a broken paste cannot make the cleaner slow', () => {
    const t = Date.now()
    cleanCard('<a style="' + 'x'.repeat(150_000) + '<b>' + '<!--'.repeat(20_000))
    cleanCard(('<td title=\'' + 'y'.repeat(50)).repeat(3000))
    expect(Date.now() - t).toBeLessThan(1500)
  })
})

describe('whose card it is', () => {
  it('shows on the mailbox, can be taken off, and only the person\'s own mailboxes take one', async () => {
    await saveCard(me, { mailbox: box, html: PROTON() })
    expect((await boxInfos(me, [await mailboxFor(me, box)]))[0].card).toBe(true)
    const v = await cardView(me, { mailbox: box })
    expect(v).toMatchObject({ card: true })
    expect((v as { preview: string }).preview).toContain('data:image/png;base64,')   // the page's locked frame loads nothing, so the logo is written in
    await expect(saveCard(me, { mailbox: bobBox, html: PROTON() })).rejects.toThrow()
    await removeCard(me, { mailbox: box })
    expect((await boxInfos(me, [await mailboxFor(me, box)]))[0].card).toBe(false)
    await sendMail(me, { mailbox: box, mode: 'new', to: 'pat@vendor.com', subject: 'Hi', body: 'After removing', card: true, confirmed: true })
    expect(world.gmail.sent.at(-1)!.raw).not.toContain('rpmail-card')
  })
})
