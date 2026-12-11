import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { GraduationCap } from '@/components/icons/solar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { TRAINING_VIDEOS, type TrainingRecord, isTrainingOffice, trainingStatus, trainingDate, clock, STATUS_LABEL, STATUS_TONE } from '@/lib/training'
import { TitleIcon } from '@/components/ui/title-icon'
import { EvaluatorToggle } from '@/components/training/evaluator-toggle'
import { CertificateSend } from '@/components/training/certificate-send'

export const dynamic = 'force-dynamic'


// Training records (office only): every active person against every training video, with the date and the
// signature for the ones they finished. A video in review is left out until it is released to everyone.
export default async function TrainingRecordsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: me } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
  if (!me || !isTrainingOffice(me.role)) notFound()

  const [{ data: people }, { data: recs }] = await Promise.all([
    admin.from('profiles').select('id, full_name, email, job_title, is_active, role, training_evaluator').eq('company_id', me.company_id).order('full_name'),
    admin.from('training_records').select('*').eq('company_id', me.company_id),
  ])
  const videos = TRAINING_VIDEOS
  const active = (people ?? []).filter(p => p.is_active !== false)
  const rec = (pid: string, slug: string, version: number) => (recs as TrainingRecord[] | null ?? []).find(r => r.profile_id === pid && r.slug === slug && r.version === version)
  const done = (slug: string, version: number) => active.filter(p => rec(p.id, slug, version)?.signed_at).length
  const evaluated = (slug: string, version: number) => active.filter(p => rec(p.id, slug, version)?.practical_at).length

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={GraduationCap} tone="navy" />Training records</h1>
          <p className="text-sm text-gray-500 mt-0.5">Who has watched each training video all the way through and signed for it, and who has passed the quiz and the hands-on evaluation where a video has them.</p>
        </div>
        <Link href="/training" className="text-sm text-gray-500 hover:text-gray-700">← Training</Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        {videos.map(v => (
          <div key={v.slug} className="rp-card p-4">
            <p className="text-sm font-semibold text-gray-900">{v.title}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{done(v.slug, v.version)} <span className="text-sm font-medium text-gray-500">of {active.length} signed</span></p>
            {v.hasPractical && <p className="text-xs text-gray-600 mt-1">{evaluated(v.slug, v.version)} passed the hands-on evaluation</p>}
            {v.review && <p className="text-xs text-amber-700 mt-1">In review: only the office can see this video so far.</p>}
          </div>
        ))}
      </div>

      <div className="rp-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
              <th className="px-4 py-3 font-semibold">Person</th>
              {videos.map(v => <th key={v.slug} className="px-4 py-3 font-semibold">{v.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {active.map(p => (
              <tr key={p.id} className="border-b border-gray-100 align-top">
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{p.full_name ?? p.email}</p>
                  {p.job_title && <p className="text-xs text-gray-500">{p.job_title}</p>}
                  {videos.some(v => v.hasPractical) && (isTrainingOffice(p.role) ? <p className="text-xs text-gray-400 mt-1.5">Office: can sign hands-on evaluations</p> : <EvaluatorToggle profileId={p.id} on={p.training_evaluator === true} />)}
                </td>
                {videos.map(v => {
                  const r = rec(p.id, v.slug, v.version); const st = trainingStatus(r, v)
                  return (
                    <td key={v.slug} className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[st]}`}>
                        {st === 'complete' ? `Completed ${trainingDate(r?.signed_at)}` : st === 'in_progress' ? `In progress: ${clock(Number(r?.furthest_seconds ?? 0))} of ${v.video.length}` : STATUS_LABEL[st]}
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r?.signature && <img src={r.signature} alt={`Signature of ${r.signed_name ?? ''}`} className="h-10 w-auto mt-1.5 rounded bg-white border border-gray-200" />}
                      {r?.signed_at && st !== 'complete' && <p className="text-xs text-gray-500 mt-1">Signed {trainingDate(r.signed_at)}</p>}
                      {v.hasQuiz && r?.quiz_total != null && <p className="text-xs text-gray-500 mt-1">Quiz: {r.quiz_score} of {r.quiz_total}{r.quiz_passed_at ? '' : ' (not passed yet)'}{r.quiz_attempts > 1 ? `, ${r.quiz_attempts} tries` : ''}</p>}
                      {v.hasPractical && r?.practical_at && <p className="text-xs text-gray-500 mt-1">Hands-on: {trainingDate(r.practical_at)} with {r.practical_by_name}{r.practical_machine ? ` (${r.practical_machine})` : ''}</p>}
                      {st === 'complete' && r && <CertificateSend recordId={r.id} href={`/training/${v.slug}/certificate?person=${p.id}`} sentAt={r.certificate_sent_at ? trainingDate(r.certificate_sent_at) : null} error={r.certificate_error ?? null} />}
                      {st === 'needs_evaluation' && p.id !== user.id && <Link href={`/training/records/evaluate?slug=${v.slug}&person=${p.id}`} className="inline-block mt-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Do hands-on evaluation</Link>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
