import { describe, expect, it } from 'vitest'
import { parseAddrs, findSite, findPo, isBulk, subjectKey, asksForSomething, senderConfirmed, AUTH_SERVERS } from '@/lib/rpmail/parse'
import { headerMap } from '@/lib/rpmail/gmail'
import { pricingGuard, cleanRecipients, buildRaw } from '@/lib/rpmail/mime'
import { sanitizeHtml, groupThreads } from '@/lib/rpmail/mail-ops'
import { mayGrant } from '@/lib/rpmail/access'
import { moveBoxTo } from '@/lib/rpmail/order'

describe('reading headers', () => {
  it('splits names and addresses, commas inside quotes included', () => {
    expect(parseAddrs('"Smith, Jo" <Jo@X.com>, bob@y.com; nonsense')).toEqual([{ name: 'Smith, Jo', addr: 'jo@x.com' }, { name: '', addr: 'bob@y.com' }])
  })
  it('picks out site and PO numbers', () => {
    const known = new Set(['34006'])
    expect(findSite('SU-8001 sump survey', '', known)).toBe('SU-8001')
    expect(findSite('Update 34006', '', known)).toBe('34006')
    expect(findSite('Total 34006.50', '', known)).toBeNull()
    expect(findSite('Sheetz #259 canopy', '', known)).toBe('Sheetz 259')
    expect(findPo('Please use PO# 24275')).toBe('24275')
    expect(findPo('no number here')).toBeNull()
  })
  it('knows a newsletter from a person, and a question from a statement', () => {
    expect(isBulk({ 'list-unsubscribe': '<x>' }, 'a@b.com')).toBe(true)
    expect(isBulk({}, 'no-reply@b.com')).toBe(true)
    expect(isBulk({}, 'pat@vendor.com')).toBe(false)
    expect(asksForSomething('Can you send the permit?')).toBe(true)
    expect(asksForSomething('Thanks, got it.')).toBe(false)
    expect(subjectKey('RE: Fwd: [External] Parts  order')).toBe('parts order')
  })
})

describe('was it really from that sender? (Always show pictures, 12/4/26)', () => {
  const gm = 'mx.google.com; ', G = AUTH_SERVERS.gmail, P = AUTH_SERVERS.proton
  const ok = (h: string, from = 'pat@vendor.com', s: readonly string[] = G) => senderConfirmed(h, from, s)
  it('says yes only when the mailbox\'s own provider confirmed the From domain', () => {
    expect(ok(gm + 'dkim=pass header.i=@vendor.com header.s=s1 header.b=abc; spf=pass (google.com: domain of pat@vendor.com designates 1.2.3.4 as permitted sender) smtp.mailfrom=pat@vendor.com; dmarc=pass (p=NONE sp=NONE dis=NONE) header.from=vendor.com')).toBe(true)
    expect(ok(gm + 'dmarc=pass (p=REJECT) header.from=vendor.com', 'Pat@Vendor.com')).toBe(true)
    expect(ok(gm + 'dkim=pass header.d=mail.vendor.com')).toBe(true)      // signed by a part of their own domain
    expect(ok(gm + 'spf=pass smtp.mailfrom=bounce@em.vendor.com')).toBe(true)
    expect(ok(gm + 'dmarc=pass header.from="vendor.com"')).toBe(true)     // a quoted value
    expect(ok('mail.protonmail.ch; dkim=pass (Good 2048 bit rsa-sha256 signature) header.d=vendor.com header.a=rsa-sha256', 'pat@vendor.com', P)).toBe(true)
  })
  it('says no to a fake: checks failed, or passed for someone else', () => {
    expect(ok(gm + 'dkim=fail header.i=@vendor.com; spf=softfail smtp.mailfrom=x@evil.io; dmarc=fail (p=NONE) header.from=vendor.com')).toBe(false)
    expect(ok(gm + 'dkim=pass header.i=@evil.io; spf=pass smtp.mailfrom=x@evil.io; dmarc=fail header.from=vendor.com')).toBe(false)
    expect(ok(gm + 'dkim=pass header.d=vendor.com.evil.io')).toBe(false)   // only looks like their domain
    expect(ok(gm + 'dkim=pass header.d=notvendor.com')).toBe(false)
    expect(ok(gm + 'dmarc=pass')).toBe(false)                              // DMARC must name the From domain itself
    expect(ok(gm + 'dmarc=pass header.from=mail.vendor.com')).toBe(false)  // ...exactly
    expect(ok(gm + 'spf=pass smtp.helo=vendor.com')).toBe(false)           // the server's greeting name proves nothing about From
    expect(ok(gm + 'dkim=pass header.d=vendor.com!evil')).toBe(false)      // not a plain domain name
    expect(ok(undefined as never)).toBe(false)
    expect(ok(gm + 'dmarc=pass header.from=vendor.com', '')).toBe(false)
  })
  it('trusts only a header the mailbox\'s own provider wrote', () => {
    expect(ok('dmarc=pass header.from=vendor.com')).toBe(false)                          // no server named
    expect(ok('evil.io; dmarc=pass header.from=vendor.com')).toBe(false)                 // a server that is not Gmail
    expect(ok('mail.protonmail.ch; dmarc=pass header.from=vendor.com')).toBe(false)      // Proton's name on a Gmail mailbox
    expect(ok(gm + 'dmarc=pass header.from=vendor.com', 'pat@vendor.com', P)).toBe(false) // Gmail's name on a Proton mailbox
  })
  it('reads the header the way the standard does: quotes kept whole, comments dropped, broken headers refused', () => {
    expect(ok(gm + '(dmarc=pass header.from=vendor.com) none')).toBe(false)                                  // a remark is not a result
    expect(ok(gm + 'none (a (nested) remark; dmarc=pass header.from=vendor.com)')).toBe(false)                // nested remarks are remarks too
    expect(ok(gm + 'spf=fail smtp.mailfrom="x@evil.io; dmarc=pass header.from=vendor.com"')).toBe(false)     // a ";" inside quotes does not start a result
    expect(ok(gm + 'dkim=fail header.d="evil.io; dmarc=pass header.from=vendor.com')).toBe(false)            // a quote that never closes
    expect(ok(gm + 'dkim=fail (unclosed remark; dmarc=pass header.from=vendor.com')).toBe(false)             // a remark that never closes
  })
  it('reads only the topmost Authentication-Results, the one the receiving server added above what the sender wrote', () => {
    const h = headerMap({ headers: [{ name: 'Authentication-Results', value: gm + 'dmarc=fail header.from=vendor.com' }, { name: 'From', value: 'pat@vendor.com' }, { name: 'Authentication-Results', value: gm + 'dmarc=pass header.from=vendor.com' }] } as never)
    expect(ok(h['authentication-results'])).toBe(false)
  })
})

describe('what may go out', () => {
  const none = new Set(['econstruction.rp@gmail.com'])
  it('pricing guard', () => {
    expect(() => pricingGuard('me@gmail.com', ['econstruction.rp@gmail.com'], 'the quote is ready', none)).toThrow(/Blocked/)
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['x@y.com'], 'total $ 500', none)).toThrow(/Blocked/)
    expect(() => pricingGuard('me@gmail.com', ['customer@y.com'], 'the quote is $500', none)).not.toThrow()
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['x@y.com'], 'crew on site at 7', none)).not.toThrow()
  })
  it('recipients are checked', () => {
    expect(cleanRecipients('a@b.com; c@d.com', '', true)).toEqual({ to: ['a@b.com', 'c@d.com'], cc: [] })
    expect(() => cleanRecipients('', '', true)).toThrow()
    expect(() => cleanRecipients('a@b', '', true)).toThrow()
  })
  it('builds a message nobody can add headers to', () => {
    const raw = Buffer.from(buildRaw({ fromName: 'A "B"', fromAddr: 'a@b.com', to: ['c@d.com'], cc: [], subject: 'Héllo', body: 'x', files: [{ name: 'a"\r\nBcc: z@z.com.pdf', type: 'bad type', data: Buffer.from('1') }] }), 'base64url').toString()
    expect(raw).not.toMatch(/^Bcc:/m)
    expect(raw).toContain('Content-Type: application/octet-stream')
    expect(raw).toContain('Subject: =?UTF-8?B?')
    expect(() => buildRaw({ fromName: '', fromAddr: 'a@b.com', to: ['c@d.com'], cc: [], subject: 'x\nBcc: z@z.com', body: 'x' })).toThrow()
  })
})

describe('showing mail safely', () => {
  it('removes scripts, frames, forms and inline handlers', () => {
    const out = sanitizeHtml('<p onclick="x()">hi</p><script>bad()</script><iframe src="x"></iframe><form action="/x"><a href="javascript:bad()">l</a></form><SCRIPT src=x></SCRIPT>')
    expect(out).not.toMatch(/<script|<iframe|<form|onclick|javascript:/i)
    expect(out).toContain('hi')
  })
  it('groups a conversation into one line, bold if anything in it is unread', () => {
    const row = (id: string, unread: boolean) => ({ mailbox_id: 'm', gmail_id: id, thread_id: 't', date: '2026-11-20T10:00:00Z', from_name: 'a', from_addr: 'a@b.com', to_addrs: '', subject: 's', snippet: '', unread, starred: false, has_att: false, in_inbox: true, sent: false, site: null, po: null })
    const g = groupThreads([row('2', false), row('1', true)])
    expect(g).toHaveLength(1); expect(g[0]).toMatchObject({ id: '2', count: 2, unread: true })
  })
})

describe('who may be given a shared mailbox', () => {
  it('techs and shop logins only get mailboxes the crew reads', () => {
    expect(mayGrant('construction_tech', { kind: 'shared', crew_reads: false })).toBe(false)
    expect(mayGrant('shop_employee', { kind: 'shared', crew_reads: true })).toBe(true)
    expect(mayGrant('manager', { kind: 'shared', crew_reads: false })).toBe(true)
    expect(mayGrant('owner', { kind: 'personal', crew_reads: false })).toBe(false)
  })
})

describe('push device addresses', () => {
  it('only the real push services are accepted', async () => {
    const { isPushEndpoint } = await import('@/lib/push')
    for (const ok of ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-by3p.notify.windows.com/w/?token=x'])
      expect(isPushEndpoint(ok), ok).toBe(true)
    for (const bad of ['http://web.push.apple.com/abc', 'https://169.254.169.254/latest', 'https://localhost/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://a@push.apple.com/x', 'https://web.push.apple.com:8443/x', 'nope', null])
      expect(isPushEndpoint(bad), String(bad)).toBe(false)
  })
})

describe('moving a mailbox in the mail window menu (Trae, 12/9/26)', () => {
  const boxes = ['a', 'b', 'c', 'd']
  it('puts the mailbox just before or just after the one it was dropped on', () => {
    expect(moveBoxTo(boxes, boxes, 'd', 'a', false)).toEqual(['d', 'a', 'b', 'c'])   // to the top
    expect(moveBoxTo(boxes, boxes, 'a', 'd', true)).toEqual(['b', 'c', 'd', 'a'])    // to the bottom
    expect(moveBoxTo(boxes, boxes, 'a', 'c', false)).toEqual(['b', 'a', 'c', 'd'])   // down, in front of c
    expect(moveBoxTo(boxes, boxes, 'd', 'b', true)).toEqual(['a', 'b', 'd', 'c'])    // up, behind b
    expect(moveBoxTo(boxes, boxes, 'b', 'b', true)).toEqual(boxes)                    // dropped on itself: nothing moves
    expect(moveBoxTo(boxes, boxes, 'x', 'b', true)).toEqual(boxes)                    // not one of theirs: nothing moves
  })
  it('leaves the dashboard blocks where they were, and keeps mailboxes not saved yet', () => {
    const saved = ['plate', 'a', 'needs', 'b', 'gone', 'c']   // d is new (not saved yet); 'gone' is a mailbox they lost
    expect(moveBoxTo(saved, boxes, 'd', 'a', false)).toEqual(['plate', 'd', 'needs', 'a', 'gone', 'b', 'c'])
    expect(moveBoxTo([], boxes, 'c', 'a', false)).toEqual(['c', 'a', 'b', 'd'])
  })
})

describe('a person\'s own settings', () => {
  it('knows when a day starts in each time zone, including the days the clocks change', async () => {
    const { dayStartIn, inQuietHours, hourIn } = await import('@/lib/rpmail/prefs')
    expect(dayStartIn('2026-11-23')).toBe('2026-11-23T05:00:00.000Z')                              // Eastern, winter
    expect(dayStartIn('2026-07-01')).toBe('2026-07-01T04:00:00.000Z')                              // Eastern, summer
    expect(dayStartIn('2026-03-08')).toBe('2026-03-08T05:00:00.000Z')                              // clocks go forward later that morning
    expect(dayStartIn('2026-11-01')).toBe('2026-11-01T04:00:00.000Z')                              // clocks go back later that morning
    expect(dayStartIn('2026-11-23', 0, 'America/Los_Angeles')).toBe('2026-11-23T08:00:00.000Z')
    expect(dayStartIn('2026-07-01', 0, 'America/Chicago')).toBe('2026-07-01T05:00:00.000Z')
    expect(dayStartIn('2026-07-01', 0, 'America/Phoenix')).toBe('2026-07-01T07:00:00.000Z')         // Arizona keeps one time all year
    expect(dayStartIn('2026-12-31', 1, 'Pacific/Honolulu')).toBe('2027-01-01T10:00:00.000Z')
    const quiet = { quiet_from: '21:00', quiet_to: '06:00' }
    const at = new Date('2026-11-24T03:30:00Z')                                                    // 10:30 PM Eastern, 7:30 PM Pacific
    expect(inQuietHours(quiet, at)).toBe(true)
    expect(inQuietHours(quiet, at, 'America/Los_Angeles')).toBe(false)
    expect(hourIn('America/New_York', at)).toBe(22)
    expect(hourIn('Pacific/Honolulu', at)).toBe(17)
  })
})

describe('pricing guard and vendors', () => {
  const crew = new Set(['econstruction.rp@gmail.com'])
  it('lets the ICON survey email go out from the Construction Department mailbox', () => {
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['techsupport@icontainment.com'], 'SU-8001 ICON Material Quote', crew)).not.toThrow()
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['techsupport@icontainment.com', 'orders@icontainment.com'], 'Quote - Order $459.00', crew)).not.toThrow()
  })
  it('still blocks pricing when anyone else is on it', () => {
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['techsupport@icontainment.com', 'someone@customer.com'], 'Material Quote', crew)).toThrow(/Blocked/)
    expect(() => pricingGuard('econstruction.rp@gmail.com', ['someone@noticontainment.com'], 'Material Quote', crew)).toThrow(/Blocked/)
    expect(() => pricingGuard('econstruction.rp@gmail.com', [], 'Material Quote', crew)).toThrow(/Blocked/)
  })
})
