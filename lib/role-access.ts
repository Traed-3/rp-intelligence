// ============================================================
// Role lockdown (Trae, 11/13/26): field and shop roles are DENY BY DEFAULT.
//   - service techs, construction techs and mechanics never see anything accounting related (Quotes & Invoices,
//     Expenses, Reports & Payroll, card audit, vendor paperwork) or HR related (DQF & Certs).
//   - shop employees only see the shop side: Maintenance & Fleet, Assets, Repair Tickets, Shop & Time Clock.
// PURE module (no server-only imports): proxy.ts enforces it on every request, lib/nav-items.ts hides the links.
// A page that is not listed here is closed to these roles, so anything new stays hidden until it is added on purpose.
// ============================================================

export const FIELD_ROLES: readonly string[] = ['service_tech', 'construction_tech', 'mechanic']
export const SHOP_ONLY_ROLES: readonly string[] = ['shop_employee']

type R = string | null | undefined

export const isFieldRole = (role: R) => FIELD_ROLES.includes(role ?? '')
export const isShopOnly = (role: R) => SHOP_ONLY_ROLES.includes(role ?? '')
/** People whose daily work is the shop: their phone keeps the shop screens up front (repair tickets, tasks, shop time). */
export const SHOP_WORK_ROLES: readonly string[] = ['shop_employee', 'mechanic', 'shop_manager']
export const isShopWorkRole = (role: R) => SHOP_WORK_ROLES.includes(role ?? '')
/** Roles that go through the allowlist below. Everyone else is governed by the per-module guards as before. */
export const isLockedRole = (role: R) => isFieldRole(role) || isShopOnly(role)
/** Accounting and HR are closed to these roles no matter what else is granted (the DQF access list included). */
export const noAccountingOrHr = (role: R) => isLockedRole(role)

/**
 * Roles that see quotes and invoices WITHOUT money (Trae, 11/30/26: Construction Superintendent). They open every quote
 * and invoice read-only: scope, lines, quantities and hours, but no unit prices, labor rates, markups or totals, and no
 * priced PDFs. The same goes for the places those dollars are repeated: job Quotes / Invoices / Cost Summary tabs,
 * Construction reports, the dashboard and hub "Invoiced" figures, sell prices on parts and field tickets, and RP Assist.
 * The database backs it up: policy deny_no_pricing_roles (migration construction_superintendent_role.sql).
 */
export const NO_PRICING_ROLES: readonly string[] = ['construction_superintendent']
export const hidesPricing = (role: R) => NO_PRICING_ROLES.includes(role ?? '')
/**
 * The one thing a no-pricing role may put on a quote (Trae, 11/30/26: the superintendent gets the quotes from concrete
 * finishers and rental companies): the vendor's number on a line that is waiting for a price, in these REV19 categories
 * only. 5 = concrete, 9 = equipment (rentals), 11 = subcontractor. He types what the vendor quoted; he is never shown
 * what it does to the quote.
 */
export const VENDOR_QUOTE_CATEGORIES: readonly number[] = [5, 9, 11]
export const mayPriceQuoteLine = (role: R, category: number | null | undefined) =>
  !hidesPricing(role) || VENDOR_QUOTE_CATEGORIES.includes(Number(category))

/** Settings (every page under it, Personalize and Alerts included) is for owners, managers and admins only. */
export const SETTINGS_ROLES: readonly string[] = ['owner', 'manager', 'construction_manager', 'construction_superintendent', 'construction_admin']
export const canUseSettings = (role: R) => SETTINGS_ROLES.includes(role ?? '')
const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(p + '/')

/** Who may put a task on someone else's My Plate. Everyone can add to their own. */
export const PLATE_ASSIGN_ROLES: readonly string[] = ['owner', 'manager', 'construction_manager', 'construction_superintendent', 'construction_admin', 'shop_manager']
export const canAssignPlate = (role: R) => PLATE_ASSIGN_ROLES.includes(role ?? '')

/** Forms section (surveys, test reports): service techs and construction techs, never mechanics or shop employees. */
const FORMS_PATHS = ['/forms', '/construction/surveys', '/api/construction/surveys', '/api/construction/survey-photos']

// The shop side of the app.
// '/my' = My Plate: everyone who signs in has one (Trae 11/13/26). Non-construction roles get the simple plate.
// '/help' = Technical Help (how-to guides and videos): everyone.
// '/training' = Training (company training videos): everyone.
// '/rpmail' = RPMail: the page opens for any login, but it only does anything for a person who turned it on, and it
// only shows mailboxes that are on that person's own login (per user, checked in lib/rpmail/access.ts).
// '/mail' = the same RPMail in its own window (Trae, 11/25/26), with the same per-user checks.
const SHOP_PAGES = ['/my', '/maintenance', '/assets', '/tickets', '/shop', '/time', '/notifications', '/help', '/training', '/rpmail', '/mail']
const SHOP_MOBILE = ['/mobile/report-issue', '/mobile/mileage', '/mobile/ticket']
const SHOP_API = ['/api/assistant', '/api/push', '/api/upload', '/api/tickets', '/api/auth', '/api/daily-summary', '/api/rpmail']

// Techs and mechanics also get the field side. Not here on purpose: /billing, /expenses, /reports, /compliance,
// /review, /inventory/receive (vendor invoices and packing slips) and the rest of /construction.
const FIELD_PAGES = [
  ...SHOP_PAGES, '/dashboard', '/mobile', '/service', '/calendar', '/forms', '/construction/surveys',
  '/inventory/parts', '/inventory/stock', '/inventory/transfers', '/inventory/locations',
  '/inventory/customer-supplied',   // log the customer's dispensers when they arrive or go to the site (no prices on it)
  '/expenses/new',   // turn in their own receipt (photo-first form); the expense list, reports and card audit stay closed
]
const FIELD_API = [...SHOP_API, '/api/inventory', '/api/construction/surveys', '/api/construction/survey-photos', '/api/construction/sites/search', '/api/expenses/scan']

// Hub pages opened by exact address only (their sub-pages are listed one by one above).
const SHOP_EXACT = ['/', '/mobile']
const FIELD_EXACT = [...SHOP_EXACT, '/inventory']

export const SHOP_HOME = '/maintenance'
export const FIELD_HOME = '/my'
/** Where a locked role is sent when it asks for a page it may not have. */
export const lockedRoleHome = (role: R) => (isShopOnly(role) ? SHOP_HOME : FIELD_HOME)

/** May this role open this path? Roles that are not locked are only held to the Settings rule here. */
export function roleMayVisit(role: R, pathname: string): boolean {
  if (under(pathname, '/settings') && !canUseSettings(role)) return false
  if (!isLockedRole(role)) return true
  if (role === 'mechanic' && FORMS_PATHS.some(p => under(pathname, p))) return false
  if (pathname.includes('..') || pathname.includes('\\') || /%2e|%5c|%2f/i.test(pathname)) return false   // no dot-segment or encoded tricks out of the allowed prefixes
  const hit = (p: string) => pathname === p || pathname.startsWith(p + '/')
  if (role === 'construction_tech' && hit('/construction/received')) return true  // what was bought / received per project, view only (Trae 12/9/26)
  if (role === 'construction_tech' && hit('/construction/vendors')) return true   // Vendors + the Vendors by Area lookup, view only (Trae 12/8/26)
  if (role === 'construction_tech' && hit('/api/construction/vendors/web-search')) return true   // its "Search the web" button (Trae 12/14/26); saving stays the office's
  const shop = isShopOnly(role)
  if ((shop ? SHOP_EXACT : FIELD_EXACT).includes(pathname)) return true
  if (pathname.startsWith('/api/')) return (shop ? SHOP_API : FIELD_API).some(hit)
  return shop ? [...SHOP_PAGES, ...SHOP_MOBILE].some(hit) : FIELD_PAGES.some(hit)
}

/** Landing page for a locked role: its saved choice if that page is allowed, otherwise its home. */
export function lockedLanding(role: R, saved: string | null | undefined): string {
  return saved && roleMayVisit(role, saved) ? saved : lockedRoleHome(role)
}
