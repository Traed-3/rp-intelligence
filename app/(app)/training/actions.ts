'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type TrainingRecord, TRAINING_VIDEOS, trainingVideosFor, isTrainingOffice, canEvaluateTraining, nextFurthest, isWatchedThrough, trainingStatement } from '@/lib/training'
import { TRAINING_QUIZZES, TRAINING_PRACTICALS, gradeQuiz, checkpointsFor } from '@/lib/training-quiz'
import { sendTrainingCertificate } from '@/lib/training-certificate-send'

const TABLE = 'training_records'

/** The signed-in person and the video, if this person may open it. */
async function me(slug: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role, full_name, email').eq('id', user.id).single()
  if (!p) throw new Error('No profile')
  const video = trainingVideosFor(p.role).find(v => v.slug === slug)
  if (!video) throw new Error('Training video not found')
  return { admin, p, video }
}
type Admin = ReturnType<typeof createAdminClient>
const load = async (admin: Admin, profileId: string, slug: string, version: number) =>
  (await admin.from(TABLE).select('*').eq('profile_id', profileId).eq('slug', slug).eq('version', version).maybeSingle()).data as TrainingRecord | null

export type ProgressResult = { ok: boolean; furthest: number; watched: boolean; error?: string }

/** The player calls this every few seconds while the video plays, and when it pauses or ends. */
export async function saveTrainingProgress(slug: string, seconds: number): Promise<ProgressResult> {
  try {
    const { admin, p, video } = await me(slug)
    const now = new Date()
    let row = await load(admin, p.id, slug, video.version)
    if (!row) {
      await admin.from(TABLE).upsert({ company_id: p.company_id, profile_id: p.id, person_name: p.full_name ?? p.email, slug, version: video.version }, { onConflict: 'profile_id,slug,version', ignoreDuplicates: true })
      row = await load(admin, p.id, slug, video.version)
      if (!row) return { ok: false, furthest: 0, watched: false, error: 'Could not save your place' }
      row = { ...row, updated_at: '' }   // brand new: only the starting slack counts
    }
    if (row.watched_at) return { ok: true, furthest: Number(row.furthest_seconds), watched: true }
    const prev = row.updated_at ? { furthest: Number(row.furthest_seconds), atMs: new Date(row.updated_at).getTime() } : null
    // A question the person has not answered yet stops the count: nothing past it is watched until it is passed.
    const stop = checkpointsFor(video)[row.checkpoints_passed ?? 0]
    const furthest = Math.max(Number(row.furthest_seconds), Math.min(nextFurthest(prev, Number(seconds), now.getTime(), video.video.seconds), stop ? stop.at + 1 : Infinity))
    const watched = isWatchedThrough(furthest, video.video.seconds)
    const { error } = await admin.from(TABLE).update({ furthest_seconds: furthest, watched_at: watched ? now.toISOString() : null, updated_at: now.toISOString() }).eq('id', row.id)
    if (error) return { ok: false, furthest: Number(row.furthest_seconds), watched: false, error: error.message }
    if (watched) { revalidatePath('/training'); revalidatePath(`/training/${slug}`) }
    return { ok: true, furthest, watched }
  } catch (e) {
    return { ok: false, furthest: 0, watched: false, error: e instanceof Error ? e.message : 'Could not save your place' }
  }
}

/** Sign for a video. Only after it has been watched to the end; a signed record is never changed. */
export async function signTraining(slug: string, dataUrl: string): Promise<{ error?: string }> {
  try {
    const { admin, p, video } = await me(slug)
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 400_000) return { error: 'That signature did not come through. Clear it and sign again.' }
    const row = await load(admin, p.id, slug, video.version)
    if (!row?.watched_at) return { error: 'Watch the whole video first. The signature opens when it ends.' }
    if (video.hasQuiz && !row.quiz_passed_at) return { error: 'Pass the quiz first. The signature opens when you pass.' }
    if (row.signed_at) return {}
    const now = new Date().toISOString()
    const { error } = await admin.from(TABLE).update({ signature: dataUrl, signed_name: p.full_name ?? p.email, person_name: p.full_name ?? p.email, statement: trainingStatement(video), signed_at: now, updated_at: now }).eq('id', row.id).is('signed_at', null)
    if (error) return { error: error.message }
    // No hands-on evaluation: signing finishes the course, so its certificate goes to the Construction Department now
    // (after the answer is sent, so the person does not wait on the PDF and the email).
    if (!video.hasPractical) after(async () => { await sendTrainingCertificate(admin, row.id) })
    revalidatePath('/training'); revalidatePath(`/training/${slug}`); revalidatePath('/training/records')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not save the signature' }
  }
}

export type QuizResult = { error?: string; passed?: boolean; score?: number; total?: number; pass?: number; wrong?: number[] }

/** Grade the quiz for a video. Only after the video has been watched through; it can be retaken until passed. */
export async function submitTrainingQuiz(slug: string, answers: number[]): Promise<QuizResult> {
  try {
    const { admin, p, video } = await me(slug)
    const quiz = TRAINING_QUIZZES[slug]
    if (!video.hasQuiz || !quiz) return { error: 'This video has no quiz.' }
    const row = await load(admin, p.id, slug, video.version)
    if (!row?.watched_at) return { error: 'Watch the whole video first. The quiz opens when it ends.' }
    if (row.quiz_passed_at) return { passed: true, score: row.quiz_score ?? quiz.questions.length, total: quiz.questions.length, pass: quiz.pass, wrong: [] }
    if (!Array.isArray(answers) || answers.length !== quiz.questions.length || answers.some(a => !Number.isInteger(a))) return { error: 'Answer every question first.' }
    const g = gradeQuiz(quiz, answers)
    const now = new Date().toISOString()
    const { error } = await admin.from(TABLE).update({ quiz_score: g.score, quiz_total: g.total, quiz_attempts: (row.quiz_attempts ?? 0) + 1, quiz_passed_at: g.passed ? now : null, updated_at: now }).eq('id', row.id)
    if (error) return { error: error.message }
    if (g.passed) { revalidatePath('/training'); revalidatePath(`/training/${slug}`); revalidatePath('/training/records') }
    return { passed: g.passed, score: g.score, total: g.total, pass: quiz.pass, wrong: g.wrong }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not grade the quiz' }
  }
}

/**
 * The hands-on evaluation: someone in the office watched this person run the machine and signs that every line of
 * the checklist was done right. Only after the person has signed for the video; nobody evaluates themself; a saved
 * evaluation is never changed.
 */
export async function saveTrainingPractical(slug: string, profileId: string, input: { checked: boolean[]; machine: string; notes: string; signature: string }): Promise<{ error?: string }> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'Not signed in' }
    const admin = createAdminClient()
    const { data: ev } = await admin.from('profiles').select('id, company_id, role, full_name, email, training_evaluator').eq('id', user.id).single()
    if (!ev || !canEvaluateTraining(ev)) return { error: 'Only the office or a foreman the office has approved can sign a hands-on evaluation.' }
    if (ev.id === profileId) return { error: 'Someone else has to evaluate you.' }
    const video = TRAINING_VIDEOS.find(v => v.slug === slug); const practical = TRAINING_PRACTICALS[slug]
    if (!video?.hasPractical || !practical) return { error: 'This video has no hands-on evaluation.' }
    if (!Array.isArray(input.checked) || input.checked.length !== practical.items.length || !input.checked.every(c => c === true)) return { error: 'Every line has to be checked to pass. If something was not done right, have the operator do it again.' }
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(input.signature) || input.signature.length > 400_000) return { error: 'That signature did not come through. Clear it and sign again.' }
    const machine = String(input.machine ?? '').trim().slice(0, 120)
    if (!machine) return { error: 'Enter which machine it was done on.' }
    const { data: row } = await admin.from(TABLE).select('id, signed_at, practical_at').eq('company_id', ev.company_id).eq('profile_id', profileId).eq('slug', slug).eq('version', video.version).maybeSingle()
    if (!row?.signed_at) return { error: 'This person has to watch the video, pass the quiz and sign first.' }
    if (row.practical_at) return {}
    const now = new Date().toISOString()
    const { error } = await admin.from(TABLE).update({
      practical_at: now, practical_by: ev.id, practical_by_name: ev.full_name ?? ev.email, practical_signature: input.signature,
      practical_machine: machine, practical_notes: String(input.notes ?? '').trim().slice(0, 2000) || null, practical_items: practical.items, updated_at: now,
    }).eq('id', row.id).is('practical_at', null)
    if (error) return { error: error.message }
    // The hands-on evaluation finishes the course: send its certificate to the Construction Department.
    after(async () => { await sendTrainingCertificate(admin, row.id) })
    revalidatePath('/training'); revalidatePath(`/training/${slug}`); revalidatePath('/training/records')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not save the evaluation' }
  }
}

/** The office switches a person on or off as a foreman who may sign hands-on evaluations. */
export async function setTrainingEvaluator(profileId: string, on: boolean): Promise<{ error?: string }> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'Not signed in' }
    const admin = createAdminClient()
    const { data: me } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
    if (!me || !isTrainingOffice(me.role)) return { error: 'Only the office can change this.' }
    const { error } = await admin.from('profiles').update({ training_evaluator: on === true }).eq('id', profileId).eq('company_id', me.company_id)
    if (error) return { error: error.message }
    revalidatePath('/training/records'); revalidatePath('/training')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not save' }
  }
}

export type CheckpointResult = { error?: string; correct?: boolean; wrong?: number[]; passed?: number }

/**
 * Answer the question(s) at a stop inside the video. They are taken in order, and only once the person has watched
 * up to the stop. Every answer has to be right; a miss can be tried again.
 */
export async function answerTrainingCheckpoint(slug: string, index: number, answers: number[]): Promise<CheckpointResult> {
  try {
    const { admin, p, video } = await me(slug)
    const stops = checkpointsFor(video)
    const row = await load(admin, p.id, slug, video.version)
    if (!row) return { error: 'Start the video first.' }
    const passed = row.checkpoints_passed ?? 0
    if (!Number.isInteger(index) || index < 0 || index >= stops.length) return { error: 'That question was not found.' }
    if (index < passed) return { correct: true, wrong: [], passed }
    if (index > passed) return { error: 'Answer the earlier question first.' }
    const stop = stops[index]
    if (Number(row.furthest_seconds) < stop.at - 20) return { error: 'Watch up to this point first.' }
    const g = gradeQuiz({ pass: stop.questions.length, questions: stop.questions }, answers)
    if (!g.passed) return { correct: false, wrong: g.wrong, passed }
    const now = new Date().toISOString()
    // updated_at is the clock the watch count runs on: restart it here so time spent on the question is not counted as watching.
    const { error } = await admin.from(TABLE).update({ checkpoints_passed: index + 1, updated_at: now }).eq('id', row.id).eq('checkpoints_passed', passed)
    if (error) return { error: error.message }
    return { correct: true, wrong: [], passed: index + 1 }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not check the answer' }
  }
}

/** Training records: the office sends a finished record's certificate to the Construction Department (again). */
export async function sendTrainingCertificateNow(recordId: string): Promise<{ error?: string; to?: string[] }> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'Not signed in' }
    const admin = createAdminClient()
    const { data: me } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
    if (!me || !isTrainingOffice(me.role)) return { error: 'Only the office can send certificates.' }
    const res = await sendTrainingCertificate(admin, String(recordId), { resend: true, companyId: me.company_id })
    revalidatePath('/training/records')
    if (res.sent) return { to: res.to }
    if (res.error) return { error: `The email did not go: ${res.error}` }
    return { error: res.skipped === 'not complete' ? 'This training is not complete yet.' : res.skipped === 'being sent' ? 'It is being sent right now. Check again in a minute.' : res.skipped === 'demo' ? 'Email is turned off in the demo.' : 'Could not send it.' }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not send it' }
  }
}
