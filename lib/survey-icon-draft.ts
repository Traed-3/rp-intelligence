import { createAdminClient } from '@/lib/supabase/admin'
import { IS_DEMO } from '@/lib/demo'
import { escapeHtml } from '@/lib/email'
import { gmail } from '@/lib/rpmail/gmail'
import { buildRaw } from '@/lib/rpmail/mime'
import type { OrderDraft } from '@/lib/order-email'

/**
 * The ICON survey email, put in the Construction Department mailbox's Drafts with the survey PDF attached, the way
 * Trae's ICON rules say (10/5/26 and 12/9/26): To ICON tech support, BCC econstruction, "Icon Team:", the mailbox's own
 * Gmail signature and no person's name. A draft only: nothing is ever sent from here. It uses RPMail's sign-in for the
 * mailbox, so it works whenever RPMail can open econstruction.
 */
export const ICON_DRAFT_MAILBOX = 'econstruction.rp@gmail.com'
export const ICON_DRAFTS_URL = `https://mail.google.com/mail/?authuser=${ICON_DRAFT_MAILBOX}#drafts`
/** Used only when Gmail will not hand over the mailbox's signature. */
const FALLBACK_SIGNATURE = ['Rappahannock Petroleum', 'Construction department', 'Fax#: 540-869-5406', 'Office#: 540-869-5033']

export type IconGmailDraft = { id: string; mailbox: string; created_at: string }

async function mailbox(companyId: string): Promise<{ id: string; address: string; send_name: string | null } | null> {
  if (IS_DEMO) return null
  const { data } = await createAdminClient().from('rpmail_mailboxes').select('id, address, send_name')
    .eq('company_id', companyId).eq('address', ICON_DRAFT_MAILBOX).eq('provider', 'gmail').not('token_secret_id', 'is', null).limit(1)
  return (data?.[0] as { id: string; address: string; send_name: string | null } | undefined) ?? null
}

async function signatureHtml(boxId: string): Promise<string | null> {
  try {
    const r = await gmail<{ sendAs?: { isPrimary?: boolean; isDefault?: boolean; signature?: string }[] }>(boxId, 'settings/sendAs', { tries: 1 })
    const s = (r?.sendAs ?? []).find(x => x.isDefault) ?? (r?.sendAs ?? []).find(x => x.isPrimary)
    return s?.signature?.trim() || null
  } catch { return null }
}

/** Remove a draft this module made earlier (a survey reopened and finished again). Never throws. */
export async function removeIconDraft(companyId: string, draftId: string): Promise<void> {
  try {
    const box = await mailbox(companyId)
    if (box) await gmail(box.id, 'drafts/' + encodeURIComponent(draftId), { method: 'DELETE', tries: 1 })
  } catch { /* already sent or deleted by hand */ }
}

export async function createIconDraft(companyId: string, d: OrderDraft, file: { name: string; data: Buffer }): Promise<{ ok: true; draft: IconGmailDraft } | { ok: false; error: string }> {
  try {
    const box = await mailbox(companyId)
    if (!box) return { ok: false, error: 'RPMail is not signed in to econstruction' }
    const sig = await signatureHtml(box.id)
    const text = [d.body, '', '--', ...FALLBACK_SIGNATURE].join('\n')
    const html = `<div dir="ltr">${escapeHtml(d.body).replace(/\n/g, '<br>')}</div><br><div class="gmail_signature" data-smartmail="gmail_signature">${sig ?? FALLBACK_SIGNATURE.map(escapeHtml).join('<br>')}</div>`
    const to = d.to.split(',').map(x => x.trim()).filter(Boolean)
    let raw = buildRaw({ fromName: box.send_name ?? '', fromAddr: box.address, to, cc: d.cc, subject: d.subject, body: text, html, files: [{ name: file.name, type: 'application/pdf', data: file.data }] })
    // buildRaw has no Bcc line; the ICON rules want econstruction blind-copied on every draft.
    if (d.bcc?.length) raw = Buffer.from(Buffer.from(raw, 'base64url').toString('utf8').replace('\r\nSubject: ', `\r\nBcc: ${d.bcc.join(', ')}\r\nSubject: `), 'utf8').toString('base64url')
    const r = await gmail<{ id?: string }>(box.id, 'drafts', { method: 'POST', body: { message: { raw } }, tries: 2 })
    if (!r?.id) return { ok: false, error: 'Gmail did not save the draft' }
    return { ok: true, draft: { id: r.id, mailbox: box.address, created_at: new Date().toISOString() } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
