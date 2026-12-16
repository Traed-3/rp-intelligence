import { CON_STAGE_LABEL } from '@/lib/con-stage'

/**
 * One construction job as the phone job pickers show it (Trae 12/16/26: on the iPhone only the site number
 * showed, so two open jobs at one site looked the same). Line 1 = site + WO#, line 2 = job #, brand, state,
 * stage and the start of the scope. `siblings` = how many open jobs share the site, so the picker can say so.
 * Pure data, safe in client components.
 */
export type JobChoice = { id: string; title: string; sub: string; siblings: number; hay: string }

export type JobChoiceRow = {
  id: string; site_number?: string | null; job_number?: string | null; work_order_number?: string | null
  gas_brand?: string | null; stage?: string | null; scope_of_work?: string | null; state?: string | null
}

/** Scope on one line: bracketed office notes dropped, whitespace squeezed, cut at `max` characters. */
export function scopeLine(scope: string | null | undefined, max = 80): string {
  const t = (scope ?? '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/**
 * `showWo` false hides the work order number (the locked-down outside-surveyor role only). Keeps the order it is given,
 * except that jobs at one site come together in job-number order (40312-26 before 40312-26A).
 */
export function jobChoices(rows: JobChoiceRow[], opts: { showWo?: boolean; brand?: boolean; state?: boolean } = {}): JobChoice[] {
  const { showWo = true, brand = true, state = true } = opts
  const key = (r: JobChoiceRow) => (r.site_number ?? '').trim().toUpperCase()
  const perSite = new Map<string, number>(), firstAt = new Map<string, number>()
  rows.forEach((r, i) => { const k = key(r); if (k) { perSite.set(k, (perSite.get(k) ?? 0) + 1); if (!firstAt.has(k)) firstAt.set(k, i) } })
  const at = (r: JobChoiceRow, i: number) => { const k = key(r); return k ? firstAt.get(k)! : i }
  const ordered = rows.map((r, i) => ({ r, i })).sort((a, b) =>
    at(a.r, a.i) - at(b.r, b.i) || (a.r.job_number ?? '').localeCompare(b.r.job_number ?? '', undefined, { numeric: true }) || a.i - b.i)
  return ordered.map(({ r }) => {
    const site = (r.site_number ?? '').trim()
    const wo = showWo ? (r.work_order_number ?? '').trim() : ''
    const title = [site || r.job_number || 'Job', wo].filter(Boolean).join(' · ')
    const sub = [
      r.job_number && r.job_number !== site ? r.job_number : '',
      brand ? r.gas_brand ?? '' : '',
      state ? r.state ?? '' : '',
      r.stage ? CON_STAGE_LABEL[r.stage] ?? r.stage : '',
      scopeLine(r.scope_of_work),
    ].filter(Boolean).join(' · ')
    const hay = `${title} ${sub} ${(r.scope_of_work ?? '').slice(0, 300)}`.toLowerCase()
    return { id: r.id, title, sub, siblings: site ? perSite.get(site.toUpperCase()) ?? 1 : 1, hay }
  })
}

/** Plain one-line text for places that still need a single string (a native <select>, a summary line). */
export const jobChoiceText = (c: Pick<JobChoice, 'title' | 'sub'>) => [c.title, c.sub].filter(Boolean).join(' — ')
