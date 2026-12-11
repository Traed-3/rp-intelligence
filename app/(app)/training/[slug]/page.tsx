import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ClipboardCheck, FileBadge, GraduationCap } from '@/components/icons/solar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { roleMayVisit } from '@/lib/role-access'
import { canUseFieldSurveys } from '@/lib/field-surveys'
import { TRAINING_BUCKET, type TrainingRecord, trainingVideosFor, trainingStatement, trainingDate } from '@/lib/training'
import { isCertificateReady } from '@/lib/training-certificate'
import { TrainingPlayer } from '@/components/training/training-player'
import { quizForClient, checkpointsForClient } from '@/lib/training-quiz'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'

// Links are good for two hours: long enough to watch and rewind, short enough that a copied link goes dead.
const LINK_SECONDS = 60 * 60 * 2

export default async function TrainingVideoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('role, full_name, email').eq('id', user.id).single()
  const item = trainingVideosFor(profile?.role).find(v => v.slug === slug)
  if (!item) notFound()

  const storage = admin.storage.from(TRAINING_BUCKET)
  const sign = async (path?: string) => {
    if (!path) return null
    const { data } = await storage.createSignedUrl(path, LINK_SECONDS)
    return data?.signedUrl ?? null
  }
  const [videoUrl, posterUrl, { data: rec }] = await Promise.all([
    sign(item.video.path), sign(item.video.poster),
    admin.from('training_records').select('*').eq('profile_id', user.id).eq('slug', slug).eq('version', item.version).maybeSingle(),
  ])
  const record = rec as TrainingRecord | null
  const me = profile?.full_name ?? profile?.email ?? 'you'

  // The form link only shows for someone who may open that form (mechanics and shop employees may not).
  const showForm = !!item.form && canUseFieldSurveys({ id: user.id, role: profile?.role }) && roleMayVisit(profile?.role, item.form.href)

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={GraduationCap} tone="navy" />{item.title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{item.summary}</p>
          <p className="text-xs text-gray-500 mt-1">{item.audience} · Video {item.video.length}{item.hasQuiz ? ' · Quiz' : ''}{item.hasPractical ? ' · Hands-on evaluation' : ''}{item.review ? ' · In review: only the office can see this one' : ''}</p>
        </div>
        <Link href="/training" className="text-sm text-gray-500 hover:text-gray-700">← Training</Link>
      </div>

      {videoUrl ? (
        <TrainingPlayer slug={item.slug} src={videoUrl} poster={posterUrl ?? undefined} chapters={item.chapters} duration={item.video.seconds}
          startFurthest={Number(record?.furthest_seconds ?? 0)} startWatched={!!record?.watched_at} statement={trainingStatement(item)} signerName={me}
          stops={record?.watched_at ? [] : checkpointsForClient(item)} startPassed={record?.checkpoints_passed ?? 0}
          quiz={item.hasQuiz && !record?.quiz_passed_at ? quizForClient(item.slug) : null}
          quizScore={record?.quiz_passed_at && record.quiz_total ? `${record.quiz_score} of ${record.quiz_total}` : null}
          practical={item.hasPractical ? { done: record?.practical_at ? { by: record.practical_by_name ?? 'the office', date: trainingDate(record.practical_at), machine: record.practical_machine } : null } : null}
          signed={record?.signed_at ? { name: record.signed_name ?? me, date: trainingDate(record.signed_at), signature: record.signature, statement: record.statement ?? trainingStatement(item) } : null} />
      ) : (
        <div className="rp-card p-4 mb-4"><p className="text-sm text-gray-500">The video has not been loaded yet.</p></div>
      )}

      {isCertificateReady(record, item) && (
        <div className="rp-card p-4 mb-4 flex flex-wrap items-center justify-between gap-3" data-training-certificate>
          <div className="flex items-center gap-3">
            <span className="rounded-lg p-2 rp-icon-navy"><FileBadge className="w-5 h-5" /></span>
            <div>
              <p className="font-semibold text-gray-900">Your certificate</p>
              <p className="text-xs text-gray-500">{record?.certificate_sent_at ? `A copy was emailed to the Construction Department on ${trainingDate(record.certificate_sent_at)}.` : 'A copy goes to the Construction Department.'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <a href={`/training/${item.slug}/certificate`} target="_blank" rel="noreferrer" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open certificate</a>
            <a href={`/training/${item.slug}/certificate?download=1`} className="rounded-lg border border-gray-300 bg-card px-4 py-2 text-sm font-semibold text-gray-700">Download</a>
          </div>
        </div>
      )}

      {item.form && showForm && (
        <div className="rp-card p-4 mb-16 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="rounded-lg p-2 rp-icon-navy"><ClipboardCheck className="w-5 h-5" /></span>
            <p className="font-semibold text-gray-900">Ready to do yours?</p>
          </div>
          <Link href={item.form.href} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{item.form.label}</Link>
        </div>
      )}
    </div>
  )
}
