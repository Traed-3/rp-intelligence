import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { VendorList, type VendorRow } from '@/components/construction/vendor-list'
import { VendorForm } from '@/components/construction/vendor-form'
import { saveVendor } from '../actions'
import { Plus } from 'lucide-react'

export default async function VendorsPage() {
  const { company_id, canWrite } = await requireConstruction()
  const admin = createAdminClient()
  const { data: vendors } = await admin.from('con_vendors').select('*')
    .eq('company_id', company_id).order('name')
  const list = vendors ?? []

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="rp-title">
            Vendors
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Search by name, what they supply, contact, phone or city.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/construction/concrete" className="text-sm text-blue-600 hover:text-blue-800">Concrete vendors by area</Link>
          <Link href="/construction/materials" className="text-sm text-gray-500 hover:text-gray-700">Materials</Link>
          <Link href="/construction" className="text-sm text-gray-500 hover:text-gray-700">← Construction</Link>
        </div>
      </div>

      <VendorList vendors={list as VendorRow[]} />

      {canWrite && (
        <details className="rp-card">
          <summary className="px-5 py-4 cursor-pointer font-semibold text-gray-900 flex items-center gap-2"><Plus className="w-4 h-4 text-blue-600" />Add Vendor</summary>
          <div className="px-5 pb-5">
            <VendorForm action={saveVendor.bind(null, null)} />
          </div>
        </details>
      )}
    </div>
  )
}
