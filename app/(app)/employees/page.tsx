import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isLockedRole } from '@/lib/role-access'
import { Contact } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import { EmployeeLookup, type LookupEmployee } from '@/components/employee-lookup'

/**
 * Employee Lookup (Trae, 11/30/26): one box to find anyone at the company by name, job, phone or email.
 * Everyone with a login is listed, office included. Open to the office and manager roles; techs, mechanics and
 * shop employees never reach it (it is not on their list in lib/role-access.ts). Former employees show for
 * owners and managers only. The Hours link goes to the person's time page, for the roles that page allows.
 */
export default async function EmployeeLookupPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createAdminClient()
  const { data: me } = await admin.from('profiles').select('company_id, role').eq('id', user!.id).single()
  if (!me || isLockedRole(me.role)) redirect('/dashboard')

  const seesFormer = ['owner', 'manager'].includes(me.role)
  const seesHours = ['owner', 'manager', 'shop_manager'].includes(me.role)

  let query = admin.from('profiles').select('id, full_name, email, phone, role, job_title, is_active').eq('company_id', me.company_id).order('full_name')
  if (!seesFormer) query = query.eq('is_active', true)
  const { data: people } = await query
  const { data: statuses } = await admin.from('employee_statuses').select('profile_id, clock_status').in('profile_id', (people ?? []).map(p => p.id))
  const clockedIn = new Set((statuses ?? []).filter(s => s.clock_status === 'clocked_in').map(s => s.profile_id))

  const rows: LookupEmployee[] = (people ?? []).map(p => ({
    id: p.id, name: p.full_name ?? 'No name', email: p.email ?? null, phone: p.phone ?? null, role: p.role ?? '', title: p.job_title ?? null,
    active: p.is_active !== false, clocked_in: clockedIn.has(p.id), hours_href: seesHours ? `/shop/employees/${p.id}` : null,
  }))

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-4 flex items-center gap-3">
        <TitleIcon icon={Contact} />
        <div>
          <h1 className="rp-title">Employee Lookup</h1>
          <p className="text-sm text-gray-500 mt-0.5">{rows.filter(r => r.active).length} employees · type a name, job, phone number or email</p>
        </div>
      </div>
      <EmployeeLookup people={rows} />
    </div>
  )
}
