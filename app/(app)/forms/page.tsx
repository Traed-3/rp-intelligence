import { MarkOrigin } from '@/components/origin-back'
import Link from 'next/link'
import { CalendarCheck, ClipboardCheck, ClipboardList, Droplets, FileBadge, Fuel, HardHat, Package, Receipt, ShieldCheck, Truck, TriangleAlert, type AppIcon } from '@/components/icons/solar'
import { requireFieldSurveys } from '@/lib/construction-guard'
import { TitleIcon } from '@/components/ui/title-icon'

export const dynamic = 'force-dynamic'

type Tile = { href?: string; icon: AppIcon; title: string; body: string }

// One place for every form a tech fills out in the field. Open to service techs, construction techs and the
// construction roles (requireFieldSurveys). New forms get a tile here; `href` missing = not built yet.
const TILES: Tile[] = [
  { href: '/construction/surveys', icon: ClipboardCheck, title: 'ICON Fittings Survey', body: 'ICON sump worksheet: entry boots per sump, photos through the camera, PDF for part numbers.' },
  { href: '/construction/surveys/tests', icon: Droplets, title: 'Hydrostatic Test Report', body: 'Sump and UDC integrity tests on the state form: Maryland MDE, Virginia DEQ, West Virginia DEP.' },
  { href: '/construction/surveys/tests', icon: ShieldCheck, title: 'Spill Bucket & Overfill Tests', body: 'Spill bucket and Stage I bucket tests on the same state forms. Finish makes the PDF and emails it.' },
  { href: '/forms/site-survey', icon: ClipboardList, title: 'Site Surveys', body: 'The whole site: tanks, sumps, buckets, dispensers, piping, photos, and a site plan drawn from the aerial picture.' },
  { href: '/forms/twist-lok', icon: Package, title: 'Twist-Lok Survey', body: 'PCI Twist-Lok retrofit kit pre-installation survey: five sump measurements, sump type, signature. The PDF goes to PCI with the purchase order.' },
  { href: '/forms/opw-warranty', icon: FileBadge, title: 'OPW Warranty Registration', body: 'OPW FlexWorks warranty registration for sumps, entry seals and flexible piping. Yes / No answers and a signature; the PDF prints on OPW\'s own form for the close-out.' },
  { href: '/forms/droptube', icon: Fuel, title: 'Droptube Installation', body: 'The droptube procedure step by step: measure, tank chart, mark, assemble, verify. Records A, B and 93% ullage, with the photos for management.' },
  { href: '/forms/tank-charts', icon: Fuel, title: 'Tank Charts', body: 'Look up a tank chart by the tank\'s max gallons or diameter, and add the ones you find. The droptube form reads the 93% inches from these.' },
  { href: '/forms/jsa', icon: HardHat, title: 'JSA: Job Safety Analysis', body: 'Before work starts: pick the JSA sheets for today\'s work, go over the hazards, controls and PPE, and the whole crew signs on the phone.' },
  { href: '/forms/daily-update', icon: CalendarCheck, title: 'Daily Project Update', body: 'End of the day on a job: what was done, what is left, the crew and hours, and the photos. Saves on the job and emails the update to the Construction Department.' },
  { href: '/forms/job-ticket', icon: ClipboardList, title: 'Job Ticket', body: 'The day\'s work on a job: crew hours, materials, your signature, then the manager signs on your phone or theirs.' },
  { href: '/forms/pre-trip', icon: Truck, title: 'Pre-Trip Inspection', body: 'Daily truck and trailer walk-around. Mark each line OK, Remark or N/A; finish makes the PDF.' },
  { href: '/expenses/new?from=forms', icon: Receipt, title: 'Submit a Receipt', body: 'Snap the receipt and the app fills in the amount, vendor and card. Pick the truck, job or Shop Stock and send it to the office.' },
  { href: '/forms/accident', icon: TriangleAlert, title: 'Accident Report', body: 'Work vehicle accident: what happened, other driver, police, photos. Submitting emails the PDF to the office.' },
]

export default async function FormsPage() {
  await requireFieldSurveys()
  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <MarkOrigin origin="forms" />
      <div className="mb-5">
        <h1 className="rp-title"><TitleIcon icon={ClipboardList} tone="gold" />Forms</h1>
        <p className="text-sm text-gray-500 mt-0.5">Field forms for service and construction techs. Fill them out on the phone at the site.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {TILES.map(t => {
          const Icon = t.icon
          const inner = (
            <>
              <div className="flex items-center gap-3 mb-2">
                <span className={`rounded-lg p-2 ${t.href ? 'rp-icon-navy' : 'bg-gray-100 text-gray-400'}`}><Icon className="w-5 h-5" /></span>
                <h2 className={`font-semibold ${t.href ? 'text-gray-900' : 'text-gray-500'}`}>{t.title}</h2>
              </div>
              <p className="text-sm text-gray-500">{t.body}</p>
              <p className={`mt-3 text-xs font-medium ${t.href ? 'text-blue-600' : 'text-gray-400'}`}>{t.href ? 'Open →' : 'Coming soon'}</p>
            </>
          )
          return t.href
            ? <Link key={t.title} href={t.href} className="rp-card rp-card-link p-5 block">{inner}</Link>
            : <div key={t.title} className="rp-card p-5 opacity-70">{inner}</div>
        })}
      </div>
    </div>
  )
}
