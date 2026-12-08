import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVendorAccess } from '@/lib/construction-guard'
import { VendorDetails } from '@/components/construction/vendor-details'
import { VendorForm, type VendorRecord } from '@/components/construction/vendor-form'
import { VendorReps, type VendorRep } from '@/components/construction/vendor-reps'
import { DeleteButton } from '@/components/construction/delete-button'
import { saveVendor, deleteVendor, saveVendorRep, deleteVendorRep } from '../../actions'
import { VendorRepEditor } from '@/components/construction/vendor-rep-editor'
import { Store } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'

export default async function VendorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { company_id, canWrite } = await requireVendorAccess()
  const admin = createAdminClient()

  const { data: vendor } = await admin.from('con_vendors').select('*')
    .eq('id', id).eq('company_id', company_id).single()
  if (!vendor) notFound()
  const { data: reps } = await admin.from('con_vendor_reps').select('id, vendor_id, name, title, territory, phone, email, note, sort')
    .eq('vendor_id', id).eq('company_id', company_id).order('sort').order('name')
  const repList = (reps ?? []) as VendorRep[]

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="mb-5">
        <Link href="/construction/vendors" className="text-sm text-gray-500 hover:text-gray-700">← Vendors</Link>
        <h1 className="rp-title mt-2"><TitleIcon icon={Store} tone="info" />{vendor.name}</h1>
      </div>

      <div className="rp-card p-5 mb-5">
        {canWrite
          ? <VendorForm action={saveVendor.bind(null, id)} vendor={vendor as VendorRecord} />
          : <VendorDetails vendor={vendor as VendorRecord} />}
      </div>

      <div className="rp-card p-5 mb-5">
        {canWrite ? (
          <VendorRepEditor
            add={saveVendorRep.bind(null, id, null)}
            rows={repList.map(rep => ({ rep, save: saveVendorRep.bind(null, id, rep.id), remove: deleteVendorRep.bind(null, id, rep.id) }))}
          />
        ) : repList.length > 0 ? <VendorReps reps={repList} /> : <p className="text-sm text-gray-500">No sales reps on file.</p>}
      </div>

      {canWrite && (
        <DeleteButton action={deleteVendor.bind(null, id)} confirm={`Delete ${vendor.name}?`} label="Delete vendor" />
      )}
    </div>
  )
}
