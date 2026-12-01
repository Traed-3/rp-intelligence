import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCompliance } from '@/lib/compliance-guard'
import { EmployeeForm } from '@/components/compliance/employee-form'
import { createEmployee } from '../../actions'
import { UserPlus } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import { Download } from 'lucide-react'
import { COMPANY_PACKET_SLUG, PACKET_EXPERIENCED_SLUG, PACKET_FIRST_TIME_SLUG, TRUCK_LOG_GUIDE_SLUG } from '@/lib/compliance-forms'

export default async function NewEmployeePage() {
  const me = await requireCompliance()
  if (!me.canWrite) redirect('/compliance')
  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Link href="/compliance" className="text-sm text-gray-500 hover:text-gray-700">← DQF &amp; Certifications</Link>
      <h1 className="rp-title mt-2 mb-1"><TitleIcon icon={UserPlus} tone="info" />Add employee</h1>
      <p className="text-sm text-gray-500 mb-5">Tick “DOT driver” and the full Driver Qualification File checklist is added automatically. Certifications are added from their file page.</p>
      <div className="rp-card p-4 mb-5">
        <p className="text-sm font-semibold text-gray-900">Every new hire: print the New Hire Packet.</p>
        <p className="text-xs text-gray-500 mt-0.5 mb-3">Welcome sheet, handbook, drug testing policy, direct deposit, W-4, DOT physical guide, field procedures and the truck log guide, in one PDF.</p>
        <a href={`/api/compliance/forms/${COMPANY_PACKET_SLUG}`} target="_blank" className="inline-flex w-full items-center justify-between gap-3 px-3 py-2 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-700 hover:border-blue-300">
          <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" />New Hire Packet (complete)</span>
          <span className="text-xs font-normal text-gray-400">20 pages</span>
        </a>
        <p className="text-sm font-semibold text-gray-900 mt-4">Hiring a DOT driver? Add the driver packet.</p>
        <p className="text-xs text-gray-500 mt-0.5 mb-3">One PDF: an instruction sheet, then every form that driver has to fill out. Pick the one that fits.</p>
        <div className="flex flex-col gap-2">
          {[
            { slug: PACKET_EXPERIENCED_SLUG, label: 'Has driven before and has a DOT card', pages: 16 },
            { slug: PACKET_FIRST_TIME_SLUG, label: 'First-time driver, no DOT card yet', pages: 14 },
          ].map(p => (
            <a key={p.slug} href={`/api/compliance/forms/${p.slug}?download=1`} className="inline-flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-700 hover:border-blue-300">
              <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" />{p.label}</span>
              <span className="text-xs font-normal text-gray-400">{p.pages} pages</span>
            </a>
          ))}
        </div>
        <p className="text-sm font-semibold text-gray-900 mt-4">Need another truck log guide?</p>
        <p className="text-xs text-gray-500 mt-0.5 mb-3">It is already in the New Hire Packet. This is the two pages alone: clocking in, leaving and arriving, EOD and EOW.</p>
        <a href={`/api/compliance/forms/${TRUCK_LOG_GUIDE_SLUG}`} target="_blank" className="inline-flex w-full items-center justify-between gap-3 px-3 py-2 rounded-lg border border-gray-300 bg-card text-sm font-semibold text-gray-700 hover:border-blue-300">
          <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" />Truck Log: Clocking In and Out</span>
          <span className="text-xs font-normal text-gray-400">2 pages</span>
        </a>
      </div>
      <div className="rp-card p-5">
        <EmployeeForm action={createEmployee} submitLabel="Add employee" />
      </div>
    </div>
  )
}
