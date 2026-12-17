import { LayoutDashboard, Truck, Wrench, ClipboardList, Users, BarChart3, Settings, Receipt, FileText, Home, HardHat, CalendarDays, Fuel, Package, ListChecks, ClipboardCheck, ShieldCheck, Search, LifeBuoy, Mail, GraduationCap, ScrollText, Clock, CalendarClock, Contact, FileCheck2, CalendarCheck, ChartColumn, UserPlus, Boxes, type AppIcon } from '@/components/icons/solar'
import { canReadConstruction } from '@/lib/construction'
import { canUseFieldSurveys, isSurveyOnly } from '@/lib/field-surveys'
import { BILLING_READ_ROLES } from '@/lib/billing'
import { canReadCompliance } from '@/lib/compliance'
import { CLOCK_BOARD_ROLES, HR_MANAGER_ROLES, PAYROLL_ROLES } from '@/lib/time-clock'
import { roleMayVisit, isFieldRole, isShopWorkRole, noAccountingOrHr } from '@/lib/role-access'
import { TRUCK_PARTS_ROLES } from '@/lib/truck-parts'

/**
 * The one place that decides which menu entries a person is allowed to see.
 * Used by the sidebar / phone bar (components/app-nav.tsx) and by
 * Settings → Personalize, so the two can never disagree.
 */
export type NavItem = { key: string; href: string; label: string; short?: string; icon: AppIcon; match?: string[]; construction?: boolean; billing?: boolean; compliance?: boolean; module?: string; gold?: boolean; roles?: readonly string[]; children?: NavItem[]; toggle?: boolean; parts?: NavPart[] }
/**
 * Two pages on one menu line, each its own link (Trae, 12/11/26: "make the Crew Board/Dispatch on one line"). `label` is
 * the word on the line, `title` the page's full name where it stands alone (a shortcut, the phone list).
 */
export type NavPart = { href: string; label: string; title?: string }

const item = (i: Omit<NavItem, 'key'>): NavItem => ({ key: i.href, ...i })

/**
 * Drop-down entries (Trae, 11/30/26). `children` are pages listed under an entry once it is opened: Quotes & Invoices
 * under Construction. `toggle: true` is a heading with no page of its own that only opens and closes its list:
 * HR-Employee. Its href is a name, never an address.
 */
export const HR_KEY = '#hr'
/** The same entries as one plain list (phone bar, phone menu): a heading is left out, its pages are kept. */
export const flatNav = <T extends { toggle?: boolean; children?: T[] }>(items: T[]): T[] =>
  items.flatMap(i => (i.toggle ? i.children ?? [] : [i, ...(i.children ?? [])]))

const surveysLink = item({ href: '/construction/surveys', label: 'Field Surveys', short: 'Surveys', icon: ClipboardCheck })
/** Forms: site surveys, ICON boot surveys, hydrostatic and spill bucket test reports (and later pre-trip, accident report). */
const formsLink = item({ href: '/forms', label: 'Forms', icon: ClipboardCheck, gold: true, match: ['/forms', '/construction/surveys'] })

/**
 * The sidebar comes in three groups with an amber line between them (Trae, 11/28/26):
 * 1) Dashboard, RPMail, My Plate  2) the departments: Maintenance, Service Dispatch, Construction, Inventory,
 *    HR-Employee, Expenses, All Tickets (Inventory and HR added 11/30/26; HR renamed HR-Employee and Expenses and
 *    All Tickets moved into this group 12/11/26: "Expenses ... is its own module")  3) everything else.
 * The first two groups keep this order; a person's own order (Settings → Personalize) applies to the rest.
 */
const NAV_GROUPS: Record<string, number> = { '/dashboard': 1, '/rpmail': 1, '/my': 1, '/maintenance': 2, '/service': 2, '/construction': 2, '/inventory': 2, [HR_KEY]: 2, '/expenses': 2, '/service/tickets/log': 2 }
export const navGroup = (i: { href: string }) => NAV_GROUPS[i.href] ?? 3
/** Puts items in group order without disturbing the order inside a group. */
// The first two groups always keep this exact order (Trae, 11/28/26); a person's own order applies only to the rest.
const PINNED = ['/dashboard', '/rpmail', '/my', '/maintenance', '/service', '/construction', '/inventory', HR_KEY, '/expenses', '/service/tickets/log']
export const byNavGroup = <T extends { href: string }>(items: T[]): T[] =>
  items.map((it, at) => ({ it, at: PINNED.includes(it.href) ? PINNED.indexOf(it.href) : 100 + at }))
    .sort((a, b) => navGroup(a.it) - navGroup(b.it) || a.at - b.at).map(x => x.it)

const navItems: NavItem[] = [
  item({ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }),
  // Everyone has a My Plate (construction roles get the full one, everyone else the simple one).
  item({ href: '/my', label: 'My Plate', short: 'Plate', icon: ListChecks }),
  // Maintenance is a module hub: Assets, Tickets and Shop live inside it
  // (they keep their own URLs, so the module stays highlighted while you're in any of them).
  // Shop/Tickets can be blocked separately from Maintenance itself (see lib/modules.ts),
  // so this hub link only disappears if the Maintenance & Assets module specifically is blocked.
  item({ href: '/maintenance', label: 'Maintenance', short: 'Maint.', icon: Wrench, match: ['/maintenance', '/assets', '/tickets', '/shop'], module: 'maintenance' }),
  // 7-Eleven / Wawa / Sunoco service calls, synced from rpdispatcher + rpinvoicing.
  item({ href: '/service', label: 'Service Dispatch', short: 'Service', icon: Fuel, module: 'service_dispatch' }),
  // `construction: true` marks a link as gated to the Construction roles.
  item({ href: '/construction', label: 'Construction', short: 'Build', icon: HardHat, construction: true, module: 'construction', children: [
    // Listed under Construction once Construction is opened. A person with billing but no Construction keeps it in the main list (see buildNav).
    item({ href: '/billing', label: 'Quotes & Invoices', short: 'Quotes', icon: FileText, billing: true, module: 'billing' }),
    // Construction's own pages, one click from the menu (Trae, 12/1/26). Same pages as the tiles on the Construction hub.
    item({ href: '/construction/permits', label: 'Permits', icon: FileCheck2, construction: true, module: 'construction' }),
    item({ href: '/construction/vendors', label: 'Vendors', icon: Truck, construction: true, module: 'construction' }),
    item({ href: '/construction/schedule', label: 'Schedule', icon: CalendarCheck, construction: true, module: 'construction' }),
    // Crew Board (where everyone is for the day and who they are with, Trae 12/8/26) and Crew Dispatch (who goes where each
    // day, the Smartsheet dispatcher's replacement, 12/4/26) share one line, each half its own link (Trae, 12/11/26).
    item({ href: '/construction/crew', label: 'Crew Board / Dispatch', short: 'Crew', icon: Users, construction: true, module: 'construction', match: ['/construction/crew', '/construction/dispatch'], parts: [
      { href: '/construction/crew', label: 'Crew Board' },
      { href: '/construction/dispatch', label: 'Dispatch', title: 'Crew Dispatch' },
    ] }),
    item({ href: '/construction/jobs', label: 'Jobs', icon: ClipboardList, construction: true, module: 'construction' }),
    // What was bought and what has come in, per project (Trae, 12/9/26). Construction techs get it too (lib/role-access.ts).
    item({ href: '/construction/received', label: 'Purchased & Received', short: 'Received', icon: Package, construction: true, module: 'construction' }),
    item({ href: '/construction/reports', label: 'Reports', icon: ChartColumn, construction: true, module: 'construction' }),
  ] }),
  // Find any site by number, street, city or brand (Trae, 11/18/26: straight from the main menu, not only the Construction hub).
  item({ href: '/construction/sites', label: 'Site Lookup', short: 'Sites', icon: Search, construction: true, module: 'construction' }),
  // Forms only shows for people who fill out field forms (see buildNav).
  formsLink,
  item({ href: '/inventory', label: 'Inventory', short: 'Stock', icon: Package, module: 'inventory', children: [
    // Dispensers and other equipment the customer owns and ships to us or to the site (Trae, 12/17/26). Not stock: no cost, no on-hand.
    item({ href: '/inventory/customer-supplied', label: 'Customer Supplied', short: 'Supplied', icon: Boxes, module: 'inventory' }),
    // Parts written on the tickets, by tech and truck, and the tickets to fix (Trae, 12/11/26: under Inventory, not the main list).
    item({ href: '/reports/truck-parts', label: 'Truck Parts', short: 'Parts', icon: Package, roles: TRUCK_PARTS_ROLES, module: 'service_dispatch' }),
    // Tools bought for each truck, read off the receipts emailed to Construction Receipts (Trae, 12/14/26).
    item({ href: '/assets/tools', label: 'Truck Tools', short: 'Tools', icon: Wrench, module: 'maintenance' }),
    // Who took each trailer and machine, from the Trailer Log PTI emails and Check out / Check in (Trae, 12/17/26).
    item({ href: '/assets/trailers', label: 'Trailers & Equipment', short: 'Trailers', icon: Truck, module: 'maintenance' }),
  ] }),
  // HR-Employee (was Human Resources; Trae, 12/11/26): a heading that opens a list. Each page keeps its own rule for who may open it.
  item({ href: HR_KEY, label: 'HR-Employee', short: 'HR', icon: Users, toggle: true, children: [
    item({ href: '/compliance', label: 'DQF & Certs', short: 'DQF', icon: ShieldCheck, compliance: true, module: 'compliance' }),
    // New-hire packets, the truck log guide and the blank DOT forms (Trae, 12/01/26: its own entry under HR-Employee).
    item({ href: '/compliance/forms', label: 'New Hire & Forms', short: 'New Hire', icon: UserPlus, compliance: true, module: 'compliance' }),
    item({ href: '/reports/payroll', label: 'Payroll Hours', short: 'Payroll', icon: Clock, roles: PAYROLL_ROLES, module: 'reports_payroll' }),
    // Who is clocked in right now and the last thing they logged (Trae, 12/8/26). Every office login sees it (12/11/26).
    item({ href: '/time/board', label: 'On the Clock', short: 'On Clock', icon: Clock, roles: CLOCK_BOARD_ROLES, module: 'shop' }),
    // Managers only (Trae, 12/11/26: non-managers get just On the Clock and Employee Lookup here).
    item({ href: '/time', label: 'Time Entries', short: 'Time', icon: CalendarClock, roles: HR_MANAGER_ROLES, module: 'shop' }),
    // Everyone at the company in one searchable list (app/(app)/employees). Open to the office and manager roles.
    item({ href: '/employees', label: 'Employee Lookup', short: 'Employees', icon: Contact }),
  ] }),
  // Its own entry in the departments group, right after HR-Employee (Trae, 12/11/26).
  item({ href: '/expenses', label: 'Expenses', icon: Receipt }),
  // Every ticket the techs emailed in, typed out and searchable (Trae, 11/25/26: one click from the main menu; 12/11/26: in the departments group).
  item({ href: '/service/tickets/log', label: 'All Tickets', short: 'Tickets', icon: ScrollText, module: 'service_dispatch' }),
  // Company-wide calendar that overlays Maintenance and Construction items.
  item({ href: '/calendar', label: 'Calendar', icon: CalendarDays }),
  item({ href: '/reports', label: 'Reports', icon: BarChart3, module: 'reports_payroll' }),
  // Company training videos, starting with the DOT pre-trip inspection (Trae, 11/23/26). Open to everyone who signs in.
  item({ href: '/training', label: 'Training', short: 'Training', icon: GraduationCap }),
  // How-to guides and videos for the field (Trae, 11/18/26). Open to everyone who signs in.
  item({ href: '/help', label: 'Technical Help', short: 'Help', icon: LifeBuoy }),
  item({ href: '/settings', label: 'Settings', icon: Settings, gold: true }),
]

/** Techs and mechanics cannot open Expenses; they get a straight link to the receipt form instead. */
const receiptLink = item({ href: '/expenses/new', label: 'Submit Receipt', short: 'Receipt', icon: Receipt })


/** RPMail: a person's own mail. Shown only to a person who turned it on (rpmail_users) or has their own linked one (rpmail_links). Per user, never per role. */
const rpmailLink = item({ href: '/rpmail', label: 'RPMail', short: 'Mail', icon: Mail })

export type NavWho = { role?: string; userId?: string; blockedModules?: string[]; complianceGranted?: boolean; hasRpmail?: boolean }

export function buildNav({ role, userId, blockedModules, complianceGranted, hasRpmail }: NavWho) {
  const canSeeConstruction = canReadConstruction({ id: userId, role })
  const blocked = new Set(blockedModules ?? [])
  const surveyOnly = isSurveyOnly(role)
  // Everyone who can fill out field forms gets the Forms section (service techs, construction techs, the construction roles).
  const canForms = canUseFieldSurveys({ id: userId, role }) && roleMayVisit(role, '/forms')
  // Construction and My Plate show for the construction roles (Settings → role); billing for its own roles too.
  const canSeeBilling = canSeeConstruction || (BILLING_READ_ROLES as readonly string[]).includes(role ?? '')

  /** Sidebar entries this person may see, in the default order. */
  const ok = (i: NavItem) =>
    (canSeeConstruction || !i.construction) &&
    (canSeeBilling || !i.billing) &&
    (canReadCompliance({ id: userId, role }, !!complianceGranted) || !i.compliance) &&
    (!i.roles || i.roles.includes(role ?? '')) &&
    !(i.module && blocked.has(i.module)) &&
    roleMayVisit(role, i.href)   // techs, mechanics, shop employees: only what lib/role-access.ts lists
  const sidebar: NavItem[] = (surveyOnly ? [surveysLink] : navItems.filter(i => i !== formsLink || canForms).flatMap(i => {
    const kids = (i.children ?? []).filter(ok)
    // A heading shows when at least one of its pages does. HR-Employee never shows for techs, mechanics and shop employees.
    if (i.toggle) return kids.length && !noAccountingOrHr(role) ? [{ ...i, children: kids }] : []
    // A person who may not open the entry itself still gets the pages under it, in the main list.
    return ok(i) ? [{ ...i, children: kids }] : kids
  })
  ).flatMap(i => (i.href === '/calendar' && isFieldRole(role) ? [i, receiptLink] : [i]))
    .flatMap(i => (i.href === '/dashboard' && hasRpmail ? [i, rpmailLink] : [i]))

  // Repair Tickets and Shop as phone tabs are from when the app was shop and maintenance only. They stay on the bar for
  // the people whose work is the shop (Trae, 11/30/26); everyone else reaches them the way the computer does, under
  // Maintenance, and gets Service Dispatch on the bar instead.
  const shopTabs: NavItem[] = [
    item({ href: '/tickets',   label: 'Tickets',   icon: ClipboardList }),
    item({ href: '/shop',      label: 'Shop',      icon: Users }),
  ].filter(t => roleMayVisit(role, t.href))
  const shopWork = isShopWorkRole(role)
  const serviceTab = sidebar.find(s => s.href === '/service')

  /** The phone bottom bar when the person has not picked their own tabs. */
  const defaultTabs: NavItem[] = surveyOnly ? [{ ...surveysLink, label: 'Surveys' }] : [
    // Kept short so it fits a phone: Dashboard, Assets and the rest are under More.
    item({ href: '/mobile',    label: 'Home',      icon: Home }),
    item({ href: '/my', label: 'Plate', icon: ListChecks }),
    ...(shopWork ? shopTabs : serviceTab ? [{ ...serviceTab, label: 'Service' }] : []),
    ...(canSeeConstruction ? [item({ href: '/construction', label: 'Build', icon: HardHat })] : []),
    ...(canForms ? [item({ href: '/forms', label: 'Forms', icon: ClipboardCheck, gold: true })] : []),
  ].filter(t => roleMayVisit(role, t.href))

  /** Everything this person could put on the phone bar: the default tabs plus every sidebar entry, short labels. */
  const tabChoices: NavItem[] = surveyOnly ? defaultTabs : [
    ...defaultTabs,
    ...flatNav(sidebar).filter(s => !defaultTabs.some(t => t.href === s.href)).map(s => ({ ...s, label: s.short ?? s.label })),
    // Still there to pick in Settings -> Personalize, so a bar someone already built keeps its tabs.
    ...(shopWork ? [] : shopTabs),
  ]

  return { sidebar, defaultTabs, tabChoices, surveyOnly }
}

/** Dashboard cards, in default order. `who` decides which of them a person is allowed to have. */
export const DASHBOARD_CARDS = [
  { key: 'maintenance',  label: 'Maintenance & Fleet', desc: 'Open tickets, critical / safety, vehicles down' },
  { key: 'service',      label: 'Service Dispatch',    desc: 'Open work orders, return trips, stale calls, rejected invoices' },
  { key: 'construction', label: 'Construction',        desc: 'Active jobs, documents to review, invoiced this year' },
  { key: 'my_plate',     label: 'My Plate',            desc: 'What is on you and what you are waiting on' },
  { key: 'billing',      label: 'Quotes & Invoices',   desc: 'Open quotes, draft invoices, invoiced this year' },
  { key: 'inventory',    label: 'Inventory',           desc: 'Parts that need a price, paperwork waiting to be received' },
  { key: 'compliance',   label: 'DQF & Certs',         desc: 'DOT items expired or due soon, incomplete driver files' },
] as const
export type DashboardCardKey = typeof DASHBOARD_CARDS[number]['key']

export function allowedDashboardCards({ role, userId, blockedModules, complianceGranted }: NavWho) {
  const blocked = new Set(blockedModules ?? [])
  const con = canReadConstruction({ id: userId, role })
  const allow: Record<DashboardCardKey, boolean> = {
    maintenance: !blocked.has('maintenance'),
    service: !blocked.has('service_dispatch'),
    construction: con && !blocked.has('construction'),
    my_plate: true,
    billing: !noAccountingOrHr(role) && (con || (BILLING_READ_ROLES as readonly string[]).includes(role ?? '')) && !blocked.has('billing'),
    inventory: !blocked.has('inventory'),
    compliance: canReadCompliance({ id: userId, role }, !!complianceGranted) && !blocked.has('compliance'),
  }
  const pageFor: Record<DashboardCardKey, string> = { maintenance: '/maintenance', service: '/service', construction: '/construction', my_plate: '/my', billing: '/billing', inventory: '/inventory', compliance: '/compliance' }
  return DASHBOARD_CARDS.filter(c => allow[c.key] && roleMayVisit(role, pageFor[c.key]))
}
