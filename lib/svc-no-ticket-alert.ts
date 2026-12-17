/**
 * "Sent without a ticket" alert: tells the people who asked for it (Settings -> Alerts, "Ticket Email With No
 * Attachment") when a tech's email lands in rpinvoicing with no scan or photo attached.
 * Runs at the end of every invoicing sync pass (pg_cron `svc-sync-invoicing`, every 15 minutes).
 * Each email is alerted once: `parsed.no_att_alerted` on its svc_gmail_imports row holds the time it was sent.
 * The same emails are listed at /service/tickets/log?view=noticket.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { sendAlertEmail } from '@/lib/email'
import { sendPushNotification } from '@/lib/push'
import { canUseSettings } from '@/lib/role-access'

export const NO_TICKET_ALERT = 'invoicing_no_attachment'
const LINK = '/service/tickets/log?view=noticket'
const COMPANY_ID = 'f3d06874-2e21-40f3-a7d0-a1d86bad02e7' // same single company as lib/svc-gmail-sync.ts
/** Only mail from the last two days is alerted, so switching this on never floods anyone with old emails. */
const WINDOW_HOURS = 48

/**
 * Only the roles that can open Settings -> Alerts (where this alert is ticked) are ever sent it. Checked at send time,
 * so a preference row saved by anyone else, or left over after a role change, delivers nothing.
 */
export const mayReceiveNoTicketAlert = (role: string | null | undefined) => canUseSettings(role ?? null)

/** A tech's own new email, not a reply, not a truck-log style note ("11/9/2026 JCC"), not an automated sender. */
export function isTicketlessCandidate(sender: string | null, subject: string | null): boolean {
  const from = (sender ?? '').toLowerCase()
  if (!from || /rpinvoicing|no-?reply|service-now|mailer-daemon|postmaster/.test(from)) return false
  const s = (subject ?? '').trim()
  if (/^(re|aw):/i.test(s)) return false
  if (/^(fwd?:\s*)*\d{1,2}\/\d{1,2}\/\d{2,4}/i.test(s)) return false
  return true
}

function when(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

export async function alertTicketlessEmails(): Promise<{ found: number; alerted: number; recipients: number }> {
  const admin = createAdminClient()
  const out = { found: 0, alerted: 0, recipients: 0 }
  const since = new Date(Date.now() - WINDOW_HOURS * 3_600_000).toISOString()
  const { data: rows } = await admin.from('svc_gmail_imports')
    .select('id, sender, subject, received_at, parsed')
    .eq('company_id', COMPANY_ID).eq('mailbox', 'rpinvoicing').eq('has_attachments', false)
    .is('parsed->>no_att_alerted', null).gte('received_at', since)
    .order('received_at', { ascending: true }).limit(25)
  const fresh = (rows ?? []).filter(r => isTicketlessCandidate(r.sender, r.subject))
  out.found = fresh.length
  if (!fresh.length) return out

  // Who asked for it: anyone with push or email ticked for this alert.
  const { data: prefs } = await admin.from('alert_preferences')
    .select('profile_id, email_enabled, push_enabled')
    .eq('company_id', COMPANY_ID).eq('alert_type', NO_TICKET_ALERT)
    .or('push_enabled.eq.true,email_enabled.eq.true')
  const ids = (prefs ?? []).map(p => p.profile_id)
  const { data: found } = ids.length
    ? await admin.from('profiles').select('id, email, role, is_active').in('id', ids).eq('company_id', COMPANY_ID).eq('is_active', true)
    : { data: [] as { id: string; email: string | null; role: string | null; is_active: boolean }[] }
  const people = (found ?? []).filter(p => mayReceiveNoTicketAlert(p.role))
  const allowed = people.map(p => p.id)
  const { data: subs } = allowed.length
    ? await admin.from('push_subscriptions').select('profile_id, endpoint, p256dh, auth_key').in('profile_id', allowed)
    : { data: [] as { profile_id: string; endpoint: string; p256dh: string; auth_key: string }[] }
  out.recipients = people.length

  // Names for the senders, so the alert says "Tristin Dondero" instead of an address.
  const addrs = [...new Set(fresh.map(r => (r.sender ?? '').toLowerCase()))]
  const { data: senders } = await admin.from('profiles').select('email, full_name').in('email', addrs)
  const nameOf = (addr: string | null) =>
    senders?.find(p => (p.email ?? '').toLowerCase() === (addr ?? '').toLowerCase())?.full_name || (addr ?? 'Someone').split('@')[0]

  for (const row of fresh) {
    const title = 'Ticket email with no attachment'
    const message = `${nameOf(row.sender)}: ${(row.subject ?? '(no subject)').trim()} (${when(row.received_at)})`
    for (const person of people) {
      const pref = prefs?.find(p => p.profile_id === person.id)
      await admin.from('notifications').insert({ company_id: COMPANY_ID, recipient_id: person.id, type: NO_TICKET_ALERT, title, message, link: LINK })
      if (pref?.push_enabled) {
        await Promise.all((subs ?? []).filter(s => s.profile_id === person.id)
          .map(s => sendPushNotification(s, { title, message, link: LINK }).catch(() => 'failed')))
      }
      if (pref?.email_enabled && person.email) {
        await sendAlertEmail({ to: person.email, subject: title, title, message, link: LINK }).catch(() => {})
      }
    }
    // Marked even when nobody has the alert switched on, so turning it on later starts from that moment.
    await admin.from('svc_gmail_imports')
      .update({ parsed: { ...((row.parsed as object) ?? {}), no_att_alerted: new Date().toISOString() } }).eq('id', row.id)
    out.alerted++
  }
  return out
}
