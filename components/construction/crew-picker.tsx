'use client'

import { useActionState, useState } from 'react'
import { setCrew, type CrewState } from '@/app/(app)/construction/crew/actions'
import { Button } from '@/components/ui/button'

export type PickPerson = { initials: string; name: string }

/**
 * Set or change who is on a site for the day. With `site` it is the small "Change crew" control on a stop;
 * without it, it is the "Put a crew on a job" form where the site number is typed.
 */
export function CrewPicker({ date, site, jobId, current, manual, people, sites, label }: {
  date: string
  site?: string
  jobId?: string | null
  current?: string[]
  manual?: boolean
  people: PickPerson[]
  sites?: string[]
  label?: string
}) {
  const [open, setOpen] = useState(!site)
  const [state, action, pending] = useActionState(async (prev: CrewState, fd: FormData) => {
    const res = await setCrew(prev, fd)
    // A stop's own control closes once it has saved; the typed form stays open for the next one.
    if (res?.ok && site) setOpen(false)
    return res
  }, null)

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-primary hover:underline">
        {label ?? (current?.length ? 'Change crew' : 'Set crew')}
      </button>
    )
  }
  const on = new Set((current ?? []).map(c => c.toUpperCase()))
  return (
    <form action={action} className={site ? 'mt-2 rounded-md border border-hairline bg-raised/50 p-3' : undefined}>
      <input type="hidden" name="date" value={date} />
      {site
        ? <><input type="hidden" name="site_number" value={site} />{jobId && <input type="hidden" name="job_id" value={jobId} />}</>
        : (
          <label className="mb-3 block text-xs font-semibold text-muted-foreground">
            Site or job number
            <input name="site_number" list="crew-sites" required autoComplete="off" placeholder="34006" className="rp-input mt-1 w-full" />
            <datalist id="crew-sites">{(sites ?? []).map(s => <option key={s} value={s} />)}</datalist>
          </label>
        )}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {people.map(p => (
          <label key={p.initials} className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" name="crew" value={p.initials} defaultChecked={on.has(p.initials)} className="size-4" />
            <span className="truncate">{p.name} <span className="text-xs text-muted-foreground">{p.initials}</span></span>
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending ? 'Saving…' : 'Save crew'}</Button>
        {site && <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>}
        {site && manual && (
          <Button type="submit" size="sm" variant="ghost" name="intent" value="reset" disabled={pending} title="Drop this change and use the initials on the Master Schedule again">
            Back to Master Schedule
          </Button>
        )}
        {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
        {state?.ok && !site && <span className="text-xs text-muted-foreground">{state.ok}</span>}
      </div>
    </form>
  )
}
