import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PlayCircle, GraduationCap } from '@/components/icons/solar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type TrainingRecord, TRAINING_VIDEOS, trainingVideosFor, isTrainingOffice, canEvaluateTraining, trainingStatus, trainingDate, clock, STATUS_LABEL, STATUS_TONE } from '@/lib/training'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'


// Training: company training videos. Open to everyone who signs in (lib/role-access.ts lists /training for the
// locked roles). Each tile shows where this person stands: every video is watched through and then signed.
// New videos are added in lib/training.ts.
export default async function TrainingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('role, company_id, training_evaluator').eq('id', user.id).single()
  const videos = trainingVideosFor(profile?.role)
  const { data: recs } = await admin.from('training_records').select('slug, version, furthest_seconds, watched_at, signed_at, quiz_passed_at, practical_at').eq('profile_id', user.id)
  const mine = (slug: string, version: number) => (recs ?? []).find(r => r.slug === slug && r.version === version) as Pick<TrainingRecord, 'furthest_seconds' | 'watched_at' | 'signed_at' | 'quiz_passed_at' | 'practical_at'> | undefined

  // People waiting on a hands-on evaluation, for whoever may sign one (the office, or a foreman the office switched on).
  const practicals = TRAINING_VIDEOS.filter(v => v.hasPractical)
  let waiting: { profile_id: string; slug: string; person_name: string | null; title: string }[] = []
  if (canEvaluateTraining(profile) && practicals.length && profile?.company_id) {
    const { data: rows } = await admin.from('training_records').select('profile_id, slug, version, person_name')
      .eq('company_id', profile.company_id).in('slug', practicals.map(v => v.slug)).not('signed_at', 'is', null).is('practical_at', null)
    waiting = (rows ?? []).flatMap(r => {
      const v = practicals.find(x => x.slug === r.slug && x.version === r.version)
      return v && r.profile_id && r.profile_id !== user.id ? [{ profile_id: r.profile_id as string, slug: r.slug as string, person_name: r.person_name as string | null, title: v.title }] : []
    })
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="rp-title"><TitleIcon icon={GraduationCap} tone="navy" />Training</h1>
          <p className="text-sm text-gray-500 mt-0.5">Company training videos. Watch each one all the way through, then sign for it. Some have a short quiz and a hands-on evaluation.</p>
        </div>
        {isTrainingOffice(profile?.role) && <Link href="/training/records" className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Who has completed what</Link>}
      </div>
      {waiting.length > 0 && (
        <div className="rp-card p-4 mb-4 border-l-4 border-amber-500" data-training-waiting>
          <h2 className="rp-card-title mb-1">Hands-on evaluations waiting</h2>
          <p className="text-sm text-gray-600 mb-2">These people have watched, passed the quiz and signed. Watch them run the machine, then sign them off.</p>
          <ul className="divide-y divide-gray-100">
            {waiting.map(w => (
              <li key={w.profile_id + w.slug} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-sm text-gray-900"><span className="font-semibold">{w.person_name ?? 'Employee'}</span> · {w.title}</span>
                <Link href={`/training/records/evaluate?slug=${w.slug}&person=${w.profile_id}`} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Do hands-on evaluation</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {videos.map(v => {
          const r = mine(v.slug, v.version); const st = trainingStatus(r, v)
          return (
            <Link key={v.slug} href={`/training/${v.slug}`} className="rp-card rp-card-link p-5 block">
              <div className="flex items-center gap-3 mb-2">
                <span className="rounded-lg p-2 rp-icon-navy"><PlayCircle className="w-5 h-5" /></span>
                <h2 className="font-semibold text-gray-900">{v.title}</h2>
              </div>
              <p className="text-sm text-gray-500">{v.summary}</p>
              <p className="mt-3 text-xs text-gray-500">{v.audience} · Video {v.video.length}{v.hasQuiz ? ' · Quiz' : ''}{v.hasPractical ? ' · Hands-on' : ''}{v.review ? ' · In review (office only)' : ''}</p>
              <p className="mt-3">
                <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[st]}`}>
                  {st === 'complete' ? `Completed ${trainingDate(r?.signed_at)}` : st === 'in_progress' ? `In progress: ${clock(Number(r?.furthest_seconds ?? 0))} of ${v.video.length}` : STATUS_LABEL[st]}
                </span>
              </p>
              <p className="mt-2 text-xs font-medium text-blue-600">{st === 'complete' || st === 'needs_evaluation' ? 'Watch again →' : st === 'needs_quiz' ? 'Take the quiz →' : st === 'needs_signature' ? 'Sign for it →' : st === 'in_progress' ? 'Keep watching →' : 'Watch →'}</p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
