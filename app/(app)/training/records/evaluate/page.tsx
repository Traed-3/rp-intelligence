import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { GraduationCap } from '@/components/icons/solar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { TRAINING_VIDEOS, type TrainingRecord, isTrainingOffice, canEvaluateTraining, trainingDate } from '@/lib/training'
import { TRAINING_PRACTICALS } from '@/lib/training-quiz'
import { TitleIcon } from '@/components/ui/title-icon'
import { PracticalForm } from '@/components/training/practical-form'

export const dynamic = 'force-dynamic'

// Hands-on evaluation (the office, and foremen the office has switched on): the checklist someone in the office fills in and signs after watching a person
// run the machine. Reached from Training records, for a person who has watched the video, passed the quiz and signed.
export default async function EvaluatePage({ searchParams }: { searchParams: Promise<{ slug?: string; person?: string }> }) {
  const { slug, person } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: me } = await admin.from('profiles').select('company_id, role, full_name, email, training_evaluator').eq('id', user.id).single()
  if (!me || !canEvaluateTraining(me)) notFound()
  const office = isTrainingOffice(me.role)
  const video = TRAINING_VIDEOS.find(v => v.slug === slug); const practical = slug ? TRAINING_PRACTICALS[slug] : undefined
  if (!video?.hasPractical || !practical || !person || person === user.id) notFound()
  const [{ data: who }, { data: rec }] = await Promise.all([
    admin.from('profiles').select('id, full_name, email, job_title').eq('id', person).eq('company_id', me.company_id).maybeSingle(),
    admin.from('training_records').select('*').eq('company_id', me.company_id).eq('profile_id', person).eq('slug', video.slug).eq('version', video.version).maybeSingle(),
  ])
  if (!who) notFound()
  const r = rec as TrainingRecord | null
  const name = who.full_name ?? who.email

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={GraduationCap} tone="navy" />{practical.title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{name}{who.job_title ? ` · ${who.job_title}` : ''} · {video.title}</p>
        </div>
        <Link href={office ? '/training/records' : '/training'} className="text-sm text-gray-500 hover:text-gray-700">{office ? '← Training records' : '← Training'}</Link>
      </div>
      {!r?.signed_at ? (
        <div className="rp-card p-4 text-sm text-gray-700">{name} has to watch the video, pass the quiz and sign before the hands-on evaluation.</div>
      ) : r.practical_at ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-green-700 mb-1">Hands-on evaluation passed</div>
          <p className="text-sm text-green-900">{name} passed on {trainingDate(r.practical_at)} with {r.practical_by_name}{r.practical_machine ? ` on ${r.practical_machine}` : ''}.</p>
          {r.practical_notes && <p className="text-sm text-green-900 mt-2">Notes: {r.practical_notes}</p>}
          <ul className="list-disc pl-5 text-sm text-green-900 mt-3 space-y-0.5">{(r.practical_items ?? []).map((t, i) => <li key={i}>{t}</li>)}</ul>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.practical_signature && <img src={r.practical_signature} alt="Evaluator signature" className="h-20 w-auto rounded bg-white border border-green-100 mt-3" />}
        </div>
      ) : (
        <PracticalForm slug={video.slug} profileId={who.id} operator={name} evaluator={me.full_name ?? me.email ?? 'you'} intro={practical.intro} items={practical.items} />
      )}
    </div>
  )
}
