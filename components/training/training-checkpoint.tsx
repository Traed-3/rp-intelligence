'use client'

import { useState, useTransition } from 'react'
import { answerTrainingCheckpoint } from '@/app/(app)/training/actions'

/** The question(s) at a stop inside a training video. The video stays paused until every one is answered right. */
export function TrainingCheckpoint({ slug, index, total, section, questions, onPassed, onRewatch }: {
  slug: string; index: number; total: number; section: string; questions: { q: string; options: string[] }[]
  onPassed: (passed: number) => void; onRewatch: () => void
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [wrong, setWrong] = useState<number[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [missed, setMissed] = useState(false)
  const [pending, start] = useTransition()
  const left = answers.filter(a => a === null).length

  const submit = () => start(async () => {
    setMsg(null)
    const r = await answerTrainingCheckpoint(slug, index, answers.map(a => a ?? -1))
    if (r.error) { setMsg(r.error); return }
    if (r.correct) { onPassed(r.passed ?? index + 1); return }
    setWrong(r.wrong ?? []); setMissed(true)
    setMsg('Not quite. Pick again, or watch that part again and then answer.')
  })

  return (
    <div className="rp-card p-4 mb-4 border-l-4 border-amber-500" data-training-checkpoint={index}>
      <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 mb-1">Question {index + 1} of {total} · {section}</div>
      <p className="text-sm text-gray-600 mb-3">The video is stopped. Answer to keep going.</p>
      <ol className="space-y-4">
        {questions.map((x, i) => (
          <li key={i} className={`rounded-lg p-3 ${wrong.includes(i) ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
            <p className="text-sm font-semibold text-gray-900 mb-2">{x.q}</p>
            <div className="space-y-1.5">
              {x.options.map((o, j) => (
                <label key={j} className="flex items-start gap-2.5 text-sm text-gray-800 cursor-pointer py-1.5">
                  <input type="radio" name={`cp${index}q${i}`} className="mt-0.5 h-5 w-5" checked={answers[i] === j}
                    onChange={() => { setAnswers(a => a.map((v, k) => (k === i ? j : v))); setWrong(w => w.filter(k => k !== i)) }} />
                  <span>{o}</span>
                </label>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {msg && <p className="text-sm text-red-700 mt-3" role="alert">{msg}</p>}
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" onClick={submit} disabled={pending || left > 0}
          className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {pending ? 'Checking…' : 'Answer and keep watching'}
        </button>
        {missed && <button type="button" onClick={onRewatch} className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700">Watch that part again</button>}
      </div>
    </div>
  )
}
