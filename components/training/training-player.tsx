'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clock, END_SLACK } from '@/lib/training'
import { saveTrainingProgress, signTraining } from '@/app/(app)/training/actions'
import { SignaturePad } from '@/components/svc/signature-pad'
import { TrainingQuiz } from '@/components/training/training-quiz'
import { TrainingCheckpoint } from '@/components/training/training-checkpoint'

type Signed = { name: string; date: string; signature: string | null; statement: string }
/** `quiz` is set while the quiz still has to be passed. `practical` is set when the video has a hands-on evaluation. */
type Quiz = { pass: number; questions: { q: string; options: string[] }[] }
/** A stop inside the video: it pauses at `at` until the questions are answered right (`from` is where that part starts). */
type Stop = { at: number; from: number; after: string; questions: { q: string; options: string[] }[] }
type Practical = { done: { by: string; date: string; machine: string | null } | null }

/**
 * The video, the list of its parts, and the sign-off underneath.
 * Until the person has watched it through once, the video cannot be skipped ahead (it snaps back to the furthest
 * point watched) or sped up, and the signature stays shut. The server keeps its own count (saveTrainingProgress),
 * so this is the friendly half of the rule, not the only half. Once watched, the video plays freely.
 */
export function TrainingPlayer({ slug, src, poster, chapters, duration, startFurthest, startWatched, signed, statement, signerName, quiz, quizScore, practical, stops = [], startPassed = 0 }: {
  slug: string; src: string; poster?: string; chapters: { at: number; label: string }[]
  duration: number; startFurthest: number; startWatched: boolean; signed: Signed | null; statement: string; signerName: string
  quiz?: Quiz | null; quizScore?: string | null; practical?: Practical | null
  stops?: Stop[]; startPassed?: number
}) {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const furthest = useRef(startFurthest)
  const lastSent = useRef(startFurthest)
  const busy = useRef(false)
  const [shown, setShown] = useState(startFurthest)          // furthest point, for the bar
  const [watched, setWatched] = useState(startWatched)
  const [note, setNote] = useState<string | null>(null)
  const free = watched
  const send = useCallback(async (force = false) => {
    if (watched || busy.current) return
    if (!force && furthest.current - lastSent.current < 1) return
    busy.current = true
    try {
      const r = await saveTrainingProgress(slug, furthest.current)
      lastSent.current = furthest.current
      if (r.ok) {
        if (r.watched) { setWatched(true); setNote(null); router.refresh() }
        else if (force && r.furthest >= duration - 60) setTimeout(() => void send(true), 3000)   // ended a hair ahead of the server's clock: ask again
        else if (r.furthest < furthest.current - 20) {   // the server counted less than the player did
          furthest.current = r.furthest; setShown(r.furthest)
          const v = video.current
          if (v && v.currentTime > r.furthest) v.currentTime = r.furthest
          setNote('Part of the video was not counted as watched. It picked back up where the count left off.')
        }
      }
    } finally { busy.current = false }
  }, [slug, watched, router, duration])

  // Questions inside the video: `passed` is how many stops are behind this person, `asking` is the one on screen.
  const passed = useRef(startPassed)
  const [asking, setAsking] = useState<number | null>(null)
  const askingRef = useRef<number | null>(null)
  const ask = (i: number | null) => { askingRef.current = i; setAsking(i) }
  const stopHere = () => {
    const v = video.current; const s = stops[passed.current]
    if (!v || free || !s || v.currentTime < s.at - 0.25) return false
    v.pause()
    if (v.currentTime > s.at) v.currentTime = s.at
    furthest.current = Math.min(Math.max(furthest.current, s.at), s.at)
    try { if (document.fullscreenElement) void document.exitFullscreen(); (v as HTMLVideoElement & { webkitExitFullscreen?: () => void }).webkitExitFullscreen?.() } catch { /* not in full screen */ }
    if (askingRef.current !== passed.current) { ask(passed.current); void send(true) }
    return true
  }

  // Report every 10 seconds while it plays, and when the page is hidden.
  useEffect(() => {
    if (watched) return
    const t = setInterval(() => { const v = video.current; if (v && !v.paused) void send() }, 10_000)
    const hide = () => { if (document.visibilityState === 'hidden') void send() }
    document.addEventListener('visibilitychange', hide)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', hide) }
  }, [send, watched])

  const onTime = () => {
    const v = video.current; if (!v || free) return
    if (v.playbackRate > 1) v.playbackRate = 1
    if (stopHere()) return
    if (v.currentTime > furthest.current + 1.5) { v.currentTime = furthest.current; return }
    if (v.currentTime > furthest.current) { furthest.current = v.currentTime; if (v.currentTime - shown > 1) setShown(v.currentTime) }
  }
  const onSeeking = () => {
    const v = video.current; if (!v || free) return
    if (v.currentTime > furthest.current + 1.5) { v.currentTime = furthest.current; setNote('You can go back, but you cannot skip ahead until you have watched the whole video once.') }
  }
  const onRate = () => { const v = video.current; if (v && !free && v.playbackRate > 1) v.playbackRate = 1 }
  // Pick up where this person left off. Done in an effect, not onLoadedMetadata: the video can finish loading its
  // details before the page is live, and that event would be missed.
  useEffect(() => {
    const v = video.current
    if (!v || startWatched || startFurthest <= 5 || startFurthest >= duration - END_SLACK) return
    const go = () => { if (v.currentTime < 1) v.currentTime = startFurthest }
    if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true })
    return () => v.removeEventListener('loadedmetadata', go)
  }, [startFurthest, startWatched, duration])
  const onEnded = () => { const v = video.current; if (v && !free && v.currentTime >= furthest.current) furthest.current = Math.max(furthest.current, duration); void send(true) }

  const jump = (at: number) => {
    const v = video.current; if (!v) return
    if (!free && at > furthest.current + 1.5) { setNote('That part opens once you have watched up to it.'); return }
    v.currentTime = at
    void v.play().catch(() => {})
    v.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  const onPlay = () => { if (askingRef.current !== null) stopHere() }
  const onPassed = (n: number) => {
    passed.current = n; ask(null); setNote(null)
    const v = video.current; if (v) { v.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); void v.play().catch(() => {}) }
  }
  const onRewatch = () => {
    const s = stops[passed.current]; const v = video.current; if (!s || !v) return
    ask(null); v.currentTime = s.from; v.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); void v.play().catch(() => {})
  }
  const pct = Math.min(100, Math.round(((watched ? duration : shown) / Math.max(1, duration)) * 100))

  return (
    <>
      <div className="rp-card p-3 sm:p-4 mb-4">
        <video ref={video} controls playsInline preload="metadata" poster={poster} src={src}
          controlsList="noplaybackrate nodownload" disablePictureInPicture
          onTimeUpdate={onTime} onSeeking={onSeeking} onRateChange={onRate} onPlay={onPlay} onPause={() => void send()} onEnded={onEnded}
          className="w-full rounded-lg bg-black" style={{ aspectRatio: '16 / 9' }} />
        <p className="text-xs text-gray-500 text-center mt-2">Turn the sound on. On a phone, turn it sideways or tap full screen.</p>
        {!signed && (
          <div className="mt-3" data-training-progress>
            <div className="h-2 rounded-full bg-gray-200 overflow-hidden"><div className={`h-full ${watched ? 'bg-green-600' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} /></div>
            <p className="text-xs text-gray-600 mt-1.5">
              {watched ? (quiz ? 'You watched the whole video. Pass the quiz below, then sign.' : 'You watched the whole video. Sign below to finish.') : `Watched ${clock(shown)} of ${clock(duration)}. Watch it all the way through${quiz ? ', pass the quiz,' : ''} then sign. It cannot be skipped ahead.${stops.length ? ` It stops ${stops.length} times to ask a question.` : ''}`}
            </p>
            {note && <p className="text-xs text-amber-700 mt-1">{note}</p>}
          </div>
        )}
      </div>

      {asking !== null && stops[asking] && !watched && (
        <TrainingCheckpoint key={asking} slug={slug} index={asking} total={stops.length} section={stops[asking].after} questions={stops[asking].questions} onPassed={onPassed} onRewatch={onRewatch} />
      )}

      {signed ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-4 mb-4" data-training-signed>
          <div className="text-xs font-semibold uppercase tracking-wide text-green-700 mb-1">Training completed</div>
          <p className="text-sm text-green-900">{signed.statement}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {signed.signature && <img src={signed.signature} alt="Signature" className="h-20 w-auto rounded bg-white border border-green-100 mt-3" />}
          <p className="text-xs text-green-800 mt-1.5">Signed by {signed.name} on {signed.date}{quizScore ? ` · Quiz ${quizScore}` : ''}</p>
          {practical && (practical.done ? (
            <p className="text-sm text-green-900 mt-3 pt-3 border-t border-green-200" data-training-practical="done">Hands-on evaluation passed on {practical.done.date} with {practical.done.by}{practical.done.machine ? ` (${practical.done.machine})` : ''}.</p>
          ) : (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 mt-3" data-training-practical="needed"><span className="font-semibold">Hands-on evaluation still needed.</span> Someone from the office will watch you run the machine and sign you off. Do not run it by yourself until then.</p>
          ))}
        </div>
      ) : watched && quiz ? (
        <TrainingQuiz slug={slug} pass={quiz.pass} questions={quiz.questions} />
      ) : watched ? (
        <div className="mb-4" data-training-sign>
          <div className="rp-card p-4 mb-2 border-l-4 border-blue-600">
            <h2 className="rp-card-title mb-1">Sign for this training</h2>
            <p className="text-sm text-gray-700">{statement}</p>
            <p className="text-xs text-gray-500 mt-2">Signing as {signerName}. Your signature goes on your training record with today&apos;s date.</p>
          </div>
          <SignaturePad title="Signature" onSave={async url => { const r = await signTraining(slug, url); if (!r.error) router.refresh(); return r }} />
        </div>
      ) : (
        <div className="rp-card p-4 mb-4 text-sm text-gray-600" data-training-locked>
          <span className="font-semibold text-gray-900">{quiz ? 'Quiz and signature: ' : 'Signature: '}</span>{quiz ? 'open when you have watched the whole video.' : 'opens when you have watched the whole video.'}
        </div>
      )}

      {chapters.length > 0 && (
        <div className="rp-card p-4 mb-4">
          <h2 className="rp-card-title mb-2">Jump to a part</h2>
          <ul className="sm:columns-2 gap-x-8">
            {chapters.map(c => {
              const open = free || c.at <= shown + 1.5
              return (
                <li key={c.at} className="break-inside-avoid">
                  <button type="button" onClick={() => jump(c.at)} aria-disabled={!open}
                    className={`w-full flex items-center justify-between gap-3 py-2 text-left text-sm border-b border-gray-100 ${open ? 'text-gray-700 hover:text-blue-600' : 'text-gray-400'}`}>
                    <span>{c.label}</span>
                    <span className="text-xs tabular-nums text-gray-500">{clock(c.at)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}
