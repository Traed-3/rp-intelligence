import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireInventory } from '@/lib/inventory-guard'
import { PageHeader } from '@/components/ui/page-header'
import { TitleIcon } from '@/components/ui/title-icon'
import { Boxes } from '@/components/icons/solar'
import { LogDeliveryForm } from '@/components/inventory/customer-supplied-forms'
import { csiSuggestions, openJobChoices } from '@/lib/customer-supplied-data'
import { CSI_PATH, canWriteCsi } from '@/lib/customer-supplied'
import { findCsiSites, logDelivery } from '../actions'

/** Log a delivery of customer-owned equipment. ?job=<con_jobs id> / ?site= / ?type= come in from a job page. */
export default async function LogDeliveryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const { id: meId, company_id, role } = await requireInventory()
  if (!canWriteCsi(role)) redirect(CSI_PATH)
  const admin = createAdminClient()
  const jobId = sp.job && /^[0-9a-f-]{36}$/i.test(sp.job) ? sp.job : undefined
  const [jobs, suggestions, { data: me }] = await Promise.all([
    openJobChoices(admin, company_id, jobId),
    csiSuggestions(admin, company_id),
    admin.from('profiles').select('full_name, email').eq('id', meId).single(),
  ])
  const job = jobId ? jobs.find(j => j.id === jobId) : undefined
  const site = (sp.site ?? job?.title.split(' · ')[0] ?? '').slice(0, 30)

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <PageHeader
        icon={<TitleIcon icon={Boxes} tone="gold" />}
        title="Log a delivery"
        crumbs={[{ label: 'Inventory', href: '/inventory' }, { label: 'Customer Supplied', href: CSI_PATH }, { label: 'Log a delivery' }]}
        description="Equipment the customer owns: dispensers, valances, card readers. One line per dispenser, so each keeps its serial number."
      />
      <LogDeliveryForm action={logDelivery} findSites={findCsiSites} jobs={jobs} suggestions={suggestions}
        me={me?.full_name || (me?.email ?? '').split('@')[0] || ''}
        preset={{ jobId: job ? jobId : undefined, site: site === 'Job' ? '' : site, type: sp.type, status: sp.status }} />
    </div>
  )
}

export const metadata = { title: 'Log a delivery · Customer Supplied' }
