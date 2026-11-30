import { beforeEach, describe, expect, it } from 'vitest'
import { world, addPerson, addBox, type Person } from './fakes'
import { requireMe, mailboxFor, type Me } from '@/lib/rpmail/access'
import { syncMailbox, gmailFind } from '@/lib/rpmail/sync'
import { searchAll } from '@/lib/rpmail/search'
import { listMessages } from '@/lib/rpmail/mail-ops'
import { Busy } from '@/lib/rpmail/gmail'

// One search over every mailbox a person has (Trae, 11/25/26): mail filed into a folder of another mailbox (an Anthropic
// email Proton filed under RPS, so it was Work mail) is found, and each result says which mailbox and folder it is in.

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
let ann: Person, bob: Person, me: Me, mine: string, work: string

beforeEach(async () => {
  ann = addPerson(A, 'owner', 'Ann Owner', 'ann@gmail.com'); bob = addPerson(A, 'manager', 'Bob Manager', 'bob@gmail.com')
  mine = addBox(A, 'ann@gmail.com', 'personal', [ann])
  work = addBox(A, 'work@gmail.com', 'shared', [ann])
  addBox(A, 'bob@gmail.com', 'personal', [bob])
  const folder = world.gmail.addLabel('work@gmail.com', 'RPS/Claude Anthropic')
  world.gmail.add('work@gmail.com', { from: 'no-reply@mail.anthropic.com', subject: 'Your secure link to Claude is here', labelIds: [folder.id, 'UNREAD'] })
  world.gmail.add('ann@gmail.com', { from: 'billing@anthropic.com', subject: 'Your receipt from Anthropic' })
  world.gmail.add('bob@gmail.com', { from: 'no-reply@mail.anthropic.com', subject: 'Bob anthropic private' })
  world.user = ann.id
  me = await requireMe()
  for (const b of [mine, work]) await syncMailbox(await mailboxFor(me, b))
})

describe('search every mailbox', () => {
  it('finds mail in every mailbox the person has, and says which mailbox and which folder', async () => {
    const r = await searchAll(me, { q: 'anthropic' })
    const got = r.messages.map(m => ({ box: m.mailbox_id, subject: m.subject, where: m.where }))
    expect(got).toEqual(expect.arrayContaining([
      { box: work, subject: 'Your secure link to Claude is here', where: 'RPS / Claude Anthropic' },   // filed away, not in any inbox
      { box: mine, subject: 'Your receipt from Anthropic', where: 'Inbox' },
    ]))
    expect(got).toHaveLength(2)
    expect(r.messages.some(m => m.subject.startsWith('Bob'))).toBe(false)                              // never someone else's mailbox
  })

  it('needs every word to match, and at least two letters', async () => {
    expect((await searchAll(me, { q: 'secure claude' })).messages.map(m => m.subject)).toEqual(['Your secure link to Claude is here'])
    expect((await searchAll(me, { q: 'secure receipt' })).messages).toEqual([])
    await expect(searchAll(me, { q: 'a' })).rejects.toThrow(/Type something/)
    await expect(searchAll(me, { q: '%%' })).rejects.toThrow(/Type something/)
  })

  it('finds what Gmail finds: the whole message and old mail RPMail never loaded, and only in the person\'s own mailboxes', async () => {
    // Trae, 11/30/26: "stafford" was only in the body, and the "40037" mail was older than RPMail had loaded.
    world.gmail.add('work@gmail.com', { from: 'old@vendor.com', subject: 'Drop tube order from 2024', labelIds: [], date: Date.now() - 400 * 86_400_000 })
    world.gmail.add('ann@gmail.com', { from: 'pat@vendor.com', subject: 'Permit', body: 'The TCP for Stafford County is approved.' })
    world.gmail.fresh.set('work@gmail.com', [])
    const r = await searchAll(me, { q: 'drop tube' })
    expect(r.messages.map(m => [m.mailbox_id, m.subject, m.where])).toEqual([[work, 'Drop tube order from 2024', 'Filed']])
    expect(r.missed).toEqual([])
    expect(r.left).toBe(0)
    expect((await searchAll(me, { q: 'stafford' })).messages.map(m => m.subject)).toEqual(['Permit'])
    expect(world.gmail.calls.filter(c => c.account === 'bob@gmail.com')).toEqual([])
  })

  it('names a mailbox that does not answer, and shows what RPMail saved for it instead', async () => {
    world.gmail.revoked.add('work@gmail.com')
    const r = await searchAll(me, { q: 'claude' })
    expect(r.missed).toHaveLength(1)
    expect(r.messages.map(m => m.subject)).toEqual(['Your secure link to Claude is here'])   // from the saved list
  })

  it('brings found mail in over several rounds when there is a lot of it', async () => {
    for (let i = 0; i < 3; i++) world.gmail.add('work@gmail.com', { from: 'old@vendor.com', subject: 'Old spill bucket ' + i, labelIds: [], date: Date.now() - (400 + i) * 86_400_000 })
    world.gmail.fresh.set('work@gmail.com', [])
    const box = await mailboxFor(me, work)
    expect(await gmailFind(box, 'spill bucket', Date.now() - 1)).toMatchObject({ left: 3 })      // out of time before the first lot
    expect(await gmailFind(box, 'spill bucket', Date.now() + 10_000)).toMatchObject({ left: 0 })
    expect((await searchAll(me, { q: 'spill bucket' })).messages).toHaveLength(3)
  })
})

describe('the search box inside a mailbox', () => {
  it('searches the whole mailbox like Gmail, and the folder on screen narrows what it found', async () => {
    world.gmail.add('work@gmail.com', { from: 'crew@rp.com', subject: '40037 - TCP Stafford County', labelIds: ['SENT'], date: Date.now() - 200 * 86_400_000 })
    world.gmail.add('work@gmail.com', { from: 'pm@sei.com', subject: 'Site 40037 schedule', labelIds: ['INBOX'] })
    world.gmail.fresh.set('work@gmail.com', [])
    const all = await listMessages(me, { mailbox: work, view: 'all', q: '40037' })
    expect(all.messages.map(m => m.subject).sort()).toEqual(['40037 - TCP Stafford County', 'Site 40037 schedule'])
    expect(all).toMatchObject({ searched: 'gmail', left: 0 })
    expect((await listMessages(me, { mailbox: work, view: 'inbox', q: '40037' })).messages.map(m => m.subject)).toEqual(['Site 40037 schedule'])
    expect((await listMessages(me, { mailbox: work, view: 'sent', q: '40037' })).messages.map(m => m.subject)).toEqual(['40037 - TCP Stafford County'])
    expect((await listMessages(me, { mailbox: work, view: 'all', q: 'stafford' })).messages.map(m => m.subject)).toEqual(['40037 - TCP Stafford County'])
  })

  it('when Gmail says "slow down", uses what it answered a moment ago, or else says so', async () => {
    const first = await listMessages(me, { mailbox: work, view: 'all', q: 'claude' })      // answered, and remembered a little while
    world.gmail.slow.add('work@gmail.com')
    expect((await listMessages(me, { mailbox: work, view: 'all', q: 'claude' })).messages.map(m => m.id)).toEqual(first.messages.map(m => m.id))
    await expect(listMessages(me, { mailbox: work, view: 'all', q: 'secure' })).rejects.toBeInstanceOf(Busy)
    const all = await searchAll(me, { q: 'secure' })                                       // every mailbox: the busy one is named, the rest still answer
    expect(all.missed).toHaveLength(1)
  }, 20_000)

  it('falls back to what RPMail saved when Gmail does not answer, and says so', async () => {
    world.gmail.revoked.add('work@gmail.com')
    const r = await listMessages(me, { mailbox: work, view: 'all', q: 'claude' })
    expect(r).toMatchObject({ searched: 'saved' })
    expect(r.messages.map(m => m.subject)).toEqual(['Your secure link to Claude is here'])
  })
})

describe('the notice at the top of the page', () => {
  it('only tells a person with no mailbox at all that their login is not a Gmail address', async () => {
    const { state } = await import('@/lib/rpmail/overview')
    const tom = addPerson(A, 'owner', 'Tom Owner', 'tom@proton.me')
    world.user = tom.id
    const tomMe = await requireMe()
    expect((await state(tomMe)).note).toMatch(/not a Gmail address/)          // nothing here yet: worth saying
    addBox(A, 'shared@gmail.com', 'shared', [tom])
    expect((await state(tomMe)).note).toBeNull()                            // has a mailbox: no notice
  })
})
