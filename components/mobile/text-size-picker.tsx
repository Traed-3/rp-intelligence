'use client'

import { useOptimistic, useTransition } from 'react'
import { cn } from '@/lib/utils'
import { saveTextSize } from '@/app/(app)/settings/personalize/actions'
import { TEXT_SIZES, type TextSize } from '@/lib/ui-prefs'

/** The "A" on each button, drawn at a fixed size so the four choices look different no matter what is picked now. */
const SAMPLE_PX: Record<TextSize, number> = { standard: 15, large: 18, larger: 21, largest: 24 }

/**
 * Phone text size (Trae, 12/03/26). Sits on the phone home screen so every person has it. A tap saves right
 * away to the person's own account, so it follows them to any phone they sign in on.
 */
export function TextSizePicker({ value }: { value: TextSize }) {
  const [picked, setPicked] = useOptimistic(value)
  const [pending, start] = useTransition()

  return (
    <div className="rp-card p-4 text-left md:hidden">
      <div className="rp-label">Text size</div>
      <p className="rp-item-detail mt-1">Make the words bigger on your phone. Tap a size and it changes right away.</p>
      <div className="mt-3 grid grid-cols-1 gap-2" role="radiogroup" aria-label="Text size">
        {TEXT_SIZES.map(t => {
          const on = t.key === picked
          return (
            <button key={t.key} type="button" role="radio" aria-checked={on} disabled={pending && on}
              onClick={() => { if (!on) start(async () => { setPicked(t.key); await saveTextSize(t.key) }) }}
              className={cn('flex min-w-0 items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left transition-colors',
                on ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-card text-gray-600')}>
              <span aria-hidden className="w-7 shrink-0 text-center font-bold leading-none" style={{ fontSize: SAMPLE_PX[t.key] }}>A</span>
              <span className="min-w-0 text-sm font-semibold">{t.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
