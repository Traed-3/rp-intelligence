/** Crew Dispatch, server side: site addresses and telling the crew. The rules are in crew-dispatch.ts. */
import { createAdminClient } from '@/lib/supabase/admin'
import { escapeHtml, sendAlertEmail, type SafeHtml } from '@/lib/email'
import { sendPushNotification } from '@/lib/push'
import { DISPATCH_COPY_TO, FOREMAN_REMINDER, MY_DISPATCH_LINK, addressLine, dispatchSummary, dispatchTitle, everyone, fmtDispatchDay, siteKey, type Dispatch, type SiteAddress } from '@/lib/crew-dispatch'

type Admin = ReturnType<typeof createAdminClient>

/** Site number → address, from the site list. */
export async function loadSiteAddresses(admin: Admin, companyId: string, siteNumbers: string[]): Promise<Map<string, SiteAddress>> {
  const wanted = new Set(siteNumbers.map(siteKey).filter(Boolean))
  const out = new Map<string, SiteAddress>()
  if (!wanted.size) return out
  for (let from = 0; from < 10000; from += 1000) {
    const { data } = await admin.from('con_sites').select('site_number, address, city, state').eq('company_id', companyId).order('site_number').range(from, from + 999)
    for (const s of data ?? []) {
      const k = siteKey(s.site_number)
      if (wanted.has(k) && !out.has(k)) out.set(k, { address: s.address, city: s.city, state: s.state })
    }
    if (!data || data.length < 1000) break
  }
  return out
}

function row(label: string, value: string): string {
  if (!value) return ''
  return `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#6b7280;font-size:13px;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:6px 0;font-size:15px;color:#111827">${escapeHtml(value)}</td></tr>`
}

export function dispatchEmailHtml(d: Dispatch, addr?: SiteAddress | null): SafeHtml {
  const html = `<table style="border-collapse:collapse">${[
    row('Date', fmtDispatchDay(d.dispatch_date)),
    row('Site', d.site_number),
    row('Address', addressLine(addr)),
    row('Shop spot time', d.report_time ?? ''),
    row('Foreman / Lead', d.lead?.name ?? ''),
    row('Team', (d.crew ?? []).map(p => p.name).join(', ')),
    row('Truck / Trailer / Equipment', (d.equipment ?? []).join(', ')),
    row('Tools / Parts / Supplies', (d.tools ?? []).join(', ')),
    row('Instructions', d.instructions ?? ''),
    row('Goals for the day', d.goals ?? ''),
    row('Foreman reminder', d.foreman_reminder ? FOREMAN_REMINDER : ''),
    row('CC', (d.cc ?? []).map(p => p.name).join(', ')),
  ].join('')}</table>`
  return html as SafeHtml
}

/**
 * Tell the crew. Stamps the row as sent first, so a second press while the emails go out can't send twice.
 * Returns how many people were told.
 */
export async function sendDispatch(admin: Admin, d: Dispatch, sender: { id: string; email?: string | null }): Promise<{ told: number; copied?: number; error?: string }> {
  const people = everyone(d)
  if (!people.length) return { told: 0, error: 'Pick a lead or at least one team member first.' }

  const stamp = new Date().toISOString()
  const { error } = await admin.from('con_dispatches').update({ dispatched_at: stamp, dispatched_by: sender.id, updated_at: stamp }).eq('id', d.id).eq('company_id', d.company_id)
  if (error) return { told: 0, error: error.message }

  const addr = (await loadSiteAddresses(admin, d.company_id, [d.site_number])).get(siteKey(d.site_number))
  const title = dispatchTitle(d)
  const message = dispatchSummary(d)
  const messageHtml = dispatchEmailHtml(d, addr)

  const ids = people.map(p => p.profile_id).filter((x): x is string => !!x)
  if (ids.length) {
    await admin.from('notifications').insert(ids.map(id => ({ company_id: d.company_id, recipient_id: id, type: 'crew_dispatch', title, message, link: MY_DISPATCH_LINK })))
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth_key').in('profile_id', ids)
    await Promise.all((subs ?? []).map(s => sendPushNotification(s, { title, message, link: MY_DISPATCH_LINK }).catch(() => 'failed')))
  }

  // CC (Trae, 12/8/26): office staff and managers picked on the card get the same email and a bell that opens the day.
  const onCrew = new Set(ids)
  const cc = (d.cc ?? []).filter(p => p?.name && !(p.profile_id && onCrew.has(p.profile_id)))
  const ccIds = [...new Set(cc.map(p => p.profile_id).filter((x): x is string => !!x && x !== sender.id))]
  if (ccIds.length) {
    const dayLink = `/construction/dispatch?date=${d.dispatch_date}`
    await admin.from('notifications').insert(ccIds.map(id => ({ company_id: d.company_id, recipient_id: id, type: 'crew_dispatch', title: `CC: ${title}`, message, link: dayLink })))
  }

  const mails = new Set<string>()
  for (const p of people) if (p.email) mails.add(p.email.toLowerCase())
  for (const p of cc) if (p.email) mails.add(p.email.toLowerCase())
  // The Construction Department mailbox is NOT copied on each card: it gets one email for the whole day (sendDayCopy).
  mails.delete(DISPATCH_COPY_TO)
  if (sender.email && sender.email.toLowerCase() !== DISPATCH_COPY_TO) mails.add(sender.email.toLowerCase())
  for (const to of mails) {
    await sendAlertEmail({ to, subject: title, title, messageHtml, link: MY_DISPATCH_LINK }).catch(() => {})
  }
  return { told: people.length, copied: cc.length }
}

/**
 * The Construction Department mailbox's copy: ONE email per dispatch day (Trae, 12/4/26), listing every crew card of that
 * day. It goes with the first dispatch of the day; re-sends of a card it already listed do not email it again. When a crew
 * card made AFTER that email is dispatched, the mailbox gets an updated email with the whole day (Trae, 12/9/26: the
 * second crew of the day was never in the email). The row in con_dispatch_day_copies is the claim, so two presses at
 * once still send one email.
 */
export async function sendDayCopy(admin: Admin, companyId: string, date: string): Promise<boolean> {
  const { data: claimed } = await admin.from('con_dispatch_day_copies').upsert({ company_id: companyId, dispatch_date: date }, { onConflict: 'company_id,dispatch_date', ignoreDuplicates: true }).select('dispatch_date')
  const first = !!claimed?.length

  const { data: rows } = await admin.from('con_dispatches').select('*').eq('company_id', companyId).eq('dispatch_date', date).order('sort_order').order('created_at')
  const cards = (rows ?? []) as Dispatch[]
  if (first && !cards.length) {
    await admin.from('con_dispatch_day_copies').delete().eq('company_id', companyId).eq('dispatch_date', date)   // nothing to send: give the day back
    return false
  }
  if (!first) {
    // Already emailed today: only go again for a dispatched crew the last email could not have listed.
    const { data: copy } = await admin.from('con_dispatch_day_copies').select('sent_at').eq('company_id', companyId).eq('dispatch_date', date).maybeSingle()
    if (!copy?.sent_at) return false
    const last = new Date(copy.sent_at).getTime()
    if (!cards.some(c => c.dispatched_at && new Date(c.created_at).getTime() > last)) return false
    const { data: again } = await admin.from('con_dispatch_day_copies').update({ sent_at: new Date().toISOString() }).eq('company_id', companyId).eq('dispatch_date', date).eq('sent_at', copy.sent_at).select('dispatch_date')
    if (!again?.length) return false
  }
  const addresses = await loadSiteAddresses(admin, companyId, cards.map(c => c.site_number))
  const head = (c: Dispatch) => `<h3 style="margin:22px 0 6px;font-size:16px;color:#111827">${escapeHtml(c.site_number || 'Assignment')}${c.dispatched_at ? '' : ' <span style="font-weight:400;color:#b45309">(not dispatched yet)</span>'}</h3>`
  const messageHtml = cards.map(c => head(c) + dispatchEmailHtml(c, addresses.get(siteKey(c.site_number)))).join('') as SafeHtml
  const title = `${first ? 'Crew dispatch' : 'Updated crew dispatch'} for ${fmtDispatchDay(date)}: ${cards.length} ${cards.length === 1 ? 'crew' : 'crews'}`
  await sendAlertEmail({ to: DISPATCH_COPY_TO, subject: title, title, messageHtml, link: `/construction/dispatch?date=${date}` }).catch(() => {})
  return true
}
