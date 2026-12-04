'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setTrainingEvaluator } from '@/app/(app)/training/actions'

/** On Training records: the office marks a person as a foreman who may sign hands-on evaluations. */
export function EvaluatorToggle({ profileId, on }: { profileId: string; on: boolean }) {
  const router = useRouter()
  const [value, setValue] = useState(on)
  const [err, setErr] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <label className="flex items-center gap-2 text-xs text-gray-600 mt-1.5 cursor-pointer" data-evaluator-toggle>
      <input type="checkbox" className="h-4 w-4" checked={value} disabled={pending}
        onChange={e => { const next = e.target.checked; setValue(next); setErr(null); start(async () => { const r = await setTrainingEvaluator(profileId, next); if (r.error) { setValue(!next); setErr(r.error) } else router.refresh() }) }} />
      <span>Foreman: can sign hands-on evaluations</span>
      {err && <span className="text-red-600">{err}</span>}
    </label>
  )
}
