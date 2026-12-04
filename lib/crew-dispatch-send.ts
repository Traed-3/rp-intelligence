/** Crew Dispatch, server side: site addresses and telling the crew. The rules are in crew-dispatch.ts. */
import { createAdminClient } from '@/lib/supabase/admin'
import { escapeHtml, sendAlertEmail, type SafeHtml } from '@/lib/email'
import { sendPushNotification } from '@/lib/push'
import { DISPATCH_COPY_TO, FOREMAN_REMINDER, MY_DISPATCH_LINK, addressLine, everyone, fmtDispatchDay, siteKey, type Dispatch, type SiteAddress } from '@/lib/crew-dispatch'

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

export function dispatchTitle(d: Dispatch): string {
  return `Dispatch ${fmtDispatchDay(d.dispatch_date)}: ${d.site_number || 'Assignment'}${d.report_time ? ` at ${d.report_time}` : ''}`
}

export function dispatchSummary(d: Dispatch): string {
  return [
    d.report_time ? `Be at the shop at ${d.report_time}.` : '',
    d.lead?.name ? `Lead: ${d.lead.name}.` : '',
    d.instructions ?? '',
  ].filter(Boolean).join(' ')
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
  ].join('')}</table>`
  return html as SafeHtml
}

/**
 * Tell the crew. Stamps the row as sent first, so a second press while the emails go out can't send twice.
 * Returns how many people were told.
 */
export async function sendDispatch(admin: Admin, d: Dispatch, sender: { id: string; email?: string | null }): Promise<{ told: number; error?: string }> {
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

  const mails = new Set<string>()
  for (const p of people) if (p.email) mails.add(p.email.toLowerCase())
  mails.add(DISPATCH_COPY_TO)
  if (sender.email) mails.add(sender.email.toLowerCase())
  for (const to of mails) {
    await sendAlertEmail({ to, subject: title, title, messageHtml, link: MY_DISPATCH_LINK }).catch(() => {})
  }
  return { told: people.length }
}
