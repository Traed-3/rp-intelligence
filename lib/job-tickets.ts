import type { SupabaseClient } from '@supabase/supabase-js'
import { canReadConstruction } from '@/lib/construction'
import { PLATE_ASSIGN_ROLES } from '@/lib/role-access'

/** Job ticket (Forms -> Job Ticket): the day's work, signed by the tech and then by a manager. */
export type CrewLine = { name: string; hours: number | null }
export type JobTicketStatus = 'draft' | 'submitted' | 'signed'
export type JobTicketRow = {
  id: string; company_id: string; ticket_date: string; job_id: string | null; job_label: string | null
  work_order_id: string | null; work_order_number: string | null
  customer: string | null; location: string | null; work_performed: string | null; crew: CrewLine[] | null
  materials: string | null; notes: string | null
  tech_name: string | null; tech_signature: string | null; tech_signed_at: string | null
  manager_name: string | null; manager_title: string | null; manager_signature: string | null; manager_signed_at: string | null; manager_profile_id: string | null
  status: JobTicketStatus; submitted_at: string | null; emailed_to: string | null; emailed_at: string | null
  created_by: string | null; created_at: string; updated_at: string
}

export const MAX_CREW = 10

/** ISO time `days` ago: how far back finished projects / work orders still show in the picker. */
export const daysAgoIso = (days: number) => new Date(Date.now() - days * 86400000).toISOString()

/** One thing the tech can pull the ticket from: a construction project or a service work order. */
export type PickOption = { kind: 'job' | 'wo'; id: string; title: string; sub: string; jobLabel: string | null; customer: string | null; location: string | null; wo: string | null }

/** Managers can sign any ticket from their own phone and see everyone's tickets. */
export const canSignAsManager = (p: { role?: string | null }) => (PLATE_ASSIGN_ROLES as readonly string[]).includes(p.role ?? '')
/** Sees every ticket in the company, not just their own. */
export const seesAllJobTickets = (p: { id?: string; role?: string | null }) => canSignAsManager(p) || canReadConstruction({ id: p.id, role: p.role ?? undefined })

export async function loadJobTicket(admin: SupabaseClient, id: string, companyId: string): Promise<JobTicketRow | null> {
  const { data } = await admin.from('job_tickets').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  return (data as JobTicketRow | null) ?? null
}

export const crewHours = (r: Pick<JobTicketRow, 'crew'>) => (r.crew ?? []).reduce((t, c) => t + (Number(c.hours) || 0), 0)

/** What still has to be filled in before the tech can send the ticket for the manager's signature. */
export function missingForSubmit(r: Pick<JobTicketRow, 'job_label' | 'work_performed' | 'tech_name' | 'tech_signature'>): string[] {
  const out: string[] = []
  if (!r.job_label?.trim()) out.push('Job / site')
  if (!r.work_performed?.trim()) out.push('Work performed')
  if (!r.tech_name?.trim()) out.push('Tech name')
  if (!r.tech_signature) out.push('Tech signature')
  return out
}

export const STATUS_LABEL: Record<JobTicketStatus, string> = { draft: 'Draft', submitted: 'Needs manager signature', signed: 'Signed' }
export const STATUS_CLASS: Record<JobTicketStatus, string> = {
  draft: 'rp-stage rp-stage-needs-scheduled',
  submitted: 'bg-amber-100 text-amber-800 border border-amber-200',
  signed: 'rp-stage rp-stage-complete',
}

export const fmtDate = (d: string | null) => {
  if (!d) return ''
  const [y, m, day] = d.slice(0, 10).split('-')
  return `${Number(m)}/${Number(day)}/${y}`
}
export const fmtStamp = (t: string | null) => t ? new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' }) : ''
export const jobTicketFileName = (r: Pick<JobTicketRow, 'job_label' | 'ticket_date'>) =>
  `Job Ticket - ${(r.job_label ?? 'Job').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60)} - ${r.ticket_date}.pdf`
