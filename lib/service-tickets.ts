// ============================================================
// SERVICE TICKETS — pure helpers (no server imports).
// The field document a tech fills on a phone: what was found, what was
// done, hours + trips per day, parts pulled from the truck, photos, and
// two signatures. A signed ticket becomes an invoice through the rate card.
// ============================================================
import type { LineItemInput } from '@/lib/billing'

export const TICKET_STATUSES = [
  { value: 'open',       label: 'Open',        className: 'bg-gray-100 text-gray-700 border-gray-200' },
  { value: 'dispatched', label: 'Dispatched',  className: 'bg-blue-100 text-blue-800 border-blue-200' },
  { value: 'on_site',    label: 'On site',     className: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'complete',   label: 'Work done',   className: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  { value: 'signed',     label: 'Signed',      className: 'bg-green-200 text-green-900 border-green-300' },
  { value: 'invoiced',   label: 'Invoiced',    className: 'bg-green-100 text-green-800 border-green-200' },
  { value: 'void',       label: 'Void',        className: 'bg-gray-100 text-gray-400 border-gray-200' },
] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]['value']
/** Statuses a tech may pick himself. Work done comes from turning the ticket in; Signed, Invoiced and Void are the office's. */
export const TECH_STATUSES: readonly string[] = ['open', 'dispatched', 'on_site']
/** A ticket nobody may edit any more (short of the office reopening it). */
export const LOCKED_STATUSES: readonly string[] = ['signed', 'invoiced', 'void']

/** What the tech says when he turns the ticket in. Same two answers the paper ticket email carries (COMPLETE / RTN). */
export const COMPLETIONS = [
  { value: 'complete', label: 'Job complete' },
  { value: 'rtn',      label: 'Return trip needed' },
] as const
export type Completion = (typeof COMPLETIONS)[number]['value']
export function completionLabel(v: string | null | undefined) { return COMPLETIONS.find(c => c.value === v)?.label ?? null }

/** What is still missing before a ticket can be turned in. Empty = good to go. */
export function turnInProblems(t: { work_performed?: string | null; store_number?: string | null }, laborDays: number, completion: string | null, rtnReason: string | null): string[] {
  const out: string[] = []
  if (!COMPLETIONS.some(c => c.value === completion)) out.push('Pick Job complete or Return trip needed.')
  if (completion === 'rtn' && !rtnReason?.trim()) out.push('Say why a return trip is needed.')
  if (!t.store_number?.trim()) out.push('Add the store number.')
  if (!t.work_performed?.trim()) out.push('Fill in Work performed and press Save details.')
  if (laborDays < 1) out.push('Add your hours.')
  return out
}

/** Today in Eastern time as YYYY-MM-DD (the server and a late-evening phone can both be on tomorrow's UTC date). */
export function todayEastern(now: Date = new Date()) { return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) }
export function ticketStatusMeta(v: string) { return TICKET_STATUSES.find(s => s.value === v) ?? TICKET_STATUSES[0] }

export const CHARGE_TYPES = [
  { value: 'billable',  label: 'Billable' },
  { value: 'no_charge', label: 'No charge' },
  { value: 'warranty',  label: 'Warranty' },
  { value: 'contract',  label: 'Contract / PM' },
  { value: 'callback',  label: 'Callback' },
] as const

export const BRANDS = ['7-Eleven', 'Sunoco', 'Wawa', 'Sheetz', 'Global', 'Independent'] as const

/** Which of the four RPS rate cards a brand bills at. */
export function rateCardNameForBrand(brand: string | null | undefined): '7-Eleven' | 'Global' | 'Sunoco' | 'Independent' {
  const b = (brand ?? '').toLowerCase()
  if (b.includes('7-eleven') || b.includes('7eleven') || b.includes('7 eleven')) return '7-Eleven'
  if (b.includes('sunoco')) return 'Sunoco'
  if (b.includes('global')) return 'Global'
  return 'Independent'
}

/** Brand name from a Service Dispatch work order (portal + client name). */
export function brandFromWorkOrder(sourcePortal: string | null | undefined, clientName: string | null | undefined): string {
  const p = (sourcePortal ?? '').toLowerCase(), c = (clientName ?? '').toLowerCase()
  if (p === '7help' || c.includes('7-eleven')) return '7-Eleven'
  if (p === 'wtsc' || c.includes('wawa')) return 'Wawa'
  if (p === 'it_service_desk' || c.includes('sunoco')) return 'Sunoco'
  if (c.includes('sheetz')) return 'Sheetz'
  if (c.includes('global')) return 'Global'
  return clientName?.trim() || 'Independent'
}

/** Observed on 74 of 112 finals: disposables are billed per tech-day at $17.50. */
export const DISPOSABLES_PER_TECH_DAY = 17.5
/** Observed on 112 of 113 finals: 6% sales tax on material only. */
export const DEFAULT_SERVICE_TAX = 0.06

export type TicketLabor = { work_date: string; kind: 'labor' | 'trip' | 'overtime'; hours: number; tech_id?: string | null }
export type TicketPart = { description: string; quantity: number; unit_cost?: number | null; sell_price?: number | null; part_id?: string | null; charge_type?: string | null; is_stock?: boolean | null }
export type RateCard = { labor_rate: number; overtime_rate?: number | null; trip_rate?: number | null; trip_mode?: string | null }

const mdy = (d: string) => { const [y, m, day] = d.slice(0, 10).split('-'); return `${Number(m)}/${Number(day)}/${y.slice(2)}` }

/**
 * Turn a ticket's labor and parts into invoice lines in the exact layout Peggy
 * builds by hand today: "Labor M/D/YY" + "Trip" rows per day, one Disposables
 * row per tech-day, then parts. Labor rate comes from the customer's rate card.
 */
export function buildInvoiceLines(labor: TicketLabor[], parts: TicketPart[], card: RateCard, opts: { disposablesPerDay?: number } = {}): LineItemInput[] {
  const lines: LineItemInput[] = []
  const days = [...labor].sort((a, b) => a.work_date.localeCompare(b.work_date))
  const tripRate = card.trip_mode === 'none' ? 0 : (card.trip_rate ?? card.labor_rate)
  for (const l of days) {
    if (l.kind === 'trip') lines.push({ section: 'basic', description: 'Trip', labor_hours: l.hours, labor_rate: tripRate, item_type: 'trip' })
    else lines.push({ section: 'basic', description: `Labor ${mdy(l.work_date)}${l.kind === 'overtime' ? ' (OT)' : ''}`, labor_hours: l.hours, labor_rate: l.kind === 'overtime' ? (card.overtime_rate ?? card.labor_rate * 1.5) : card.labor_rate, item_type: 'labor' })
  }
  const techDays = new Set(days.filter(l => l.kind !== 'trip').map(l => `${l.tech_id ?? 'x'}|${l.work_date.slice(0, 10)}`)).size
  if (techDays > 0) lines.push({ section: 'basic', description: 'Disposables', quantity: techDays, unit_cost: opts.disposablesPerDay ?? DISPOSABLES_PER_TECH_DAY, item_type: 'disposables' })
  for (const p of parts) {
    const billable = !p.charge_type || p.charge_type === 'billable'
    lines.push({ section: 'basic', description: billable ? p.description : `${p.description} (${p.charge_type})`, quantity: p.quantity, unit_cost: billable ? (p.sell_price ?? 0) : 0, item_type: 'material', part_id: p.part_id ?? null, is_stock: !!p.is_stock })
  }
  return lines.map((l, i) => ({ ...l, line_no: i + 1 }))
}

/**
 * Roles that can create, edit and sign field tickets. SERVICE ONLY (Trae, 2026-11-25): a service call is one ticket per
 * call. Construction is many tickets per job with a closeout and a cost reconciliation, so construction crews post a
 * Daily Update on the job instead; mechanics work repair tickets.
 */
export const SERVICE_TICKET_WRITE_ROLES = ['owner', 'manager', 'shop_manager', 'construction_manager', 'construction_superintendent', 'estimator', 'service_tech']
export function canWriteServiceTickets(role: string | null | undefined) { return !!role && SERVICE_TICKET_WRITE_ROLES.includes(role) }
/**
 * Who may FIX a ticket in the ticket log / review queue: tie it to its call or construction job, type it up, confirm the
 * signature, dismiss, re-read. The field-ticket writers plus office staff (Trae, 12/11/26: "let her fix", Kelly). Turning
 * one into a field ticket for invoicing stays with the writers (canWriteServiceTickets).
 */
export const TICKET_REVIEW_ROLES: readonly string[] = [...SERVICE_TICKET_WRITE_ROLES, 'office_staff']
export function canReviewTicketDocs(role: string | null | undefined) { return !!role && TICKET_REVIEW_ROLES.includes(role) }
/** One spelling of a site for matching a typed site to a job: letters and digits only, upper case ("SU -8001" = "SU8001"). */
export const siteKeyOf = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
