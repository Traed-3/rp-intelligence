import { describe, it, expect } from 'vitest'
import { TRAINING_VIDEOS, trainingVideosFor, nextFurthest, isWatchedThrough, trainingStatus, PROGRESS_SLACK, PROGRESS_RATE, END_SLACK } from '@/lib/training'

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
})
