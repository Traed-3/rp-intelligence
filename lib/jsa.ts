/**
 * JSA (Job Safety Analysis), Forms -> JSA. One per site per day: the crew lead picks the sheets from the library that
 * match the day's work, adds anything particular to the site, and the whole crew signs on the phone.
 *
 * PURE module: the shapes and rules the form, the PDF and the actions share. The sheets themselves are in
 * lib/jsa-library.ts (Tony Baker's 2022 JSAs, word for word).
 */
import { JSA_LIBRARY, type JsaTemplate, type JsaChemical } from '@/lib/jsa-library'

export type JsaExtra = { task: string; hazard: string; control: string }
export type JsaCrew = { name: string; signature: string; signed_at: string }
export type JsaRow = {
  id: string; company_id: string
  site_number: string | null; store_name: string | null; site_address: string | null
  jsa_date: string; prepared_by: string | null; work_description: string | null
  templates: string[]; sheets: JsaTemplate[]; extra: JsaExtra[]; notes: string | null; crew: JsaCrew[]
  status: 'draft' | 'complete'; completed_at: string | null; emailed_to: string | null; emailed_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}

export const MAX_CREW = 20
export const MAX_EXTRA = 12
/** The line the crew signs under, as printed on the paper sheet. */
export const ACK = 'I have reviewed and understand the above Job Safety Analysis Plan:'

/** The library sheets for a list of Ref. Numbers, in the library's order; unknown numbers are dropped. */
export function sheetsFor(refs: readonly string[] | null | undefined): JsaTemplate[] {
  const want = new Set(refs ?? [])
  return JSA_LIBRARY.filter(t => want.has(t.ref))
}
/** What the crew sees and the PDF prints: the copy saved on the row, else straight from the library. */
export const sheetsOf = (r: Pick<JsaRow, 'sheets' | 'templates'>): JsaTemplate[] => (r.sheets?.length ? r.sheets : sheetsFor(r.templates))

/** The hazard and control names used anywhere in the library: the suggestions for a site-specific row. */
const uniq = (xs: string[]) => [...new Set(xs)]
export const HAZARDS = uniq(JSA_LIBRARY.flatMap(t => t.tasks.flatMap(k => k.hazards.map(h => h.hazard)))).filter(h => h !== 'No hazard identified').sort()
export const CONTROLS = uniq(JSA_LIBRARY.flatMap(t => t.tasks.flatMap(k => k.hazards.flatMap(h => h.controls.map(c => c.c))))).filter(c => c !== 'No controls necessary').sort()

/** "PPE: Head Protection (Hard Hat, Bump Cap)" -> "Head Protection". Null when the control is not PPE. */
export const ppeOf = (control: string): string | null => { const m = control.match(/^PPE:\s*([^(]+)/i); return m ? m[1].trim() : null }
const PPE_ORDER = ['Head Protection', 'Eye/Face Protection', 'Hearing Protection', 'Respirator', 'Hand Protection', 'Foot Protection', 'Reflective Clothing', 'Protective Clothing', 'Fall Arrest Equipment']

/**
 * Required PPE for the day: each sheet's own Required PPE list plus every PPE control named in a task (a few sheets
 * call for PPE in the table that their list leaves off), plus PPE typed into a site-specific row. No repeats.
 */
export function requiredPpe(sheets: JsaTemplate[], extra: JsaExtra[] = []): string[] {
  const seen = new Map<string, string>()
  const add = (p: string | null) => { const v = p?.trim(); if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v) }
  for (const s of sheets) {
    s.ppe.forEach(add)
    for (const t of s.tasks) for (const h of t.hazards) for (const c of h.controls) add(ppeOf(c.c))
  }
  for (const e of extra) add(ppeOf(e.control))
  // "Protective Clothing (Full White suit...)" covers plain "Protective Clothing".
  const vals = [...seen.values()]
  const all = vals.filter(p => !vals.some(o => o.toLowerCase().startsWith(`${p.toLowerCase()} (`)))
  const rank = (p: string) => { const i = PPE_ORDER.findIndex(o => p.toLowerCase().startsWith(o.toLowerCase())); return i < 0 ? PPE_ORDER.length : i }
  return all.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}
export const requiredTraining = (sheets: JsaTemplate[]) => uniq(sheets.flatMap(s => s.training))
/** Chemicals across the sheets, one line per chemical (GASOLINE and Gasoline are the same); the longer description wins. */
export function chemicalsFor(sheets: JsaTemplate[]): JsaChemical[] {
  const by = new Map<string, JsaChemical>()
  for (const c of sheets.flatMap(s => s.chemicals)) {
    const k = c.name.trim().toLowerCase(), have = by.get(k)
    if (!have || c.desc.length > have.desc.length) by.set(k, { name: have?.name ?? c.name, desc: c.desc })
  }
  return [...by.values()]
}

/** Site-specific rows out of whatever the form posted: trimmed, blank rows dropped, capped. */
export function cleanExtra(v: unknown): JsaExtra[] {
  if (!Array.isArray(v)) return []
  const s = (x: unknown, max: number) => (typeof x === 'string' ? x : '').replace(/\s+/g, ' ').trim().slice(0, max)
  return v.map(r => ({ task: s((r as JsaExtra)?.task, 200), hazard: s((r as JsaExtra)?.hazard, 200), control: s((r as JsaExtra)?.control, 300) }))
    .filter(r => r.task || r.hazard || r.control).slice(0, MAX_EXTRA)
}

/** What still has to be filled in before the JSA can be finished. */
export function missingForFinish(r: Pick<JsaRow, 'site_number' | 'store_name' | 'prepared_by' | 'templates' | 'extra' | 'crew'>): string[] {
  const out: string[] = []
  if (!r.site_number?.trim() && !r.store_name?.trim()) out.push('Site (store number or name)')
  if (!r.prepared_by?.trim()) out.push('Prepared by')
  if (!r.templates?.length && !r.extra?.length) out.push("Today's work: pick at least one JSA sheet, or add a site-specific row")
  if (!r.crew?.length) out.push('Crew sign-in: at least one signature')
  return out
}

export const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${Number(m)}/${Number(dd)}/${y}` : d }
export const fmtStamp = (t: string | null | undefined) => t ? new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' }) : ''
/** "7-Eleven 34006" for headings and the PDF's site line. */
export const storeLine = (r: Pick<JsaRow, 'site_number' | 'store_name'>) => [r.store_name?.trim(), r.site_number?.trim()].filter(Boolean).join(' ')
/** The day's work in one line: the sheet titles. */
export const workLine = (r: Pick<JsaRow, 'sheets' | 'templates'>) => sheetsOf(r).map(s => s.title).join(', ')
const safe = (v: string | null | undefined, fallback: string) => (v ?? '').replace(/[^A-Za-z0-9 #-]+/g, ' ').replace(/\s+/g, ' ').trim() || fallback
/** Same name the crews gave the photos in Dropbox: "JSA 16335 2024-09-04.pdf". */
export const jsaFileName = (r: Pick<JsaRow, 'site_number' | 'store_name' | 'jsa_date'>) => `JSA ${safe(r.site_number || r.store_name, 'Site')} ${r.jsa_date}.pdf`
