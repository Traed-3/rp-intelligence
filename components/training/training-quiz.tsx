'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { submitTrainingQuiz } from '@/app/(app)/training/actions'

/** The quiz under a training video. Opens once the video has been watched; has to be passed before signing. */
export function TrainingQuiz({ slug, pass, questions }: { slug: string; pass: number; questions: { q: string; options: string[] }[] }) {
  const router = useRouter()
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [wrong, setWrong] = useState<number[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const left = answers.filter(a => a === null).length

  const submit = () => start(async () => {
    setMsg(null)
    const r = await submitTrainingQuiz(slug, answers.map(a => a ?? -1))
    if (r.error) { setMsg(r.error); return }
    if (r.passed) { router.refresh(); return }
    setWrong(r.wrong ?? [])
    setMsg(`You got ${r.score} of ${r.total}. You need ${r.pass} to pass. The ones you missed are marked in red: change them and try again. You can go back and watch any part of the video.`)
  })

  return (
    <div className="rp-card p-4 mb-4 border-l-4 border-blue-600" data-training-quiz>
      <h2 className="rp-card-title mb-1">Quiz</h2>
      <p className="text-sm text-gray-700 mb-4">{questions.length} questions. You need {pass} right to pass, then you sign.</p>
      <ol className="space-y-5">
        {questions.map((x, i) => (
          <li key={i} className={`rounded-lg p-3 ${wrong.includes(i) ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
            <p className="text-sm font-semibold text-gray-900 mb-2">{i + 1}. {x.q}</p>
            <div className="space-y-1.5">
              {x.options.map((o, j) => (
                <label key={j} className="flex items-start gap-2.5 text-sm text-gray-800 cursor-pointer py-1">
                  <input type="radio" name={`q${i}`} className="mt-0.5 h-4 w-4" checked={answers[i] === j}
                    onChange={() => { setAnswers(a => a.map((v, k) => (k === i ? j : v))); setWrong(w => w.filter(k => k !== i)) }} />
                  <span>{o}</span>
                </label>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {msg && <p className="text-sm text-red-700 mt-4" role="alert">{msg}</p>}
      <button type="button" onClick={submit} disabled={pending || left > 0}
        className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {pending ? 'Checking…' : left > 0 ? `${left} left to answer` : 'Submit answers'}
      </button>
    </div>
  )
}
