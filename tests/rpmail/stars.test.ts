import { beforeEach, describe, expect, it } from 'vitest'
import { world, addPerson, addBox, type Person } from './fakes'
import { requireMe, mailboxFor, type Me } from '@/lib/rpmail/access'
import { syncMailbox, readStarKinds } from '@/lib/rpmail/sync'
import { listMessages, readMessage } from '@/lib/rpmail/mail-ops'
import { setStar } from '@/lib/rpmail/extras'

// Gmail's coloured stars and marks show in RPMail as they do in Gmail (Trae, 11/30/26: "there are purple yellow and red
// stars along with exclamation points etc - I need rpmail to reflect each one of these used").

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
let ann: Person, me: Me, box: string
let question: string, bang: string, plain: string, none: string

beforeEach(async () => {
  ann = addPerson(A, 'owner', 'Ann Owner', 'ann@gmail.com')
  box = addBox(A, 'econ@gmail.com', 'shared', [ann])
  question = world.gmail.add('econ@gmail.com', { from: 'cbaker@rp.com', subject: 'RED ROOSTERS FLOW PACKING SLIP', labelIds: ['INBOX', 'STARRED'], star: 'purple-question' }).id
  bang = world.gmail.add('econ@gmail.com', { from: 'dps@county.gov', subject: 'ePlans access', labelIds: ['INBOX', 'STARRED'], star: 'red-bang' }).id
  plain = world.gmail.add('econ@gmail.com', { from: 'pat@vendor.com', subject: 'Plain star', labelIds: ['INBOX', 'STARRED'] }).id
  none = world.gmail.add('econ@gmail.com', { from: 'pat@vendor.com', subject: 'No star', labelIds: ['INBOX'] }).id
  world.user = ann.id
  me = await requireMe()
  await syncMailbox(await mailboxFor(me, box))     // the first load
  await syncMailbox(await mailboxFor(me, box))     // a check for new mail: reads the stars and marks too
})

const star = async (id: string) => (await listMessages(me, { mailbox: box, view: 'inbox' })).messages.find(m => m.id === id)

describe('Gmail stars and marks', () => {
  it('shows which star or mark each message carries in Gmail', async () => {
    expect(await star(question)).toMatchObject({ starred: true, star: 'purple-question' })
    expect(await star(bang)).toMatchObject({ starred: true, star: 'red-bang' })
    expect((await star(plain))!.star).toBeUndefined()             // the plain (yellow) star
    expect(await star(plain)).toMatchObject({ starred: true })
    expect(await star(none)).toMatchObject({ starred: false })
    expect((await readMessage(me, { mailbox: box, id: question })).star).toBe('purple-question')
  })

  it('stars the conversation when the starred message is a reply that was sent (not in the inbox)', async () => {
    const asked = world.gmail.add('econ@gmail.com', { from: 'cbaker@rp.com', subject: 'Flow packing slip', labelIds: ['INBOX'] })
    world.gmail.add('econ@gmail.com', { from: 'econ@gmail.com', subject: 'Fwd: Flow packing slip', threadId: asked.threadId, labelIds: ['SENT', 'STARRED'], star: 'purple-question', date: asked.date + 60_000 })
    const b = await mailboxFor(me, box)
    await syncMailbox(b)
    await readStarKinds(b)
    expect(await star(asked.id)).toMatchObject({ starred: true, star: 'purple-question' })
  })

  it('follows a mark changed in Gmail', async () => {
    world.gmail.get('econ@gmail.com', question)!.star = 'green-check'
    expect(await readStarKinds(await mailboxFor(me, box))).toBe(true)
    expect((await star(question))!.star).toBe('green-check')
  })

  it('taking a star off in RPMail clears the mark too', async () => {
    await setStar(me, { mailbox: box, id: bang, on: false })
    expect(await star(bang)).toMatchObject({ starred: false })
    expect((await star(bang))!.star).toBeUndefined()
    expect(world.gmail.get('econ@gmail.com', bang)!.labelIds).not.toContain('STARRED')
  })
})
