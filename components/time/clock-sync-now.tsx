'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clockSyncStatus, requestClockSync } from '@/app/(app)/time/board/actions'
import { cn } from '@/lib/utils'

// "Sync now" on the On the Clock board: pulls the newest truck-log mail and asks the Mac Studio to run the clock-in pass
// right away instead of waiting for the next 15-minute pass. See app/(app)/time/board/actions.ts.
type Step = 'idle' | 'mail' | 'waiting' | 'running' | 'done' | 'failed'
const POLL_MS = 2000, GIVE_UP_MS = 120_000, NO_ANSWER_MS = 60_000

const nowText = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' })

export function ClockSyncNow() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('idle')
  const [note, setNote] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const busy = step === 'mail' || step === 'waiting' || step === 'running'

  async function start() {
    if (busy) return
    setStep('mail'); setNote('Pulling the newest truck-log mail...')
    const r = await requestClockSync().catch(() => ({ error: 'Could not start the sync. Try again in a minute.' }))
    if ('error' in r) { setStep('failed'); setNote(r.error); return }
    const mailNote = r.mail
    setStep('waiting'); setNote('Waiting for the Mac Studio...')
    const began = Date.now()
    const poll = async () => {
      const s = await clockSyncStatus(r.id).catch(() => null)
      const waited = Date.now() - began
      if (s?.finished) {
        setStep(s.ok ? 'done' : 'failed')
        setNote(`${s.summary ?? (s.ok ? 'Done.' : 'The sync failed.')}${mailNote ? ` ${mailNote}` : ''} (${nowText()})`)
        router.refresh()
        return
      }
      if (s?.picked) { setStep('running'); setNote('Clocking people in from the truck log...') }
      else if (waited > NO_ANSWER_MS) {
        setStep('failed')
        setNote('The Mac Studio has not answered. It may be off or asleep; the board still updates by itself every 15 minutes.')
        return
      }
      if (waited > GIVE_UP_MS) { setStep('failed'); setNote('The sync is taking too long. The board will catch up on the next pass.'); return }
      timer.current = setTimeout(poll, POLL_MS)
    }
    timer.current = setTimeout(poll, POLL_MS)
  }

  return (
    <>
      {note && (
        <p role="status" className={cn('max-w-[24rem] whitespace-normal text-right text-sm',
          step === 'failed' ? 'text-danger' : step === 'done' ? 'text-success' : 'text-muted-foreground')}>{note}</p>
      )}
      <Button variant="outline" onClick={start} disabled={busy}>
        <RefreshCw className={cn(busy && 'animate-spin')} aria-hidden />
        {busy ? 'Syncing...' : 'Sync now'}
      </Button>
    </>
  )
}
