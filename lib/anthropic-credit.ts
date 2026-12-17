/**
 * When the company's Anthropic (Claude) API credit runs out, every Claude call answers with a 400 "Your credit balance is
 * too low". Before 12/8/26 the ticket and receipt readers then marked each document `failed` and never tried it again, and
 * nobody was told: credit ran out 12/3/26 and 130 reads sat failed for four days.
 *
 * Now: a read refused for credit STAYS `pending` (with CREDIT_WAIT_NOTE in its error column) and is read by the normal
 * pg_cron passes once credit is back; the batch stops at the first refusal so it does not knock on the door for every
 * document. The outage is recorded once in `app_status` (key `anthropic_credit`): owners get a bell row, push and email
 * (alert type `anthropic_credit`, on for owners unless they untick it in Settings -> Alerts; repeated once a day while it
 * lasts) and the office logins see a banner on every page (components/credit-banner.tsx). The first Claude call that
 * works again clears it.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { sendAlertEmail } from '@/lib/email'
import { sendPushNotification } from '@/lib/push'
import { canUseSettings } from '@/lib/role-access'

export const CREDIT_ALERT = 'anthropic_credit'
export const CREDIT_STATUS_KEY = 'anthropic_credit'
/** Written into a waiting document's error column. Its extract_status stays `pending`. */
export const CREDIT_WAIT_NOTE = 'Waiting for Claude credit: the Anthropic account ran out. This reads by itself once credit is added.'
/** Shown to a person whose button press (receipt photo, site picture) was refused. */
export const CREDIT_USER_MESSAGE = 'Reading is paused: the company\'s Claude (Anthropic) credit ran out. An owner needs to add credit; fill it in by hand meanwhile.'
const REMIND_HOURS = 24
const LINK = '/settings/alerts'

export type CreditOutage = { out_since: string; last_seen: string; sources: string[]; alerted_at?: string | null }

/** True when an Anthropic error (or its message) is the empty-balance refusal. */
export function isOutOfCredit(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return /credit balance is too low/i.test(msg)
}

/** Shape-checks what is stored, so a hand edit of the row can never break a page. */
export function cleanOutage(v: unknown): CreditOutage | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const since = typeof o.out_since === 'string' && !Number.isNaN(Date.parse(o.out_since)) ? o.out_since : null
  if (!since) return null
  const last = typeof o.last_seen === 'string' && !Number.isNaN(Date.parse(o.last_seen)) ? o.last_seen : since
  const sources = Array.isArray(o.sources) ? o.sources.filter((s): s is string => typeof s === 'string').slice(0, 10) : []
  const alerted = typeof o.alerted_at === 'string' ? o.alerted_at : null
  return { out_since: since, last_seen: last, sources, alerted_at: alerted }
}

/** "Thu, 12/3, 13:02" in Eastern time (24-hour). */
export function outageWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

/** Whether an alert is due: the first time, then once a day while the outage lasts. */
export function alertDue(o: CreditOutage, now = Date.now()): boolean {
  if (!o.alerted_at) return true
  return now - Date.parse(o.alerted_at) >= REMIND_HOURS * 3_600_000
}

/** Owners get it unless their preference row has both push and email off; other Settings roles only when they ticked it. */
export function wantsCreditAlert(role: string | null, pref: { push_enabled: boolean; email_enabled: boolean } | undefined): { push: boolean; email: boolean } | null {
  if (!canUseSettings(role)) return null
  if (pref) return pref.push_enabled || pref.email_enabled || role === 'owner' ? { push: pref.push_enabled, email: pref.email_enabled } : null
  return role === 'owner' ? { push: true, email: true } : null
}

export async function getCreditOutage(admin = createAdminClient()): Promise<CreditOutage | null> {
  const { data } = await admin.from('app_status').select('value').eq('key', CREDIT_STATUS_KEY).maybeSingle()
  return cleanOutage(data?.value)
}

/**
 * Record that a Claude call was refused for credit (where: "ticket reader", "RP Assist" ...). Never throws.
 * Readers run side by side, so starting the outage and claiming the daily reminder are conditional updates: only one
 * caller wins each, and owners are alerted once.
 */
export async function noteOutOfCredit(where: string): Promise<void> {
  try {
    const admin = createAdminClient()
    const now = new Date().toISOString()
    const fresh: CreditOutage = { out_since: now, last_seen: now, sources: [where], alerted_at: now }
    const { data: started } = await admin.from('app_status').update({ value: fresh, updated_at: now })
      .eq('key', CREDIT_STATUS_KEY).is('value', null).select('key')
    let first = !!started?.length
    if (!first) {
      const { data: made } = await admin.from('app_status')
        .upsert({ key: CREDIT_STATUS_KEY, value: fresh, updated_at: now }, { onConflict: 'key', ignoreDuplicates: true }).select('key')
      first = !!made?.length
    }
    if (first) { await alertOwners(admin, fresh, true); return }

    const was = await getCreditOutage(admin)
    if (!was) return
    const next: CreditOutage = { ...was, last_seen: now, sources: was.sources.includes(where) ? was.sources : [...was.sources, where].slice(0, 10) }
    if (!alertDue(was)) {
      await admin.from('app_status').update({ value: next, updated_at: now }).eq('key', CREDIT_STATUS_KEY)
      return
    }
    next.alerted_at = now
    const claim = admin.from('app_status').update({ value: next, updated_at: now }).eq('key', CREDIT_STATUS_KEY)
    const { data: won } = await (was.alerted_at ? claim.eq('value->>alerted_at', was.alerted_at) : claim.is('value->>alerted_at', null)).select('key')
    if (won?.length) await alertOwners(admin, next, false)
  } catch (e) {
    console.error('noteOutOfCredit', e instanceof Error ? e.message.slice(0, 200) : 'error')
  }
}

/** A Claude call worked: the outage (if one was on record) is over. One small update; never throws. */
export async function clearOutOfCredit(): Promise<void> {
  try {
    const admin = createAdminClient()
    await admin.from('app_status').update({ value: null, updated_at: new Date().toISOString() })
      .eq('key', CREDIT_STATUS_KEY).not('value', 'is', null)
  } catch { /* the banner just stays until the next call */ }
}

async function alertOwners(admin: ReturnType<typeof createAdminClient>, o: CreditOutage, first: boolean) {
  const { data: people } = await admin.from('profiles').select('id, company_id, email, role').eq('is_active', true)
  const { data: prefs } = await admin.from('alert_preferences').select('profile_id, push_enabled, email_enabled').eq('alert_type', CREDIT_ALERT)
  const title = first ? 'Claude credit ran out' : 'Claude credit is still out'
  const message = `Since ${outageWhen(o.out_since)}. Ticket and receipt reading, RP Assist and photo reading are paused; nothing is lost, reads wait in line. Add credit at platform.claude.com -> Billing and they start again by themselves.`
  for (const p of people ?? []) {
    const want = wantsCreditAlert(p.role, (prefs ?? []).find(r => r.profile_id === p.id))
    if (!want) continue
    await admin.from('notifications').insert({ company_id: p.company_id, recipient_id: p.id, type: CREDIT_ALERT, title, message, link: LINK })
    if (want.push) {
      const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth_key').eq('profile_id', p.id)
      await Promise.all((subs ?? []).map(s => sendPushNotification(s, { title, message, link: LINK }).catch(() => 'failed')))
    }
    if (want.email && p.email) await sendAlertEmail({ to: p.email, subject: title, title, message, link: LINK }).catch(() => {})
  }
}
