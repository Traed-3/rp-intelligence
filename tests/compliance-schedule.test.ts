// DQF & certification daily check: which day a run belongs to (America/New_York) and when the weekly digest goes.
// The 12/2026 failure this guards: GitHub ran the "7am" schedule 8-21 hours late, so the Monday 12/14 run fired Sunday
// 21:23 ET and the next one Tuesday 03:25 ET; the digest only went on a run that landed ON Monday, so none went that week.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeDb } from './rpmail/fakes'
import type { ComplianceSettings } from '@/lib/compliance'

const sent: { to: string; subject: string }[] = []
vi.mock('resend', () => ({
  Resend: class { emails = { send: async (m: { to: string; subject: string }) => { sent.push({ to: m.to, subject: m.subject }); return { error: null } } } },
}))

const settings: ComplianceSettings = {
  company_id: 'co1', emails_enabled: true, dqf_notice_days: [60, 30, 14], cert_notice_days: [30], overdue_repeat_days: 7,
  notify_employee: false, management_emails: ['office@example.com'], dqf_management_emails: [], cert_management_emails: [],
  weekly_digest: true, digest_weekday: 1, access_profile_ids: [],
}
vi.mock('@/lib/compliance-data', () => ({ loadFiles: async () => ({ files: [], types: [], settings }) }))

const { dateET, todayET, weekdayOf, addDaysISO, digestWeekStart, digestDue } = await import('@/lib/compliance')
const { runComplianceCheck, lastDigestDate } = await import('@/lib/compliance-notices')

describe('dates are America/New_York', () => {
  it('puts a UTC timestamp on its Eastern day', () => {
    expect(dateET('2026-12-14T02:23:17Z')).toBe('2026-12-13')          // the late "Monday" run: Sunday night in Virginia
    expect(dateET('2026-12-15T08:25:45Z')).toBe('2026-12-15')
    expect(dateET('2026-12-11T04:16:38.721055+00:00')).toBe('2026-12-10') // hr_notice_log.sent_at as Supabase returns it
    expect(dateET('2026-07-01T03:30:00Z')).toBe('2026-06-30')          // summer (EDT)
    expect(dateET('2026-07-01T04:30:00Z')).toBe('2026-07-01')
  })
  it('todayET follows the clock in Eastern time', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T04:59:00Z')); expect(todayET()).toBe('2026-12-14')
    vi.setSystemTime(new Date('2026-12-15T05:00:00Z')); expect(todayET()).toBe('2026-12-15')
    vi.useRealTimers()
  })
  it('weekday and day arithmetic work on plain dates', () => {
    expect(weekdayOf('2026-12-14')).toBe(1)
    expect(weekdayOf('2026-12-13')).toBe(0)
    expect(addDaysISO('2026-12-28', 5)).toBe('2027-01-02')
    expect(addDaysISO('2027-03-01', -1)).toBe('2027-02-28')
  })
})

describe('weekly digest: once per digest week, with catch-up', () => {
  it('a digest week runs from the digest weekday through the six days after', () => {
    expect(digestWeekStart('2026-12-14', 1)).toBe('2026-12-14')
    expect(digestWeekStart('2026-12-15', 1)).toBe('2026-12-14')
    expect(digestWeekStart('2026-12-20', 1)).toBe('2026-12-14')
    expect(digestWeekStart('2026-12-13', 1)).toBe('2026-12-07')
    expect(digestWeekStart('2027-01-01', 1)).toBe('2026-12-28')
    expect(digestWeekStart('2026-12-15', 3)).toBe('2026-12-09')       // Wednesday digests
  })
  it('replays 12/13 - 12/21/2026: missed Monday goes Tuesday, then back to Monday', () => {
    const last = '2026-12-07'
    expect(digestDue('2026-12-13', 1, last)).toBe(false)              // Sunday: still the 12/07 week, already sent
    expect(digestDue('2026-12-15', 1, last)).toBe(true)               // Tuesday catch-up: 8 days old
    expect(digestDue('2026-12-16', 1, '2026-12-15')).toBe(false)      // never a second one that week
    expect(digestDue('2026-12-20', 1, '2026-12-15')).toBe(false)
    expect(digestDue('2026-12-21', 1, '2026-12-15')).toBe(true)       // next Monday, on schedule again
  })
  it('a digest 7+ days old is always due; none ever sent = due', () => {
    for (let back = 7; back <= 30; back++) {
      for (const today of ['2026-12-14', '2026-12-17', '2026-12-20', '2027-03-09']) {
        expect(digestDue(today, 1, addDaysISO(today, -back))).toBe(true)
      }
    }
    expect(digestDue('2026-12-16', 1, null)).toBe(true)
  })
  it('over two years with every Monday run missed: one digest every week, never two', () => {
    let last: string | null = '2025-12-22'
    const byWeek = new Map<string, number>()
    for (let d = '2026-01-01'; d <= '2027-12-31'; d = addDaysISO(d, 1)) {
      if (weekdayOf(d) === 1) continue                                 // the Monday run never happens
      if (digestDue(d, 1, last)) { last = d; const w = digestWeekStart(d, 1); byWeek.set(w, (byWeek.get(w) ?? 0) + 1) }
    }
    expect([...byWeek.values()].every(n => n === 1)).toBe(true)
    let weeks = 0
    for (let w = digestWeekStart('2026-01-01', 1); w <= '2027-12-31'; w = addDaysISO(w, 7)) weeks++
    expect(byWeek.size).toBe(weeks)
  })
})

describe('runComplianceCheck sends the digest on the first run of the digest week', () => {
  let db: FakeDb
  beforeEach(() => {
    db = new FakeDb()
    db.tables.hr_notice_log = [{ id: 1, company_id: 'co1', item_id: null, stage: 'digest', expiration_date: '2026-12-07', recipient: 'office@example.com', sent_at: '2026-12-08T00:24:47Z' }]
    sent.length = 0
    process.env.RESEND_API_KEY = 'test'
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => { vi.useRealTimers(); delete process.env.RESEND_API_KEY })
  const runAt = async (iso: string) => { vi.setSystemTime(new Date(iso)); return runComplianceCheck(db.client as never, 'co1') }

  it('12/13 21:23 ET sends nothing, 12/15 03:25 ET catches up, later runs that week send nothing', async () => {
    const sun = await runAt('2026-12-14T02:23:17Z')
    expect(sun.today).toBe('2026-12-13')
    expect(sun.digest).toBe(false)
    expect(sent).toHaveLength(0)

    const tue = await runAt('2026-12-15T08:25:45Z')
    expect(tue.today).toBe('2026-12-15')
    expect(tue.lastDigest).toBe('2026-12-07')
    expect(tue.digest).toBe(true)
    expect(sent).toEqual([{ to: 'office@example.com', subject: '[RPS] Weekly DQF & certification roll-up — 12/15/26' }])
    expect(await lastDigestDate(db.client as never, 'co1')).toBe('2026-12-15')

    for (const iso of ['2026-12-15T17:00:00Z', '2026-12-16T12:00:00Z', '2026-12-20T17:00:00Z']) {
      expect((await runAt(iso)).digest).toBe(false)
    }
    expect(sent).toHaveLength(1)

    const mon = await runAt('2026-12-21T12:00:00Z')                      // 7am EST Monday
    expect(mon.digest).toBe(true)
    expect(sent).toHaveLength(2)
  })

  it('a dry run (Preview) plans the digest but sends and logs nothing', async () => {
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
    const r = await runComplianceCheck(db.client as never, 'co1', { dryRun: true })
    expect(r.digest).toBe(true)
    expect(sent).toHaveLength(0)
    expect(db.tables.hr_notice_log).toHaveLength(1)
  })

  it('weekly digest off = never sent, even when overdue', async () => {
    settings.weekly_digest = false
    try {
      expect((await runAt('2026-12-15T12:00:00Z')).digest).toBe(false)
      expect(sent).toHaveLength(0)
    } finally { settings.weekly_digest = true }
  })
})
