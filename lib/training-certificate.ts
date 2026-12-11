// ============================================================
// Training certificates (Trae, 12/11/26: "when an employee complete the training video I would like a little
// certification made and sent to econstruction").
// A record is complete when lib/training.ts `trainingStatus` says 'complete': watched through, quiz passed (where there
// is one), signed, and the hands-on evaluation passed (where there is one). At that moment the app draws a one-page
// certificate (lib/training-certificate-pdf.tsx) and emails it to TRAINING_CERT_EMAIL_TO
// (lib/training-certificate-send.ts). Anyone can download their own from the video page; the office from Training records.
// PURE module: wording and rules only, so the PDF, the email and the tests read the same thing.
// ============================================================

import { type TrainingRecord, type TrainingVideo, trainingStatus, trainingDate } from '@/lib/training'

/** The Construction Department mailbox. Certificates carry no pricing, so this mailbox is safe. */
export const TRAINING_CERT_EMAIL_TO: readonly string[] = ['econstruction.rp@gmail.com']

/** A sender that started but never finished (the server stopped) is taken over after this long. */
export const CERT_CLAIM_MINUTES = 10
/** The daily catch-up only resends certificates for courses completed in this many days (an old one is not news). */
export const CERT_CATCHUP_DAYS = 14

export type CertRecord = Pick<TrainingRecord,
  'id' | 'slug' | 'version' | 'person_name' | 'signed_name' | 'signature' | 'statement' | 'signed_at' | 'watched_at' | 'furthest_seconds'
  | 'checkpoints_passed' | 'quiz_score' | 'quiz_total' | 'quiz_passed_at'
  | 'practical_at' | 'practical_by_name' | 'practical_signature' | 'practical_machine'>
export type CertVideo = Pick<TrainingVideo, 'slug' | 'title' | 'version' | 'hasQuiz' | 'hasPractical'> & { video: Pick<TrainingVideo['video'], 'length'> }

/** Done in full: the only time a certificate may be drawn or sent. */
export const isCertificateReady = (r: CertRecord | null | undefined, v: Pick<TrainingVideo, 'hasQuiz' | 'hasPractical'>) =>
  !!r && trainingStatus(r, v) === 'complete'

/** The day the course was finished: the hands-on evaluation where there is one, otherwise the signature. */
export const completedAt = (r: Pick<CertRecord, 'signed_at' | 'practical_at'>, v: Pick<TrainingVideo, 'hasPractical'>) =>
  (v.hasPractical ? r.practical_at : r.signed_at) ?? r.signed_at ?? null

/** "RPT-1A2B3C4D": printed on the certificate and in the email, so a copy can be matched to its record. */
export const certificateNumber = (r: Pick<CertRecord, 'id'>) => `RPT-${r.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`

export const certName = (r: Pick<CertRecord, 'signed_name' | 'person_name'>) => (r.signed_name || r.person_name || 'Employee').trim()

/** What the person did, one line each, in the order they did it. */
export function certificateLines(r: CertRecord, v: CertVideo, checkpointCount: number, quizPass?: number | null): string[] {
  const out = [`Watched the entire ${v.video.length} training video without skipping ahead`]
  if (checkpointCount > 0) out.push(`Answered all ${checkpointCount} questions inside the video correctly`)
  if (v.hasQuiz && r.quiz_passed_at && r.quiz_total) out.push(`Passed the quiz: ${r.quiz_score} of ${r.quiz_total} correct${quizPass ? ` (${quizPass} needed)` : ''}`)
  if (r.signed_at) out.push(`Signed the training statement on ${trainingDate(r.signed_at)}`)
  if (v.hasPractical && r.practical_at) {
    const on = r.practical_machine ? ` on ${r.practical_machine}` : ''
    const by = r.practical_by_name ? `, evaluated by ${r.practical_by_name}` : ''
    out.push(`Passed the hands-on evaluation on ${trainingDate(r.practical_at)}${on}${by}`)
  }
  return out
}

const tidy = (s: string) => s.replace(/\s*\/\s*/g, '-').replace(/\s*:\s*/g, ' - ').replace(/[\\*?"<>|]+/g, '').replace(/\s+/g, ' ').trim()

/** "Joshua Bruce - Lockout-Tagout - Fueling Equipment - Training Certificate.pdf" (no characters a file name cannot hold). */
export const certificateFileName = (r: Pick<CertRecord, 'signed_name' | 'person_name'>, v: Pick<TrainingVideo, 'title'>) =>
  `${tidy(certName(r))} - ${tidy(v.title)} - Training Certificate.pdf`

export const certificateSubject = (r: Pick<CertRecord, 'signed_name' | 'person_name'>, v: Pick<TrainingVideo, 'title'>) =>
  `Training Certificate - ${certName(r)} - ${v.title}`

/** The email: "Attached is ..." (Trae's voice: no greeting), what was done, the certificate number. */
export function certificateBody(r: CertRecord, v: CertVideo, checkpointCount: number, quizPass?: number | null): string {
  const when = trainingDate(completedAt(r, v))
  return [
    `Attached is the training certificate for ${certName(r)}: ${v.title}, completed ${when}.`,
    '',
    ...certificateLines(r, v, checkpointCount, quizPass).map(l => `- ${l}`),
    '',
    `Certificate No. ${certificateNumber(r)} (course version ${v.version}). The signed record is in RP Intelligence under Training > Who has completed what.`,
  ].join('\n')
}

/** May this sender take the record? Not sent yet, and nobody else has it (or whoever had it gave up long ago). */
export function mayClaimCertificate(r: { certificate_sent_at: string | null; certificate_claimed_at: string | null }, nowMs: number): boolean {
  if (r.certificate_sent_at) return false
  if (!r.certificate_claimed_at) return true
  return nowMs - new Date(r.certificate_claimed_at).getTime() > CERT_CLAIM_MINUTES * 60_000
}
