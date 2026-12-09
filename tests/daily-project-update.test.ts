import { describe, expect, it } from 'vitest'
import { outsideAddresses, attachmentName, manHours, missingForSave, parseRecipients, shortDate, updateBody, updateSubject, DAILY_UPDATE_EMAIL_TO } from '@/lib/daily-project-update'
import { siteKeysFromSubject } from '@/lib/job-email-feed'

describe('daily project update: subject', () => {
  it('reads like the crews type it', () => {
    expect(updateSubject('SU-8001', 'SU-8001-26', 'day 15')).toBe('SU-8001 update day 15')
    expect(updateSubject('40305', '40305-26', null)).toBe('40305 update')
    expect(updateSubject('36081', null, 'Update: RUL drop tube')).toBe('36081 update RUL drop tube')
    expect(updateSubject(null, '29104-26A', '  ')).toBe('29104-26A update')
  })
  it('the mail reader would find the same site in it', () => {
    expect(siteKeysFromSubject(updateSubject('SU-8001', null, 'day 15'))).toEqual(['SU-8001'])
    expect(siteKeysFromSubject(updateSubject('40305', null, null))).toEqual(['40305'])
  })
})

describe('daily project update: who it goes to', () => {
  it('starts as the Construction Department mailbox', () => {
    expect(parseRecipients(DAILY_UPDATE_EMAIL_TO)).toEqual({ to: ['econstruction.rp@gmail.com'], bad: [] })
  })
  it('splits, drops repeats and names what is not an address', () => {
    const r = parseRecipients('econstruction.rp@gmail.com, A@b.com; a@b.com\nnot-an-address')
    expect(r.to).toEqual(['econstruction.rp@gmail.com', 'A@b.com'])
    expect(r.bad).toEqual(['not-an-address'])
    expect(parseRecipients('').to).toEqual([])
  })
})

describe('daily project update: the message', () => {
  const base = {
    siteNumber: 'SU-9414', jobNumber: 'SU-9414-26', scope: 'person hit pump 3 and 4', about: null, workDate: '2026-12-09',
    work: '- Removed hit dispenser from island', stillToDo: null, returnNeeded: false, techs: [], notes: null, sentBy: 'Pat Tech',
    updateNumber: 'DU-2026-0412', photoCount: 0, hasTicket: false,
  }
  it('leads with the work and says no return trip', () => {
    const b = updateBody(base)
    expect(b.startsWith('- Removed hit dispenser from island')).toBe(true)
    expect(b).toContain('Return trip needed: No')
    expect(b).toContain('Date: 12/9/26')
    expect(b).toContain('Job: SU-9414-26 - person hit pump 3 and 4')
    expect(b).toContain('Sent from RP Intelligence, Forms > Daily Project Update (DU-2026-0412)')
  })
  it('shouts a return trip, lists the crew and what is attached', () => {
    const b = updateBody({ ...base, returnNeeded: true, stillToDo: 'Install new dispenser', techs: [{ name: 'Pat Tech', hours: 8 }, { name: 'Sam Hand', hours: 7.5 }], photoCount: 6, hasTicket: true, leftOff: 1 })
    expect(b).toContain('RETURN TRIP NEEDED\nInstall new dispenser')
    expect(b).toContain('Crew: Pat Tech 8 hrs, Sam Hand 7.5 hrs')
    expect(b).toContain('Man-hours: 15.5')
    expect(b).toContain('Attached: 5 photos and the ticket')
    expect(b).toContain('1 more photo is on the job')
  })
  it('never carries a dollar figure it was not given', () => {
    expect(updateBody(base)).not.toMatch(/\$/)
  })
})

describe('daily project update: small rules', () => {
  it('dates and file names', () => {
    expect(shortDate('2026-01-05')).toBe('1/5/26')
    expect(attachmentName('SU-8001', '2026-12-09', 'photo', 2, 'jpg')).toBe('SU-8001 12-9-26 photo 2.jpg')
    expect(attachmentName('Wawa 680', '2026-12-09', 'ticket', 0, 'pdf')).toBe('Wawa 680 12-9-26 ticket.pdf')
  })
  it('man-hours and what is needed to save', () => {
    expect(manHours([{ name: 'a', hours: 8 }, { name: 'b', hours: 7.25 }])).toBe(15.25)
    expect(missingForSave({ jobId: null, work: ' ', techCount: 0, returnNeeded: true, stillToDo: '' })).toHaveLength(3)
    expect(missingForSave({ jobId: 'x', work: 'did it', techCount: 0, returnNeeded: false, stillToDo: null })).toEqual([])
  })
})

describe('daily project update: company mail only', () => {
  const staff = ['Boss@proton.me', 'jsmith.rp@gmail.com']
  it('lets the Construction Department mailbox, the company domain and logins through', () => {
    expect(outsideAddresses(['econstruction.rp@gmail.com', 'E.Construction.RP+x@googlemail.com', 'jsmith.rp@gmail.com', 'a@rappahannockpetroleum.com', 'boss@proton.me'], staff)).toEqual([])
  })
  it('refuses everyone else, look-alike .rp Gmail addresses included', () => {
    const out = ['someone@gmail.com', 'evil.rp@gmail.com', 'jsmith.rp@gmail.com.evil.com', 'a@rappahannockpetroleum.com.evil.com', 'boss@protonme.com']
    expect(outsideAddresses(out, staff)).toEqual(out)
  })
})
