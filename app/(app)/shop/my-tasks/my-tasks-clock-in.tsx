'use client'

import { useTransition } from 'react'
import { startWork, pauseWork } from '@/app/(app)/shop/labor-actions'

export function MyTasksClockIn({
  ticketId,
  isActiveOnThis,
  isClockedIn,
}: {
  ticketId: string
  isActiveOnThis: boolean
  isClockedIn: boolean
}) {
  const [isPending, startTransition] = useTransition()

  function handleClockIn() {
    startTransition(async () => {
      await startWork(ticketId)
      window.location.reload()
    })
  }

  function handleClockOut() {
    startTransition(async () => {
      await pauseWork(ticketId)
      window.location.reload()
    })
  }

  if (!isClockedIn) return null

  if (isActiveOnThis) {
    return (
      <button
        onClick={handleClockOut}
        disabled={isPending}
        className="rp-round-button rp-round-red px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
      >
        {isPending ? '…' : 'Clock Out'}
      </button>
    )
  }

  return (
    <button
      onClick={handleClockIn}
      disabled={isPending}
      className="rp-round-button rp-round-green px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
    >
      {isPending ? '…' : 'Clock In'}
    </button>
  )
}
