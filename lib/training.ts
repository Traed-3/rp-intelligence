// ============================================================
// Training (Trae, 11/23/26): company training videos, starting with the DOT pre-trip inspection.
// One entry per video. The files live in the private Supabase bucket TRAINING_BUCKET (the same private bucket as
// Technical Help, under training-<slug>/) and are only ever handed out as short-lived signed links to someone
// who is signed in (app/(app)/training/*).
// To add a video: `node scripts/upload-help-files.mjs training-<slug> --video file.mp4 --poster file.jpg`,
// then add an entry here (with its exact length in `seconds`).
//
// Sign-off (Trae, 11/30/26): every video has to be watched all the way through, with no skipping ahead, and then
// signed. The record is in `training_records` (one row per person per video per `version`); the rules are the pure
// functions at the bottom of this file, used by app/(app)/training/actions.ts.
// PURE module: no server-only imports (the player imports it).
// ============================================================

import { HELP_BUCKET } from '@/lib/help'

export const TRAINING_BUCKET = HELP_BUCKET

export type TrainingVideo = {
  slug: string
  title: string
  /** One line for the tile on /training. */
  summary: string
  /** Who it is for, shown as a small tag. */
  audience: string
  /** Paths inside TRAINING_BUCKET. `seconds` is the real length of the file: the sign-off is measured against it. */
  video: { path: string; poster?: string; length: string; seconds: number }
  /** Parts of the video a person can jump to. `at` is seconds from the start. */
  chapters: { at: number; label: string }[]
  /** A form in the app that goes with the video (shown only to people who may open it). */
  form?: { href: string; label: string }
  /** Bump when the video is replaced with new content: everyone has to watch and sign the new one. */
  version: number
  /** Has a quiz that must be passed before signing / a hands-on evaluation the office signs (both in lib/training-quiz.ts). */
  hasQuiz?: boolean
  hasPractical?: boolean
  /** Still being reviewed: only the office (TRAINING_OFFICE_ROLES) sees it until this is taken off. */
  review?: boolean
}

export const TRAINING_VIDEOS: TrainingVideo[] = [
  {
    slug: 'lockout-tagout',
    title: 'Lockout / Tagout: Fueling Equipment',
    summary: 'How Rappahannock Petroleum locks out, tags and tests dispensers, pumps and panels before anyone works on them: the six steps, the RP LOTO form, and the rules that never bend.',
    audience: 'Everyone who works on fueling equipment',
    video: { path: 'training-lockout-tagout/video.mp4', poster: 'training-lockout-tagout/poster.jpg', length: '7:33', seconds: 453.7 },
    chapters: [
      { at: 0, label: 'Why we lock out' },
      { at: 29, label: 'What lockout / tagout is' },
      { at: 65, label: 'Energy at a fuel site' },
      { at: 120, label: 'The emergency stop is not a lockout' },
      { at: 139, label: 'Your lockout kit' },
      { at: 173, label: 'Step 1: Notify' },
      { at: 198, label: 'Step 2: Shut down' },
      { at: 209, label: 'Step 3: Isolate' },
      { at: 240, label: 'Step 4: Lock and tag' },
      { at: 293, label: 'Step 5: Verify' },
      { at: 341, label: 'Step 6: Restore' },
      { at: 369, label: 'If the lock\'s owner is gone' },
      { at: 393, label: 'Closures: disconnected, not locked' },
      { at: 423, label: 'Your responsibility' },
    ],
    version: 1,
  },
  {
    slug: 'skid-steer',
    title: 'Skid Steer Operator Training',
    summary: 'The full skid steer operator course: standards, operator fitness, the cab, the daily inspection, tracks, lift arms and attachments, stability and capacity, slopes and weather, travel and load handling, communication, and how we run the machine at gas stations to pull dispensers, break out tank tops and replace tanks.',
    audience: 'Everyone who runs or works around a skid steer',
    video: { path: 'training-skid-steer/video.mp4', poster: 'training-skid-steer/poster.jpg', length: '21:18', seconds: 1278.2 },
    chapters: [
      { at: 0, label: 'Introduction' },
      { at: 35, label: 'Standards and Why We Train' },
      { at: 77, label: 'Safe Operation Begins With You' },
      { at: 152, label: 'Inside the Cab' },
      { at: 261, label: 'Walk-Around Inspection' },
      { at: 361, label: 'Tracks and Undercarriage' },
      { at: 402, label: 'Lift Arms and Attachments' },
      { at: 529, label: 'How It Stays Upright' },
      { at: 597, label: 'Capacity' },
      { at: 683, label: 'Ground, Slopes and Weather' },
      { at: 780, label: 'Getting In and Out' },
      { at: 828, label: 'Traveling and Handling Loads' },
      { at: 912, label: 'People and Communication' },
      { at: 964, label: 'The Fuel Site' },
      { at: 1029, label: 'Pulling Dispensers' },
      { at: 1075, label: 'Breaking and Hauling Concrete' },
      { at: 1112, label: 'Tank Replacements' },
      { at: 1145, label: 'Roads, Ramps and Trailers' },
      { at: 1203, label: 'Fuel, Problems and Parking' },
      { at: 1241, label: 'Your Responsibility' },
    ],
    version: 2,
    hasQuiz: true,
    hasPractical: true,
  },
  {
    slug: 'mini-excavator',
    title: 'Mini Excavator Operator Training',
    summary: 'The full mini excavator operator course for fuel site work: standards, the cab and hydraulic lock, the daily inspection, tracks, blade and the quick coupler, stability and lifting, slopes, the swing radius, digging near marked and unmarked lines, trenches, power lines, signals, and loading and hauling.',
    audience: 'Everyone who runs or works around the mini excavator',
    video: { path: 'training-mini-excavator/video.mp4', poster: 'training-mini-excavator/poster.jpg', length: '15:37', seconds: 937.38 },
    chapters: [
      { at: 0, label: 'Introduction' },
      { at: 37, label: 'Standards and Why We Train' },
      { at: 80, label: 'Safe Operation Begins With You' },
      { at: 129, label: 'Inside the Cab' },
      { at: 202, label: 'Walk-Around Inspection' },
      { at: 247, label: 'Tracks, Blade and Coupler' },
      { at: 302, label: 'How It Stays Upright' },
      { at: 348, label: 'Lifting With the Excavator' },
      { at: 408, label: 'Ground, Slopes and Weather' },
      { at: 464, label: 'Getting On and Starting Up' },
      { at: 496, label: 'The Swing Radius' },
      { at: 547, label: 'Digging Near Utilities' },
      { at: 614, label: 'The Fuel Site' },
      { at: 671, label: 'Trenches and Excavations' },
      { at: 723, label: 'Breaking and Loading Concrete' },
      { at: 762, label: 'Power Lines' },
      { at: 797, label: 'Signals and Teamwork' },
      { at: 825, label: 'Loading and Hauling' },
      { at: 866, label: 'Fuel, Problems and Parking' },
      { at: 903, label: 'Your Responsibility' },
    ],
    version: 1,
    hasQuiz: true,
    hasPractical: true,
  },
  {
    slug: 'scissor-lift',
    title: 'Scissor Lift Operator Training',
    summary: 'The scissor lift operator course for fuel site work, built around our JLG 260MRT: the controls and emergency lowering, the daily inspection and function test, fall protection, capacity and the extension deck, ground and slopes, crush points under the canopy, power lines, wind, fuel drops and vents, and hauling it on the trailer.',
    audience: 'Everyone who runs or rides the scissor lift',
    video: { path: 'training-scissor-lift/video.mp4', poster: 'training-scissor-lift/poster.jpg', length: '12:59', seconds: 779.25 },
    chapters: [
      { at: 0, label: 'Introduction' },
      { at: 34, label: 'Standards and Why We Train' },
      { at: 79, label: 'Safe Operation Begins With You' },
      { at: 114, label: 'Know Our Lift' },
      { at: 173, label: 'Pre-Start Inspection' },
      { at: 219, label: 'Function Test' },
      { at: 258, label: 'Getting On and Fall Protection' },
      { at: 312, label: 'Capacity and the Extension Deck' },
      { at: 359, label: 'Checking the Ground' },
      { at: 404, label: 'Raising and Driving' },
      { at: 444, label: 'Overhead: Crush Points' },
      { at: 484, label: 'Power Lines' },
      { at: 523, label: 'Wind and Weather' },
      { at: 549, label: 'The Fuel Site' },
      { at: 598, label: 'People on the Ground' },
      { at: 622, label: 'Emergencies' },
      { at: 661, label: 'Loading and Hauling' },
      { at: 699, label: 'Fuel, Problems and Parking' },
      { at: 745, label: 'Your Responsibility' },
    ],
    version: 1,
    hasQuiz: true,
    hasPractical: true,
    review: true,
  },
  {
    slug: 'pre-trip-inspection',
    title: 'DOT Pre-Trip Inspection',
    summary: 'The Rappahannock Petroleum pre-trip inspection for our non-CDL trucks and trailers, in the same nine steps as the checklist in your cab.',
    audience: 'Everyone who drives an RP truck',
    video: { path: 'training-pre-trip-inspection/video.mp4', poster: 'training-pre-trip-inspection/poster.jpg', length: '10:13', seconds: 613 },
    chapters: [
      { at: 0, label: 'Before you start' },
      { at: 35, label: 'Step 1: Approach' },
      { at: 97, label: 'Step 2: Engine compartment' },
      { at: 135, label: 'Step 3: Cab and start-up' },
      { at: 190, label: 'Step 4: Lights' },
      { at: 226, label: 'Step 5: Walkaround' },
      { at: 289, label: 'Step 6: Trailer and coupling' },
      { at: 386, label: 'Step 7: Load securement' },
      { at: 456, label: 'Step 8: Emergency equipment' },
      { at: 492, label: 'Step 9: Brake check' },
      { at: 578, label: 'If a DOT officer stops you' },
    ],
    form: { href: '/forms/pre-trip', label: 'Fill out a Pre-Trip Inspection' },
    version: 1,
  },
]

export const trainingVideoBySlug = (slug: string) => TRAINING_VIDEOS.find(v => v.slug === slug)

/** 97 -> "1:37" */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

// ---- sign-off ---------------------------------------------------------------------------------------------------

/** The office: sees everyone's training records, and videos that are still in review. */
export const TRAINING_OFFICE_ROLES: readonly string[] = ['owner', 'manager', 'construction_manager', 'construction_superintendent', 'construction_admin', 'shop_manager', 'office_staff']
export const isTrainingOffice = (role: string | null | undefined) => TRAINING_OFFICE_ROLES.includes(role ?? '')
/** Who may sign a hands-on evaluation: the office, and anyone the office has switched on as a foreman (profiles.training_evaluator). */
export const canEvaluateTraining = (p: { role?: string | null; training_evaluator?: boolean | null } | null | undefined) => isTrainingOffice(p?.role) || p?.training_evaluator === true
/** The videos this role may open. */
export const trainingVideosFor = (role: string | null | undefined) => TRAINING_VIDEOS.filter(v => !v.review || isTrainingOffice(role))

/** What the person agrees to when they sign. Kept on the record word for word. */
export const trainingStatement = (v: Pick<TrainingVideo, 'title'>) =>
  `I watched the entire "${v.title}" training video. I understand it, and I am responsible for following it on every job.`

/** A first report may be this many seconds in; after that the mark may run this much faster than the clock (timer drift); and this close to the end counts as the end. */
export const PROGRESS_SLACK = 15
export const PROGRESS_RATE = 1.15
export const END_SLACK = 4

/**
 * How far this person has now watched. The player reports where it is; the server only lets the mark move forward
 * as fast as real time has passed since the last report, so dragging the bar to the end, or a stream of made-up
 * reports, does not count as watching (the allowance is by the clock, not per report). It never moves backward.
 */
export function nextFurthest(prev: { furthest: number; atMs: number } | null, reported: number, nowMs: number, duration: number): number {
  const had = prev?.furthest ?? 0
  const allowed = prev ? had + Math.max(0, (nowMs - prev.atMs) / 1000) * PROGRESS_RATE : PROGRESS_SLACK
  const r = Number.isFinite(reported) ? reported : 0
  return Math.max(had, Math.min(r, allowed, duration))
}
export const isWatchedThrough = (furthest: number, duration: number) => duration > 0 && furthest >= duration - END_SLACK

export type TrainingRecord = {
  id: string; company_id: string; profile_id: string | null; person_name: string | null; slug: string; version: number
  furthest_seconds: number; started_at: string; watched_at: string | null
  signed_name: string | null; signature: string | null; statement: string | null; signed_at: string | null; updated_at: string
  checkpoints_passed: number
  quiz_score: number | null; quiz_total: number | null; quiz_attempts: number; quiz_passed_at: string | null
  practical_at: string | null; practical_by: string | null; practical_by_name: string | null; practical_signature: string | null
  practical_machine: string | null; practical_notes: string | null; practical_items: string[] | null
}
export type TrainingStatus = 'not_started' | 'in_progress' | 'needs_quiz' | 'needs_signature' | 'needs_evaluation' | 'complete'
type StatusRecord = Pick<TrainingRecord, 'watched_at' | 'signed_at' | 'furthest_seconds'> & Partial<Pick<TrainingRecord, 'quiz_passed_at' | 'practical_at'>>
/** Where a person stands on a video. Pass the video so its quiz and hands-on evaluation count. */
export const trainingStatus = (r: StatusRecord | null | undefined, v?: Pick<TrainingVideo, 'hasQuiz' | 'hasPractical'>): TrainingStatus =>
  !r ? 'not_started'
    : r.signed_at ? (v?.hasPractical && !r.practical_at ? 'needs_evaluation' : 'complete')
    : r.watched_at ? (v?.hasQuiz && !r.quiz_passed_at ? 'needs_quiz' : 'needs_signature')
    : Number(r.furthest_seconds) > 0 ? 'in_progress' : 'not_started'
export const STATUS_LABEL: Record<TrainingStatus, string> = {
  not_started: 'Not started', in_progress: 'In progress', needs_quiz: 'Watched - needs quiz', needs_signature: 'Needs signature',
  needs_evaluation: 'Signed - needs hands-on evaluation', complete: 'Completed',
}
export const STATUS_TONE: Record<TrainingStatus, string> = {
  complete: 'bg-green-100 text-green-800', needs_evaluation: 'bg-amber-100 text-amber-800', needs_signature: 'bg-amber-100 text-amber-800',
  needs_quiz: 'bg-amber-100 text-amber-800', in_progress: 'bg-blue-100 text-blue-800', not_started: 'bg-gray-100 text-gray-600',
}
/** "11/30/2026" in Eastern time. */
export const trainingDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York' }) : '')
