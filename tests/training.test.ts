import { describe, it, expect } from 'vitest'
import { TRAINING_VIDEOS, trainingVideosFor, nextFurthest, isWatchedThrough, trainingStatus, canEvaluateTraining, PROGRESS_SLACK, PROGRESS_RATE, END_SLACK } from '@/lib/training'
import { TRAINING_QUIZZES, TRAINING_PRACTICALS, TRAINING_CHECKPOINTS, gradeQuiz, checkpointsFor, checkpointsForClient } from '@/lib/training-quiz'

describe('training sign-off', () => {
  const D = 453, t0 = 1_000_000_000_000

  it('a first report cannot claim more than the starting slack', () => {
    expect(nextFurthest(null, 5, t0, D)).toBe(5)
    expect(nextFurthest(null, D, t0, D)).toBe(PROGRESS_SLACK)
  })
  it('the mark only moves as fast as the clock, and never backward', () => {
    const prev = { furthest: 100, atMs: t0 }
    expect(nextFurthest(prev, 110, t0 + 10_000, D)).toBe(110)              // watched 10 s in 10 s
    expect(nextFurthest(prev, D, t0 + 10_000, D)).toBeCloseTo(100 + 10 * PROGRESS_RATE)   // dragged to the end
    expect(nextFurthest(prev, 40, t0 + 10_000, D)).toBe(100)               // rewound
    expect(nextFurthest(prev, NaN, t0 + 10_000, D)).toBe(100)
  })
  it('cannot be finished faster than the video is long', () => {
    let prev: { furthest: number; atMs: number } | null = null, now = t0
    for (let i = 0; i < 3000; i++) { prev = { furthest: nextFurthest(prev, D, now, D), atMs: now }; now += 100 }   // 3,000 made-up reports over 5 minutes
    expect(isWatchedThrough(prev!.furthest, D)).toBe(false)
  })
  it('watching it through in real time counts', () => {
    let prev: { furthest: number; atMs: number } | null = null, now = t0, at = 0
    while (at < D) { at = Math.min(D, at + 10); now += 10_000; prev = { furthest: nextFurthest(prev, at, now, D), atMs: now } }
    expect(isWatchedThrough(prev!.furthest, D)).toBe(true)
    expect(isWatchedThrough(D - END_SLACK - 1, D)).toBe(false)
    expect(isWatchedThrough(10, 0)).toBe(false)
  })
  it('status follows the record', () => {
    expect(trainingStatus(null)).toBe('not_started')
    expect(trainingStatus({ furthest_seconds: 30, watched_at: null, signed_at: null })).toBe('in_progress')
    expect(trainingStatus({ furthest_seconds: D, watched_at: 'x', signed_at: null })).toBe('needs_signature')
    expect(trainingStatus({ furthest_seconds: D, watched_at: 'x', signed_at: 'y' })).toBe('complete')
  })
  it('every video has a real length and ordered chapters; a video in review is office-only', () => {
    for (const v of TRAINING_VIDEOS) {
      expect(v.video.seconds).toBeGreaterThan(60)
      expect(v.chapters.every((c, i) => c.at < v.video.seconds && (i === 0 || c.at > v.chapters[i - 1].at))).toBe(true)
    }
    const hidden = TRAINING_VIDEOS.filter(v => v.review).map(v => v.slug)
    expect(trainingVideosFor('service_tech').some(v => hidden.includes(v.slug))).toBe(false)
    expect(trainingVideosFor('owner').length).toBe(TRAINING_VIDEOS.length)
  })

  it('the office and switched-on foremen may sign a hands-on evaluation, nobody else', () => {
    expect(canEvaluateTraining({ role: 'owner' })).toBe(true)
    expect(canEvaluateTraining({ role: 'construction_tech', training_evaluator: true })).toBe(true)
    expect(canEvaluateTraining({ role: 'construction_tech', training_evaluator: false })).toBe(false)
    expect(canEvaluateTraining({ role: 'construction_tech' })).toBe(false)
    expect(canEvaluateTraining(null)).toBe(false)
  })
  it('every in-video question lands on a real chapter, in order, and the phone never gets the answers', () => {
    for (const v of TRAINING_VIDEOS) expect(TRAINING_CHECKPOINTS[v.slug]?.length, v.slug).toBeGreaterThan(0)   // every training video has them
    for (const [slug, list] of Object.entries(TRAINING_CHECKPOINTS)) {
      const v = TRAINING_VIDEOS.find(x => x.slug === slug)!
      expect(v).toBeTruthy()
      const stops = checkpointsFor(v)
      expect(stops.length).toBe(list.length)                       // every `after` matched a chapter that has one after it
      stops.forEach((s, i) => {
        expect(s.at).toBeGreaterThan(s.from); expect(s.at).toBeLessThan(v.video.seconds)
        if (i) expect(s.at).toBeGreaterThan(stops[i - 1].at)
        for (const q of s.questions) { expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(q.options.length) }
      })
      expect(JSON.stringify(checkpointsForClient(v))).not.toContain('"answer"')
    }
  })
  it('a video with a quiz and a hands-on evaluation needs both', () => {
    const v = { hasQuiz: true, hasPractical: true }
    const base = { furthest_seconds: 100, watched_at: 'x', signed_at: null as string | null, quiz_passed_at: null as string | null, practical_at: null as string | null }
    expect(trainingStatus(base, v)).toBe('needs_quiz')
    expect(trainingStatus({ ...base, quiz_passed_at: 'x' }, v)).toBe('needs_signature')
    expect(trainingStatus({ ...base, quiz_passed_at: 'x', signed_at: 'x' }, v)).toBe('needs_evaluation')
    expect(trainingStatus({ ...base, quiz_passed_at: 'x', signed_at: 'x', practical_at: 'x' }, v)).toBe('complete')
    expect(trainingStatus({ ...base, signed_at: 'x' })).toBe('complete')   // a video with neither
  })
  it('every quiz and evaluation matches a video that is flagged for it, and grading is right', () => {
    for (const v of TRAINING_VIDEOS) {
      expect(!!TRAINING_QUIZZES[v.slug]).toBe(!!v.hasQuiz)
      expect(!!TRAINING_PRACTICALS[v.slug]).toBe(!!v.hasPractical)
    }
    for (const q of Object.values(TRAINING_QUIZZES)) {
      expect(q.pass).toBeLessThanOrEqual(q.questions.length)
      for (const x of q.questions) { expect(x.options.length).toBeGreaterThanOrEqual(3); expect(x.answer).toBeGreaterThanOrEqual(0); expect(x.answer).toBeLessThan(x.options.length) }
      const right = q.questions.map(x => x.answer)
      expect(gradeQuiz(q, right)).toMatchObject({ score: q.questions.length, passed: true, wrong: [] })
      expect(gradeQuiz(q, right.map(a => (a + 1) % 3)).passed).toBe(false)
      expect(gradeQuiz(q, 'junk').score).toBe(0)
      const oneShort = right.map((a, i) => (i < q.questions.length - q.pass + 1 ? -1 : a))
      expect(gradeQuiz(q, oneShort).passed).toBe(false)
    }
  })
})
