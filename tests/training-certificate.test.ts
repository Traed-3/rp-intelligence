import { describe, it, expect } from 'vitest'
import { trainingVideoBySlug } from '@/lib/training'
import {
  TRAINING_CERT_EMAIL_TO, CERT_CLAIM_MINUTES, isCertificateReady, completedAt, certificateNumber, certificateFileName,
  certificateSubject, certificateBody, certificateLines, mayClaimCertificate, type CertRecord,
} from '@/lib/training-certificate'
import { renderTrainingCertificate } from '@/lib/training-certificate-pdf'

const loto = trainingVideoBySlug('lockout-tagout')!
const skid = trainingVideoBySlug('skid-steer')!
const base: CertRecord = {
  id: '1a2b3c4d-5e6f-4000-8000-000000000000', slug: 'lockout-tagout', version: 1, person_name: 'Pat Doe', signed_name: 'Pat Doe',
  signature: null, statement: null, signed_at: '2026-12-11T15:47:28Z', watched_at: '2026-12-11T15:45:00Z', furthest_seconds: 348,
  checkpoints_passed: 11, quiz_score: null, quiz_total: null, quiz_passed_at: null,
  practical_at: null, practical_by_name: null, practical_signature: null, practical_machine: null,
}

describe('training certificate', () => {
  it('goes to the Construction Department mailbox', () => {
    expect(TRAINING_CERT_EMAIL_TO).toEqual(['econstruction.rp@gmail.com'])
  })
  it('is ready only when the course is complete', () => {
    expect(isCertificateReady(base, loto)).toBe(true)
    expect(isCertificateReady({ ...base, signed_at: null }, loto)).toBe(false)
    expect(isCertificateReady(null, loto)).toBe(false)
    // A course with a hands-on evaluation is not done at the signature.
    const signed = { ...base, slug: 'skid-steer', version: 2, quiz_score: 18, quiz_total: 20, quiz_passed_at: '2026-12-11T15:46:00Z' }
    expect(isCertificateReady(signed, skid)).toBe(false)
    expect(isCertificateReady({ ...signed, practical_at: '2026-12-12T14:00:00Z' }, skid)).toBe(true)
  })
  it('is dated the day the course was finished', () => {
    expect(completedAt(base, loto)).toBe(base.signed_at)
    expect(completedAt({ ...base, practical_at: '2026-12-12T14:00:00Z' }, skid)).toBe('2026-12-12T14:00:00Z')
  })
  it('numbers, names and words the email', () => {
    expect(certificateNumber(base)).toBe('RPT-1A2B3C4D')
    expect(certificateFileName(base, loto)).toBe('Pat Doe - Lockout-Tagout - Fueling Equipment - Training Certificate.pdf')
    expect(certificateSubject(base, loto)).toBe('Training Certificate - Pat Doe - Lockout / Tagout: Fueling Equipment')
    const body = certificateBody(base, loto, 11)
    expect(body.startsWith('Attached is the training certificate for Pat Doe: Lockout / Tagout: Fueling Equipment, completed 12/11/2026.')).toBe(true)
    expect(body).toContain('RPT-1A2B3C4D')
    expect(body).not.toMatch(/\$\d/)   // no pricing ever goes to econstruction
  })
  it('lists the quiz and the hands-on evaluation only where the course has them', () => {
    expect(certificateLines(base, loto, 11)).toHaveLength(3)
    const done = { ...base, slug: 'skid-steer', version: 2, quiz_score: 18, quiz_total: 20, quiz_passed_at: '2026-12-11T15:46:00Z', practical_at: '2026-12-12T14:00:00Z', practical_by_name: 'Lee Boss', practical_machine: 'Bobcat T650' }
    const lines = certificateLines(done, skid, 13, 16)
    expect(lines).toContain('Passed the quiz: 18 of 20 correct (16 needed)')
    expect(lines.at(-1)).toBe('Passed the hands-on evaluation on 12/12/2026 on Bobcat T650, evaluated by Lee Boss')
  })
  it('is sent once: a second sender waits unless the first gave up', () => {
    const now = Date.parse('2026-12-11T16:00:00Z')
    expect(mayClaimCertificate({ certificate_sent_at: null, certificate_claimed_at: null }, now)).toBe(true)
    expect(mayClaimCertificate({ certificate_sent_at: '2026-12-11T15:50:00Z', certificate_claimed_at: null }, now)).toBe(false)
    expect(mayClaimCertificate({ certificate_sent_at: null, certificate_claimed_at: new Date(now - 60_000).toISOString() }, now)).toBe(false)
    expect(mayClaimCertificate({ certificate_sent_at: null, certificate_claimed_at: new Date(now - (CERT_CLAIM_MINUTES + 1) * 60_000).toISOString() }, now)).toBe(true)
  })
  it('draws a one-page PDF', async () => {
    const pdf = await renderTrainingCertificate({ r: base, v: loto, checkpointCount: 11 })
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1)
  })
})
