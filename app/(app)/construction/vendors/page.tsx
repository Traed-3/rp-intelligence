import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVendorAccess } from '@/lib/construction-guard'
import { VendorList, type VendorRow } from '@/components/construction/vendor-list'
import { VendorForm } from '@/components/construction/vendor-form'
import { saveVendor } from '../actions'
import { Plus, MapPin, DollarSign, Truck } from 'lucide-react'

export default async function VendorsPage() {
  const { company_id, canWrite, fullAccess } = await requireVendorAccess()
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
          {fullAccess ? <>
            <Link href="/construction/materials" className="text-sm text-gray-500 hover:text-gray-700">Materials</Link>
            <Link href="/construction" className="text-sm text-gray-500 hover:text-gray-700">← Construction</Link>
          </> : <Link href="/mobile" className="text-sm text-gray-500 hover:text-gray-700">← Home</Link>}
        </div>
      </div>

      {/* Concrete vendors for a site, an address or a city (Trae, 12/4/26: lives here, not as its own menu entry). */}
      <Link href="/construction/vendors/concrete" className="rp-card rp-card-link flex items-center gap-3 px-4 py-3 mb-4">
        <MapPin className="w-5 h-5 text-gold shrink-0" />
        <span className="min-w-0">
          <span className="block font-semibold text-gray-900">Find a concrete vendor by area</span>
          <span className="block text-sm text-gray-500">Type a site number, an address or a city: closest plants, who we used nearby, and the last price.</span>
        </span>
        <span className="ml-auto text-sm font-medium text-blue-600 shrink-0">Open →</span>
      </Link>

      {/* Vac truck / hydrovac / frac tank vendors for a site, an address or a city (Trae, 12/8/26: same as concrete). */}
      <Link href="/construction/vendors/vac-trucks" className="rp-card rp-card-link flex items-center gap-3 px-4 py-3 mb-4">
        <Truck className="w-5 h-5 text-gold shrink-0" />
        <span className="min-w-0">
          <span className="block font-semibold text-gray-900">Find a vac truck vendor by area</span>
          <span className="block text-sm text-gray-500">Type a site number, an address or a city: closest vac truck, hydrovac and frac tank vendors, who we used nearby, and their hourly rates.</span>
        </span>
        <span className="ml-auto text-sm font-medium text-blue-600 shrink-0">Open →</span>
      </Link>

      {/* Vendor price lists: vac trucks, hydrovac, disposal ... (Trae, 12/8/26). */}
      <Link href="/construction/vendors/rates" className="rp-card rp-card-link flex items-center gap-3 px-4 py-3 mb-4">
        <DollarSign className="w-5 h-5 text-gold shrink-0" />
        <span className="min-w-0">
          <span className="block font-semibold text-gray-900">Vendor rate sheets: Vac Truck, Hydrovac, Frac Tank</span>
          <span className="block text-sm text-gray-500">What vendors charge us per hour, gallon or day. Search to compare vendors.</span>
        </span>
        <span className="ml-auto text-sm font-medium text-blue-600 shrink-0">Open →</span>
      </Link>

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
