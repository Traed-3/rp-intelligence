/**
 * Sends a finished training record's certificate (lib/training-certificate.ts) to the Construction Department mailbox.
 * Called right after the record becomes complete (signTraining / saveTrainingPractical, through next/server `after`),
 * by the office's Send button on Training records, and every hour by the catch-up (/api/training/certificates,
 * pg_cron `training-certificates`) for any completed record whose email did not go. Never throws.
 * The claim (certificate_claimed_at) keeps two of those from sending the same certificate twice.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { IS_DEMO } from '@/lib/demo'
import { sendDocumentEmail } from '@/lib/email'
import { TRAINING_VIDEOS, type TrainingRecord } from '@/lib/training'
import { checkpointsFor, TRAINING_QUIZZES } from '@/lib/training-quiz'
import {
  TRAINING_CERT_EMAIL_TO, CERT_CLAIM_MINUTES, CERT_CATCHUP_DAYS, isCertificateReady, completedAt,
  certificateFileName, certificateSubject, certificateBody, type CertVideo,
} from '@/lib/training-certificate'
import { renderTrainingCertificate } from '@/lib/training-certificate-pdf'

type Row = TrainingRecord & {
  certificate_claimed_at: string | null; certificate_sent_at: string | null; certificate_sent_to: string[] | null
  certificate_email_id: string | null; certificate_error: string | null
}

export type CertSendResult = { sent: boolean; skipped?: string; error?: string; to?: string[] }

/** The video a record belongs to, only when the record is for the video's current version. */
export const certVideoFor = (r: Pick<TrainingRecord, 'slug' | 'version'>) => TRAINING_VIDEOS.find(v => v.slug === r.slug && v.version === r.version) ?? null

/** Everything the PDF and the email need for one record. */
export function certInput(r: TrainingRecord, v: CertVideo) {
  return { r, v, checkpointCount: checkpointsFor(TRAINING_VIDEOS.find(x => x.slug === v.slug)!).length, quizPass: TRAINING_QUIZZES[v.slug]?.pass ?? null }
}

/**
 * Draw and email one record's certificate. `resend` (the office's button) sends again even when it already went;
 * otherwise a record that was sent, or that another sender is working on, is left alone.
 */
export async function sendTrainingCertificate(admin: SupabaseClient, recordId: string, opts: { resend?: boolean; companyId?: string } = {}): Promise<CertSendResult> {
  try {
    let q = admin.from('training_records').select('*').eq('id', recordId)
    if (opts.companyId) q = q.eq('company_id', opts.companyId)
    const { data } = await q.maybeSingle()
    const row = data as Row | null
    if (!row) return { sent: false, skipped: 'not found' }
    const video = certVideoFor(row)
    if (!video) return { sent: false, skipped: 'old version' }
    if (!isCertificateReady(row, video)) return { sent: false, skipped: 'not complete' }
    if (IS_DEMO) return { sent: false, skipped: 'demo' }

    // Claim it in one step, so the hourly catch-up and the sign-off never both send.
    const now = new Date()
    const cutoff = new Date(now.getTime() - CERT_CLAIM_MINUTES * 60_000).toISOString()
    let claim = admin.from('training_records').update({ certificate_claimed_at: now.toISOString() }).eq('id', row.id)
      .or(`certificate_claimed_at.is.null,certificate_claimed_at.lt.${cutoff}`)
    if (!opts.resend) claim = claim.is('certificate_sent_at', null)
    const { data: got } = await claim.select('id')
    if (!got?.length) return { sent: false, skipped: row.certificate_sent_at ? 'already sent' : 'being sent' }

    const input = certInput(row, video)
    let error: string | null = null
    let emailId: string | null = null
    try {
      const pdf = await renderTrainingCertificate(input)
      const to = [...TRAINING_CERT_EMAIL_TO]
      const sent = await sendDocumentEmail({
        to, subject: certificateSubject(row, video), body: certificateBody(row, video, input.checkpointCount, input.quizPass),
        attachment: { filename: certificateFileName(row, video), content: pdf },
      })
      if (sent.ok) emailId = sent.id
      else error = sent.error
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
    const done = new Date().toISOString()
    await admin.from('training_records').update(error
      ? { certificate_claimed_at: null, certificate_error: error.slice(0, 500) }
      : { certificate_claimed_at: null, certificate_sent_at: done, certificate_sent_to: [...TRAINING_CERT_EMAIL_TO], certificate_email_id: emailId, certificate_error: null },
    ).eq('id', row.id)
    return error ? { sent: false, error } : { sent: true, to: [...TRAINING_CERT_EMAIL_TO] }
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The hourly catch-up: every record completed in the last CERT_CATCHUP_DAYS days whose certificate has not gone. */
export async function sendPendingCertificates(admin: SupabaseClient): Promise<{ checked: number; sent: number; failed: { id: string; error: string }[] }> {
  const since = new Date(Date.now() - CERT_CATCHUP_DAYS * 86_400_000).toISOString()
  const { data } = await admin.from('training_records').select('*').not('signed_at', 'is', null).is('certificate_sent_at', null)
    .or(`signed_at.gte.${since},practical_at.gte.${since}`).limit(50)
  const rows = ((data ?? []) as Row[]).filter(r => {
    const v = certVideoFor(r)
    const at = v && completedAt(r, v)
    return !!v && isCertificateReady(r, v) && !!at && at >= since
  })
  const out = { checked: rows.length, sent: 0, failed: [] as { id: string; error: string }[] }
  for (const r of rows) {
    const res = await sendTrainingCertificate(admin, r.id)
    if (res.sent) out.sent++
    else if (res.error) out.failed.push({ id: r.id, error: res.error.slice(0, 200) })
  }
  return out
}
