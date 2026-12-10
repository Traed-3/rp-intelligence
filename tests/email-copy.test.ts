import { afterEach, describe, expect, it } from 'vitest'
import { copyMailbox, senderAddress, withSenderCopy } from '@/lib/email-copy'

afterEach(() => { delete process.env.RESEND_COPY_TO_SENDER; delete process.env.RESEND_COPY_DOMAINS })

describe('app email copies', () => {
  it('reads the address out of a From line', () => {
    expect(senderAddress('RP Intelligence <Alerts@rpintelligence.app>')).toBe('alerts@rpintelligence.app')
    expect(senderAddress('dot@rpintelligence.app')).toBe('dot@rpintelligence.app')
    expect(senderAddress('nobody')).toBeNull()
  })

  it('copies alerts@ and points replies there, keeping the attachment', () => {
    const att = [{ filename: 'hydro.pdf', content: Buffer.from('x') }]
    const out = withSenderCopy({ from: 'RP Intelligence <alerts@rpintelligence.app>', to: ['a@x.com'], subject: 's', text: 't', replyTo: 'boss@x.com', attachments: att })
    expect(out.bcc).toEqual(['alerts@rpintelligence.app'])
    expect(out.replyTo).toBe('alerts@rpintelligence.app')
    expect(out.attachments).toBe(att)
  })

  it('DOT notices copy dot@', () => {
    expect(withSenderCopy({ from: 'RP Intelligence DOT <dot@rpintelligence.app>', to: 'a@x.com' }).bcc).toEqual(['dot@rpintelligence.app'])
  })

  it('does not double up when the mailbox is already a recipient', () => {
    const out = withSenderCopy({ from: 'alerts@rpintelligence.app', to: 'a@x.com', cc: ['RP <alerts@rpintelligence.app>'] })
    expect(out.bcc).toBeUndefined()
  })

  it('keeps an existing blind copy', () => {
    expect(withSenderCopy({ from: 'alerts@rpintelligence.app', to: 'a@x.com', bcc: 'z@x.com' }).bcc).toEqual(['z@x.com', 'alerts@rpintelligence.app'])
  })

  it('leaves senders with no mailbox of ours alone', () => {
    const msg = { from: 'RP Intelligence <alerts@rpsmaintenance.com>', to: 'a@x.com', replyTo: 'r@x.com' }
    expect(withSenderCopy(msg)).toBe(msg)
  })

  it('emails with a password get replies only, never a copy', () => {
    const out = withSenderCopy({ from: 'alerts@rpintelligence.app', to: 'new@x.com', replyTo: 'boss@x.com' }, { copy: false })
    expect(out.bcc).toBeUndefined()
    expect(out.replyTo).toBe('alerts@rpintelligence.app')
  })

  it('can be switched off', () => {
    process.env.RESEND_COPY_TO_SENDER = 'off'
    expect(copyMailbox('alerts@rpintelligence.app')).toBeNull()
  })
})
