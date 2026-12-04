'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveTrainingPractical } from '@/app/(app)/training/actions'
import { SignaturePad } from '@/components/svc/signature-pad'

/** The hands-on evaluation checklist. Every line has to be checked, then the evaluator signs. */
export function PracticalForm({ slug, profileId, operator, evaluator, intro, items }: { slug: string; profileId: string; operator: string; evaluator: string; intro: string; items: string[] }) {
  const router = useRouter()
  const [checked, setChecked] = useState<boolean[]>(() => items.map(() => false))
  const [machine, setMachine] = useState('')
  const [notes, setNotes] = useState('')
  const all = checked.every(Boolean) && machine.trim().length > 0

  return (
    <div data-training-practical-form>
      <div className="rp-card p-4 mb-4">
        <p className="text-sm text-gray-700 mb-4">{intro}</p>
        <label className="block text-sm font-semibold text-gray-900 mb-1" htmlFor="machine">Machine</label>
        <input id="machine" value={machine} onChange={e => setMachine(e.target.value)} placeholder="BC1, BC2, BC3 or the rental" maxLength={120}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm mb-4" />
        <ul className="divide-y divide-gray-100">
          {items.map((t, i) => (
            <li key={i}>
              <label className="flex items-start gap-3 py-2.5 text-sm text-gray-800 cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-5 w-5" checked={checked[i]} onChange={e => setChecked(c => c.map((v, k) => (k === i ? e.target.checked : v)))} />
                <span>{t}</span>
              </label>
            </li>
          ))}
        </ul>
        <label className="block text-sm font-semibold text-gray-900 mt-4 mb-1" htmlFor="notes">Notes (optional)</label>
        <textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
      </div>
      {all ? (
        <>
          <div className="rp-card p-4 mb-2 border-l-4 border-blue-600">
            <p className="text-sm text-gray-700">I watched {operator} run the machine and do every line above correctly. Signing as {evaluator}.</p>
          </div>
          <SignaturePad title="Evaluator signature" onSave={async url => { const r = await saveTrainingPractical(slug, profileId, { checked, machine, notes, signature: url }); if (!r.error) router.refresh(); return r }} />
        </>
      ) : (
        <div className="rp-card p-4 text-sm text-gray-600">Enter the machine and check every line to open the signature. If something was not done right, have {operator} do it again, or leave this page and come back another day.</div>
      )}
    </div>
  )
}
