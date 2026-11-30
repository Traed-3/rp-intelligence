import { createAdminClient } from '@/lib/supabase/admin'
import { TriangleAlert, SlidersHorizontal } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import { createClient } from '@/lib/supabase/server'
import { StatusSelector } from './status-selector'
import { updateStatus } from '../actions'

const STATUS_OPTIONS = [
  { value: 'at_shop',             label: 'At Shop' },
  { value: 'working_on_ticket',   label: 'Working on Ticket' },
  { value: 'waiting_parts',       label: 'Waiting on Parts' },
  { value: 'parts_run',           label: 'Parts Run' },
  { value: 'cleaning_shop',       label: 'Cleaning Shop' },
  { value: 'helping_employee',    label: 'Helping Employee' },
  { value: 'general_maintenance', label: 'General Maintenance' },
  { value: 'break',               label: 'Break' },
  { value: 'lunch',               label: 'Lunch' },
  { value: 'meeting',             label: 'Meeting' },
  { value: 'off_site',            label: 'Off Site' },
  { value: 'other',               label: 'Other' },
]

export default async function StatusPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()

  const { data: profile } = await admin
    .from('profiles').select('id, company_id, full_name').eq('id', user!.id).single()

  // Current status
  const { data: empStatus } = await admin
    .from('employee_statuses')
    .select('clock_status, current_status, current_ticket_id, current_task_note')
    .eq('profile_id', profile!.id)
    .maybeSingle()

  // Assigned tickets for selecting "working on ticket"
  const { data: myTickets } = await admin
    .from('repair_tickets')
    .select('id, ticket_number, title, assets(unit_number)')
    .eq('assigned_to', profile!.id)
    .in('status', ['assigned', 'in_progress', 'paused', 'waiting_parts'])
    .order('updated_at', { ascending: false })

  const isClockedIn = empStatus?.clock_status === 'clocked_in'

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-sm mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="rp-title"><TitleIcon icon={SlidersHorizontal} tone="info" />Set Status</h1>
          <a href="/shop/clock" className="text-sm text-blue-600">← Clock</a>
        </div>

        {!isClockedIn && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-warning-soft border border-warning/25 px-4 py-3 text-sm text-warning">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />You are not clocked in. Clock in first to set your status.
          </div>
        )}

        <StatusSelector
          options={STATUS_OPTIONS}
          currentStatus={empStatus?.current_status ?? 'clocked_out'}
          currentTicketId={empStatus?.current_ticket_id ?? null}
          myTickets={(myTickets ?? []).map(t => ({
            id: t.id,
            ticket_number: t.ticket_number,
            title: t.title,
            unit_number: (t as any).assets?.unit_number ?? null,
          }))}
          updateStatusAction={updateStatus}
          disabled={!isClockedIn}
        />
      </div>
    </div>
  )
}
