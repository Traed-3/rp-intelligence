'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ClickableRow } from '@/components/clickable-row'
import { DataTable } from '@/components/ui/data-table'
import { StatusPill, type Tone } from '@/components/ui/status-pill'
import { buttonVariants } from '@/components/ui/button'
import { MoveForm, type CsiSuggestions } from '@/components/inventory/customer-supplied-forms'
import { CSI_PATH } from '@/lib/customer-supplied'
import type { JobChoice } from '@/lib/job-choice'
import type { SiteHit } from '@/lib/site-survey'
import type { CsiResult } from '@/app/(app)/inventory/customer-supplied/actions'

/** One row as the list draws it (worked out on the server, so the browser gets no more than it shows). */
export type CsiRow = {
  id: string; title: string; type: string; serial: string | null; customer: string | null
  site: string | null; job: { label: string; href: string } | null
  status: string; statusLabel: string; tone: Tone; date: string; where: string | null
  photos: number; damaged: boolean; reference: string | null
}

export function CsiTable({ rows, canWrite, move, findSites, jobs, suggestions, me, showJob = true }: {
  rows: CsiRow[]; canWrite: boolean; move: (prev: CsiResult, fd: FormData) => Promise<CsiResult>
  findSites: (q: string) => Promise<SiteHit[]>; jobs: JobChoice[]; suggestions: CsiSuggestions; me: string; showJob?: boolean
}) {
  const router = useRouter()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [moving, setMoving] = useState(false)
  const all = rows.length > 0 && rows.every(r => picked.has(r.id))
  const flip = (id: string) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const done = useCallback(() => { setPicked(new Set()); setMoving(false); router.refresh() }, [router])

  return (
    <div>
      {canWrite && picked.size > 0 && (
        <div className="sticky top-0 z-10 mb-3 rounded-xl border border-hairline bg-card p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-sm text-foreground">{picked.size} ticked</b>
            <button type="button" onClick={() => setMoving(m => !m)} className={buttonVariants({ size: 'sm' })}>{moving ? 'Close' : 'Move / mark them…'}</button>
            <button type="button" onClick={() => { setPicked(new Set()); setMoving(false) }} className={buttonVariants({ size: 'sm', variant: 'outline' })}>Clear</button>
          </div>
          {moving && <div className="mt-3"><MoveForm key={[...picked].join()} ids={[...picked]} action={move} findSites={findSites} jobs={jobs} suggestions={suggestions} me={me} onDone={done} /></div>}
        </div>
      )}
      <DataTable>
        <thead>
          <tr>
            {canWrite && <th className="w-8"><input type="checkbox" aria-label="Tick all" checked={all} onChange={() => setPicked(all ? new Set() : new Set(rows.map(r => r.id)))} /></th>}
            <th>Item</th><th>Serial #</th><th>Customer</th><th>Site{showJob ? ' / job' : ''}</th><th>Where it is</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <ClickableRow key={r.id} href={`${CSI_PATH}/${r.id}`}>
              {canWrite && <td data-no-row-nav><input type="checkbox" aria-label={`Tick ${r.title}`} checked={picked.has(r.id)} onChange={() => flip(r.id)} /></td>}
              <td>
                <div className="font-medium text-foreground">{r.title}</div>
                <div className="text-xs text-muted-foreground">{[r.type, r.reference && `Slip ${r.reference}`, r.photos ? `${r.photos} photo${r.photos === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}</div>
                {r.damaged && <StatusPill tone="danger">Damaged</StatusPill>}
              </td>
              <td className="font-mono text-sm">{r.serial ?? <span className="text-muted-foreground">—</span>}</td>
              <td>{r.customer ?? <span className="text-muted-foreground">—</span>}</td>
              <td>
                <div className="font-medium">{r.site ?? <span className="text-muted-foreground">No site yet</span>}</div>
                {showJob && r.job && <Link href={r.job.href} className="text-xs text-brand hover:underline">{r.job.label}</Link>}
              </td>
              <td>
                <StatusPill tone={r.tone} dot>{r.statusLabel}</StatusPill>
                <div className="text-xs text-muted-foreground mt-0.5">{[r.date, r.where].filter(Boolean).join(' · ')}</div>
              </td>
              <td className="text-right text-xs text-muted-foreground whitespace-nowrap">Open →</td>
            </ClickableRow>
          ))}
        </tbody>
      </DataTable>
    </div>
  )
}
