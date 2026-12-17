@AGENTS.md

# RP Intelligence (formerly RPS Maintenance & Asset Tracker) — Master Context (CLAUDE.md)

> Read this file at the start of EVERY session before doing anything.
> AGENTS.md (imported above) is critical: this app runs on Next.js 16 + React 19,
> which have breaking changes from older versions. Read node_modules/next/dist/docs/
> before writing any Next.js code. Middleware is renamed to "proxy" (see proxy.ts).

---

## WHO THIS IS FOR

Built for Trae's father's company — RPS (Rappahannock Petroleum).
Trae is the project owner and is a coding/website newbie.
- Explain all technical steps in plain English. Never assume Trae knows terminal or code syntax.
- For anything done outside code (Supabase, Vercel, Google Cloud), give exact click-by-click steps.
- When Trae gives a correction, apply it and treat it as permanent.

---

## CURRENT STATUS — UPDATED (replaces the old "Ready to begin Step 1")

Phase 1 is essentially BUILT and partially LIVE. This is NOT a greenfield project.
Do not rebuild. The role now is to refine, debug, extend, and add the email-sync layer.

WHAT IS BUILT (verified in code):
- Auth: Google OAuth via Supabase; all routes protected by proxy.ts; auto profile creation on first login.
- Assets: list, add, edit, detail, delete, photos, status badges; per-asset mileage entry; oil/brake/tire service records.
- Maintenance: dashboard + oil-changes, brakes, tires, inspections, registrations pages.
  Due logic in lib/maintenance.ts (buckets: overdue, due_today, due_this_week, due_next_2_weeks, due_this_month).
- Repair tickets: list, create, detail, edit, status buttons, comments, photo upload, LIVE labor timer tied to ticket.
- Shop & time: clock in/out, status selector, my-tasks, general shop time, employee live status, time approvals.
- Payroll: report + CSV export (api/reports/payroll-csv). Expenses CSV export also built.
- Notifications: lib/notifications.ts rules — overdue maintenance, asset down/unsafe, forgot-to-clock-out (with dedup); bell + page.
- Auto-tickets: lib/auto-tickets.ts auto-opens tickets for overdue maintenance (skips if open ticket already exists).
- Mobile + PWA: /mobile screens (clock, mileage, report-issue, work-a-ticket), manifest.ts, sw.js, home-screen install.
- BEYOND original Phase 1 scope (already built): expenses module, fuel module, payment-methods, settings (company, users, roles, guide).

WHAT IS NOT BUILT:
- Email / Gmail sync. This is the ONLY unbuilt major feature. No Gmail code, no Gmail library installed yet.
- The database is ALREADY prepped for it (see EMAIL SYNC section).

---

## TECH STACK — ACTUAL (verified from package.json)

Frontend: Next.js 16.2.6 (App Router), React 19.2.4, TypeScript (required, never skip),
  Tailwind CSS 4, shadcn 4 + @base-ui/react, lucide-react.
Backend: Supabase (PostgreSQL + Auth + Storage + RLS). Google OAuth login.
Hosting: Vercel (deploys from GitHub).
Routing/auth note: Next 16 renamed middleware → proxy. Route protection lives in proxy.ts at repo root.

Project folder (Trae's Mac): ~/Documents/Claude/Claude Projects/RPS Maintenance & System Software/RPS Maintenance & Asset Project/rps-maintenance (GitHub Traed-3/rps-maintenance). Product name is RP Intelligence; the repo/Vercel/Supabase slugs still say rps-maintenance — see docs/rebrand/RPS_Intelligence_Rename_Runbook.md.

---

## CONFIRMED FACTS — DO NOT ASK AGAIN

- Fleet size: 50–75 assets (trucks, trailers, equipment).
- Shop employees who clock in/out: 5. Total company employees: 50+.
- Login: company Gmail addresses via Google OAuth.
- Hosting region: US East (Virginia). Timezone: America/New_York.
- Private internal tool only — NOT a public SaaS.

---

## INSPECTION MODEL — IMPORTANT (corrected)

RPS does NOT do DOT inspections. Remove all DOT references when cleanup is approved.

There are TWO separate inspections — they are different things:
1. STATE INSPECTION — the formal annual inspection required by the state, performed by an
   authorized repair shop. This is the existing assets.inspection_due_date field.
   Keep it. Label it "State Inspection".
2. SERVICE INSPECTION — RPS's INTERNAL inspection performed any time an asset comes into the
   shop for an Oil Change / Service (catches tires, brakes, etc.). This is NEW and must be ADDED
   (its own due date/last-done tracking). Not yet built.

DOT cleanup still pending in code (do NOT run until Trae approves — he wants to demo to his dad first):
- Remove assets.dot_inspection_due_date column + any UI references.
- Remove the 'DOT' row from the maintenance_types seed.
- lib/auto-tickets.ts and lib/notifications.ts already ignore DOT and use inspection_due_date — good.

---

## DATABASE — ACTUAL TABLES (in supabase/schema.sql, ~20 tables, RLS enabled)

companies, profiles, asset_types, assets, maintenance_types, repair_tickets, maintenance_events,
repair_ticket_assignments, repair_ticket_comments, repair_ticket_attachments,
time_clock_entries, labor_entries, employee_statuses,
oil_change_records, brake_service_records, tire_service_records,
mileage_entries, notifications, activity_log, gmail_imports.

Key logic already in DB:
- Auto profile creation on first auth (handle_new_user trigger, default role 'viewer').
- Auto ticket numbers via sequence: TKT-1000, TKT-1001, ...
- Payroll hours = SUM(time_clock_entries.total_minutes) per pay period.
- Labor hours = SUM(labor_entries.total_minutes WHERE entry_type='ticket') grouped by ticket.
- employee_statuses holds each employee's live clock_status, current_status, current_ticket/asset, active labor entry.

Seed data loaded: company "RPS"; asset types (Service Truck, Construction Truck, Pickup Truck, Trailer,
Equipment, Machine, Other); maintenance types (incl. a 'DOT' row pending removal).

---

## ROLES & PERMISSIONS (profiles.role)

owner: full access, manage users/settings, all reports, payroll, approve/edit time.
manager: dashboard, create/edit/assign tickets, reports, employee status/hours, approve time.
shop_manager: manage tickets, assign shop employees, complete maintenance, asset status, approve shop time.
shop_employee: clock in/out, set status, start/pause/stop ticket work, update own tickets, photos/notes,
  parts flags, mark complete, view own time logs.
viewer: read-only dashboard + reports.

ROLE LOCKDOWN (Trae, 2026-11-13) — `lib/role-access.ts`, enforced in proxy.ts on every request, DENY BY DEFAULT:
- service_tech, construction_tech, mechanic: NEVER anything accounting (Quotes & Invoices, Expenses list/report/card audit,
  Reports & Payroll, vendor paperwork in /inventory/receive) or HR (DQF & Certs — the DQF access list cannot override this).
  They keep Dashboard, Maintenance/Assets/Tickets/Shop, Service Dispatch, Inventory (cost only: no sell price / markup, no
  price editing), Calendar, Field Surveys, and `/expenses/new` to turn in their own receipt (it returns to the form, not the expense).
- shop_employee: ONLY the shop side — Maintenance & Fleet (home), Assets, Repair Tickets, Shop & Time Clock, their phone
  shop screens, notifications and their own Personalize/Alerts settings. No Dashboard, Service, Inventory, Calendar, receipts.
- shop_employee no longer has Settings at all; nor does anyone outside SETTINGS_ROLES (next section).
- A NEW page or API route is closed to these roles until it is added to the lists in lib/role-access.ts. The menu
  (lib/nav-items.ts) filters through the same function. Check: `npx tsx scripts/role-access-check.mts`.

FIELD TICKET ON THE PHONE, MADE USABLE (Trae, 2026-11-25: "I want it to be usable"):
- Finding the call: /mobile/service-ticket has "Find a call" (WO #, store #, street, city; every word must match) over ALL open
  calls, "Dispatched to me" (needs svc_technicians.profile_id = the login; 14 were linked by exact name on 11/25/26, logins with
  no dispatch row still have none), "My open tickets" and "Turned in, last 14 days".
- TURN IN is the last step (`turnInTicket`): Job complete or Return trip needed + why, same two answers as the paper ticket email.
  Columns service_tickets.completion complete|rtn, rtn_reason, finished_at, finished_by (migration service_ticket_finish.sql,
  APPLIED 2026-11-25). Needs store #, Work performed and at least one labor day (`turnInProblems`). Status goes to Work done
  (stays Signed if both already signed). The tech can Reopen until both signed or the office invoiced. Office: Field Tickets ->
  "Turned in by the tech".
- SERVICE ONLY, ONE TICKET PER CALL (Trae, 2026-11-25: "one ticket per call is Service Department; multiple tickets with a
  closeout and reconciliation cost summary is construction"). SERVICE_TICKET_WRITE_ROLES no longer has construction_tech or
  mechanic; the phone tile shows only for people who can write one, and a construction tech who opens the page is pointed to
  Daily Update. `createServiceTicket` opens the call's existing ticket instead of starting a second.
- TURN-IN APPLIES TO THE CALL like an emailed ticket: lib/svc-reconcile.ts step 1b reads turned-in field tickets as tech-ticket
  evidence (Job complete -> completed, Return trip needed -> rtn_needed with the reason; latest ticket of either kind decides;
  a construction job still under way keeps its call open; completed archives the dispatch email, the standing rule).
  `turnInTicket` runs the reconcile for that one call right away. `reopenTicket` puts the call back to in progress only when
  the call's last "[auto ...]" note names that ticket (`fieldTicketSource`), then lets the other tickets on file decide.
- Techs and mechanics (`fieldRole` on TicketForm) never see or type a sell price on a ticket: `loadTicket(..., { hideSell })`
  nulls it before the page gets it, `addPart` ignores a price they post, the "Sell $" box is not drawn. They may only pick
  Open / Dispatched / On site (`TECH_STATUSES`); Signed / Invoiced / Void are the office's.
- Every ticket change goes through `ticketFor` in tickets/actions.ts (ticket must be the company's; not locked; not turned in for a tech).
- Photos: several at once, camera or library.

TECH ACCESS FIXES (Trae, 2026-11-25):
- Daily Update from the phone (/mobile/daily-update) is open to construction techs: `canPostDailyUpdate` in lib/construction.ts
  (the construction write roles + DAILY_UPDATE_TECH_ROLES). A tech may only post to a job in DAILY_UPDATE_ACTIVE_STAGES
  (checked again in `addDailyUpdate`, which now also checks the job is the company's). Nothing else in Construction opens.
  The phone home tile shows only for people who can post.
- "Create invoice" on a field ticket is closed to techs and mechanics (`noAccountingOrHr`), on the page and in
  `convertTicketToInvoice`. They still write, sign and finish tickets; the office builds the invoice.

CONSTRUCTION SUPERINTENDENT (Trae, 2026-11-30; Ernie Lewis): role `construction_superintendent` = everything a construction
manager has, EXCEPT manager access in Settings (owner / manager pages, as for every non-manager) and the money on quotes and
invoices. `NO_PRICING_ROLES` / `hidesPricing(role)` in lib/role-access.ts is the one switch:
- Quotes & Invoices: read-only (`canWriteBilling` false), no Total column, no priced PDFs (403), and the detail page draws
  components/billing/doc-lines-no-pricing.tsx (lines, quantities, hours) instead of the face and breakdown.
- The same dollars elsewhere: job Quotes / Invoices tabs, Cost Summary (no Invoice preview, "Bills at" or labor rates; vendor
  cost stays), Construction reports (pipeline aging only) + CSV, dashboard and hub "Invoiced" figures, sell price / markup on
  parts and field tickets, "Create invoice" on a ticket, emailing an invoice, and RP Assist (`canSeeSellPrices`).
- Database: restrictive policy `deny_no_pricing_roles` on the quote / invoice / rate card tables
  (supabase/migrations/construction_superintendent_role.sql, APPLIED 2026-11-30 via Supabase MCP).
- He gets the quotes from concrete finishers and rental companies (Trae, 11/30/26), so My Plate still gives him "Price needed"
  rows for REV19 categories 5, 9 and 11 (`VENDOR_QUOTE_CATEGORIES` / `mayPriceQuoteLine`). `resolvePriceLine` lets him type the
  vendor's number on such a line (draft quote, still price_needed) and never tells him the new quote total. On the quote page
  those lines carry a "vendor quote needed" tag.
- A NEW screen that shows a quote / invoice amount or a labor rate must check `hidesPricing`. Test: tests/construction-superintendent.test.ts.

LOGIN, SETTINGS AND FORMS (Trae, 2026-11-13):
- NO GOOGLE SIGN-IN. Email + password only. /api/auth/google and /auth/callback just redirect to /login?google=off, and
  proxy.ts signs out any session whose token says it was started by an outside provider (`amr` method `oauth`).
  Do not bring the Google button back. (The Gmail inbox tokens for email sync are separate and unaffected.)
- Accounts: owner/manager adds the person in Settings -> Users, presses Password and sets a starter password with
  "Temporary" ticked -> `profiles.must_change_password` (migration profiles_must_change_password.sql, APPLIED) -> proxy.ts
  sends them to /change-password (app/change-password/*) until they choose their own. Inactive people show struck through
  with a red "Inactive · cannot sign in" tag, at the bottom of the list; Disable / Activate buttons; Remove = owner only.
- Settings (ALL of /settings, Personalize and Alerts included) = SETTINGS_ROLES in lib/role-access.ts:
  owner, manager, construction_manager, construction_admin. Everyone else is redirected home.
- Forms section: /forms (menu "Forms") is the hub for field forms. Tiles: ICON Boot Surveys (/construction/surveys),
  Hydrostatic Test Report and Spill Bucket & Overfill Tests (/construction/surveys/tests), Pre-Trip Inspection
  (/forms/pre-trip), Accident Report (/forms/accident), Site Surveys (/forms/site-survey), Twist-Lok Survey (/forms/twist-lok), OPW Warranty
  Registration (/forms/opw-warranty), JSA (/forms/jsa),
  Droptube Installation (/forms/droptube), Daily Project Update (/forms/daily-update). Open to service_tech + construction_tech
  (SURVEY_TECH_ROLES) and the construction roles; not mechanics or shop employees. A Construction module block does
  not take Forms away. New forms: add the page, then a tile in app/(app)/forms/page.tsx.

TECHNICAL HELP (Trae, 2026-11-18):
- /help (menu "Technical Help", phone home tile) = how-to guides and videos for the field. Open to EVERY role, the locked
  ones included ('/help' is in SHOP_PAGES in lib/role-access.ts). /help/[slug] plays the video and opens the printable PDF.
- Guides are listed in lib/help.ts (HELP_GUIDES). Files live in the PRIVATE Supabase bucket `help-docs`
  (<slug>/video.mp4, poster.jpg, guide.pdf) and are handed out as 2-hour signed links, never public.
- New guide: put the files in the bucket with `node scripts/upload-help-files.mjs <slug> --video x.mp4 --pdf x.pdf --poster x.jpg`,
  then add the entry to HELP_GUIDES. First guide: notes-scanning (Notes -> Scan Documents -> email in). Source for that
  video/PDF: iCloud Documents/Claude/Claude - RPS Support Documents/Tech Guides/_source.
- WRITTEN GUIDES, ONE PER MODULE (Trae, 2026-12-07: "go through any module that needs instructions and create a page in
  Technical Help"). One file per guide in lib/help-guides/<slug>.tsx (type WrittenGuide in lib/help-guides/types.ts),
  listed in lib/help-guides/index.ts, shown by components/help/written-guide.tsx at /help/<slug> and as tiles on /help
  under "In the field and the shop" / "In the office". A guide is shown ONLY to a person who can open the pages it
  describes: `needs.nav` (an href that must be in the person's own menu, built by buildNav) or `needs.path`
  (roleMayVisit). The check is lib/help-access.ts, used by the hub and by /help/[slug] (a guide you may not see is a 404).
  When a screen's button or label changes, change the guide's wording to match. No prices, rates or markups in a guide.

MY PLATE FOR EVERYONE (Trae, 2026-11-13):
- Every login has a My Plate (/my) and it is the default first screen (DEFAULT_LANDING_PAGE = '/my'; shop employees
  still land on /maintenance; a landing page picked in Settings -> Users wins). `/` (app/page.tsx) decides.
- Construction roles get the full plate (quotes, prices, orders, signals, partner plate). Everyone else gets
  app/(app)/my/simple-plate.tsx: their own con_tasks rows, Done, a note, add a to-do. None of the quote/price data loads.
  In app/(app)/my/actions.ts, `me({ construction: true })` guards the quote/price/order/partner actions.
- Assigning: the add form has a "For:" dropdown for PLATE_ASSIGN_ROLES (owner, manager, construction_manager,
  construction_admin, shop_manager). The row is created on that person's plate with `action.assigned_by` /
  `assigned_by_name` ("From <name>" on the card). `handed_from` is NOT used for this: it stays reserved for the
  Trae <-> Starsky plate moves the routines learn from (~/rps-jobs/plate_ownership.md).
- PHONE = THE COMPUTER'S MENU (Trae, 2026-11-30: audit the phone against the computer, drop the shop-and-maintenance-only
  leftovers). Under the big buttons, /mobile shows one square per entry of the person's own side menu (`buildNav` sidebar,
  their Personalize order and hidden entries), plus Daily Update. No Log Mileage square (Trae, 11/30/26: "we will never
  use that"); do not bring it back. The old shop squares (Set Status, My Tasks,
  Report Issue, Log Shop Time, repair Tickets) and the Tickets / Shop tabs show only for `SHOP_WORK_ROLES` (shop_employee,
  mechanic, shop_manager) in lib/role-access.ts; everyone else reaches them under Maintenance, as on the computer. The
  pages themselves were not removed. A new menu entry appears on the phone home by itself.
- Phone home (/mobile) leads with My Plate (open count) and Forms; the default phone bar is Home, Plate, Service (shop roles: Tickets, Shop),
  then Build / Forms where the person has them.

---

## EMAIL SYNC — THE NEXT BIG FEATURE (NOT yet built; do not start until Trae approves)

Goal: the app READS the company's existing Gmail inboxes and auto-populates the dashboard, so
employees keep emailing exactly as they do today and nobody changes their habits. This is the
strategy for overcoming Trae's father's reluctance to change.

The database is already prepped:
- gmail_imports table (review queue: pending → reviewed → converted → rejected → duplicate;
  fields for detected_asset, detected_priority, raw_payload, converted_ticket_id).
- repair_tickets.gmail_message_id and .gmail_thread_id (link ticket back to source email).
- repair_tickets.source includes 'gmail'; mileage_entries.source includes 'fuel_receipt'.

Existing RPS email inboxes and formats (the parser targets these):
- eshoptasks@gmail.com — shop repair tickets. New thread = new ticket; replies = updates;
  thread not archived until complete. ** FIRST inbox to wire up. **
- rptrucklog@gmail.com — time/labor. Subject = date + initials; first reply sets start ("@ shop"
  or location); each new task = reply ("L shop to 32346", "start P185 Trailer Inspection");
  body "EOD 7:00 - 17:00 - 10"; Wednesday (pay-period end) "EOW 7:00-17:00-10 T=45" (T = week total).
- Fuel emails — truck/equipment number, mileage, total gallons, oil level 1-9 → feeds mileage + maintenance-due.
- maintenancereceipt@gmail.com / Constructionreceipts@gmail.com — receipts. Subject:
  total - payment type/acct - site or asset number - description (e.g. "3.37 TEC 32367 soap for line testing").
- rptrailerlog@gmail.com — trailer in/out. Subject: initials, pulling asset #, date out, trailer #; body "out"/"in". (Replaced by etrailerlog@gmail.com, built 2026-12-17: see TRAILER & EQUIPMENT LOG.)

Recommended approach (MVP): Vercel Cron → an API route that uses Gmail API (read-only scope) to fetch
new messages, parse the structured subject/body, and insert into gmail_imports + create
tickets/mileage/etc. Anything that doesn't parse cleanly goes to a "Needs Review" queue.
OAuth: authorize each inbox once; store refresh tokens securely (Supabase). Verify current Google
OAuth/verification requirements at build time (policy changes); a private internal app with a small
set of authorized inboxes can avoid the costly third-party security assessment.

---

## UI CONVENTIONS — STANDARD (follow for ALL new/edited tables)

**Clickable rows.** Any table whose rows represent a navigable record (an asset, ticket,
employee, expense, etc.) MUST make the WHOLE row clickable — not just a "View →" link.

- Use `<ClickableRow href="/path/{id}">…cells…</ClickableRow>` from
  `components/clickable-row.tsx` in place of the data `<tr>` (leave the header `<tr>` alone).
- `ClickableRow` already: navigates on click + Enter, shows a pointer cursor + hover/focus
  highlight, and **ignores clicks on nested `a` / `button` / `input` / `select` / `textarea` /
  `label` / `[role="button"]` / `[data-no-row-nav]`** and on text selection — so per-row
  action buttons/links (edit, delete, status, "Record →") keep working without extra code.
- Keep a small "View →" (or "Record →"/"Update →") cue in the last cell as an affordance; it
  can be a plain `<span>` since the whole row navigates.
- Applied across: assets, tickets, expenses, shop, shop/employees, dashboard (Open Tickets +
  Employee Status), and all maintenance lists (oil-changes, brakes, tires, inspections,
  registrations). New tables must match this.

**Round look on everything you click (Trae, 2026-11-25).** Buttons, button-like links, clickable labels, the filter chips
(.rp-chip) and the navy icon boxes (.rp-icon-navy, .rp-title-chip, .rp-band-icon) are drawn raised and round: a highlight in
the middle, a darker edge, a light top line, a soft shadow. It comes from ONE block in app/globals.css ("ROUND LOOK ON
EVERYTHING YOU CLICK") that matches a clickable element by its own background class (bg-primary, bg-card, bg-emerald-600 ...),
so new buttons get it with no extra class. A button in a color not on that list: add the class there. Keep something flat
with `rp-flat` (the logo links do). Text links, see-through icon buttons, menu rows, `.rp-card` cards and big padded tiles
(p-4 and up) stay flat. `.rp-round-button` + `rp-round-gold|green|red|navy` is the fuller version (New message, My plate,
Done, Clock In/Out, RP Assist).

---

**Color schemes and accents (Trae, 2026-12-10).** Navy and gold are NOT RP's brand colors (they came from the PrestigeSite
look; the RP logo is black and silver, the RP Intelligence logo navy, gray and green), so they are choices now. The **Colors**
button beside the light / dark switch (side menu, phone More sheet, mail window; components/ui/color-picker.tsx) lets each
person pick an accent (gold, silver, steel blue, safety orange), a dark scheme (Navy = standard, Graphite with blue boxes,
Graphite with gray boxes, Carbon, Slate Steel) and a light scheme (Warm Sand = THE DEFAULT since 12/10/26, Classic = the old light gray, Daylight = white menu, Harbor Blue,
Graphite & White). Kept on the device like light / dark (localStorage rp-scheme-light / rp-scheme-dark / rp-accent), put on
<html> as data-scheme-light / data-scheme-dark / data-accent by `themeScript` before the first paint. List: lib/color-schemes.ts;
colors: the "COLOR SCHEMES AND ACCENTS" block at the foot of app/globals.css. RULES FOR NEW UI: never type a gold or navy hex
in a screen. Use `var(--acc)` (bright accent), `var(--acc-icon)`, `var(--acc-ink)` (words on an accent button), `text-gold`,
`border-amber-brand`, `var(--sidebar-navy)`, `var(--heading)`, `var(--hero)`; big numbers use `.rp-stat-value` (white in the
dark schemes through `--digits`). Printed PDFs and the status colors do not follow the scheme.

**Military time everywhere (Trae, 2026-12-10 and 2026-12-17: "RP uses military time only"; "switch it" for the whole app).**
Every time a person reads (screens, PDFs, emails, alerts, CSVs, RP Assist) is 24-hour: 07:05, 13:05, never AM / PM. Server and
screen times in Eastern go through `nyTime` (lib/time-clock.ts, 24-hour since 12/17/26). Any other `toLocaleString` /
`toLocaleTimeString` / `Intl.DateTimeFormat` with an hour must pass `hourCycle: 'h23'` (with `hour: '2-digit'`); a bare
`toLocaleString()` on a date is not allowed. Typed times in screen text and help guides are written 15:00, not "3pm".
On the Clock's live stamp is written "(08:47)" by ~/rps-timeclock/live.py; `military()` in lib/clock-board.ts also reads
the older "(8:47 AM)". Hand-typed times on forms go through `parseMilitary` / `printTime` (lib/containment-test.ts).

**Icons (Trae, 2026-11-27).** The menu, page-title chips (`TitleIcon`) and navy icon squares (`rp-icon-navy`, `rp-band-icon`)
use Solar Bold Duotone from `components/icons/solar.tsx`, which exports them under the Lucide names (import `HardHat` from
there instead of `lucide-react`). Colors are "two ambers": #f6c453 with the second tone (`.rp-i2`) #a8740f, set in
app/globals.css. Small button glyphs (plus, x, trash, arrows, checks) stay Lucide. Solar is CC BY 4.0: keep the credit in
that file's header. A new menu or tile icon: add it to solar.tsx (body from @iconify-json/solar, `<name>-bold-duotone`).

---

## SESSION RULES

1. Trae is a coding newbie — explain commands and where to click; give copy-paste-ready blocks.
2. TypeScript is required. Never skip it.
3. This is Next.js 16 / React 19 — confirm current APIs from node_modules/next docs before coding.
4. Always confirm before any destructive database operation (dropping columns, deleting rows).
5. Build/change one piece at a time and keep the app deployable.
6. Trae actively requests and approves changes during sessions — implement them directly. (The old pre-dad-demo "hold all edits" freeze is lifted.) Still confirm before destructive DB operations per rule 4.

---

## BILLING + INVENTORY MODULE (added 2026-09-15)

Own top-level modules shared by Construction and Service (department-tagged), NOT under Construction.
- Migration: `supabase/migrations/billing_inventory_module.sql` (APPLIED to project zktmhxheouwbyupeizjq on 2026-09-15).
  Tables: parts, part_price_history, part_assemblies, billing_rate_cards (7-Eleven $78.50 / Global $82.50 /
  Sunoco $80 / Independent $95), stock_locations (Office / Hill, Construction Shelf, Vendor RMA + one per
  Service/Pickup truck linked to assets), stock_levels, inventory_transactions (append-only; on-hand = view
  stock_on_hand), stock_transfers(+lines), service_tickets (+labor/parts/photos, signatures, links to
  svc_work_orders + svc_technicians). con_quotes/con_invoices gained `department`, nte, portal WO columns.
- Seed: `node scripts/seed-parts.mjs` (idempotent; `--reset` to reload). Sources in supabase/seed/*.csv:
  REV19 price library + price books (552) and items billed on 2026 service invoices (229). Loaded 781 parts.
- UI: /inventory (hub), /inventory/parts (search/filter, add), /inventory/parts/[id] (price history, on-hand,
  edit), /inventory/locations. Guard: lib/inventory-guard.ts (everyone reads; INVENTORY_WRITE_ROLES write).
  Helpers/types: lib/inventory.ts. `computeSellPrice` still carries the TODO for the RPS line-price rule.
- Pricing rules (from the rps-quote-builder skill): never invent a price; cost from receipt/vendor quote/book
  with its date; flat 20% material markup; tax on material (cats 1–4) only, recovered through markup;
  freight per unit; prices older than 6 months → verify; two receipts disagree → HELD HIGH.
- Source data + 207 pulled RPS invoices live in iCloud: RP - Rappahannock Petroleum/Operations/RPS Project
  Quote Docs/Quote and Invoice Documents/RPS Invoices - Email Pull 2026/.
- Email pull for other inboxes: `scripts/pull-billing-emails.mjs --inbox <name>` needs GMAIL_TOKEN_<INBOX>.
- Phase 2 (done 2026-09-15): quote/invoice lines pick from the catalog (components/construction/part-picker.tsx
  → GET /api/inventory/parts/search; fills description, part_id, item type, suggested price = cost×1.2+freight
  with document-level tax left to the document). con_quote_line_items/con_invoice_line_items.part_id FK → parts.
  Header fields: department (construction|service), portal_wo_number, valid_until + nte_amount (quotes).
  REV19 category roll-up on the quote page (components/construction/category-rollup.tsx).
  lib/construction.ts now re-exports statuses/money math/formatting from lib/billing.ts (one engine).
  `computeSellPrice` / `sellPriceForLine` in lib/inventory.ts implement (Cost+Tax)×(1+Markup)+Freight.
- Phase 3 (built 2026-09-15): field service tickets. lib/service-tickets.ts (statuses, brand→rate card,
  buildInvoiceLines = Peggy's layout: Labor M/D/YY + Trip rows per day, Disposables $17.50/tech-day, parts),
  lib/service-ticket-data.ts (loader), app/(app)/service/tickets/actions.ts (create from svc_work_order or blank,
  details, labor, parts via PartPicker, photos → ticket-attachments bucket, signTicket → PNG in
  ticket-attachments/signatures/, both signatures ⇒ status 'signed' + inventory issue_to_ticket rows,
  convertTicketToInvoice → con_invoices department='service' priced from billing_rate_cards, 6% tax default).
  UI: /mobile/service-ticket (my tickets + dispatched WOs + blank), /mobile/service-ticket/[id] (TicketForm,
  SignaturePad), /service/tickets (list + filters), /service/tickets/[id] (+ Create invoice). Entry points:
  mobile home "Service Ticket" button, Service Dispatch "Field tickets →", work-order page "Start field ticket".
- Phase 4 (built 2026-09-15): inventory in motion. app/(app)/inventory/stock-actions.ts: receiveStock (+qty,
  receipt cost → parts.unit_cost/last_cost/avg_cost + price history, marks is_stocked), adjustStock,
  createTransfer/setTransferStatus (pending→picked→received; received posts transfer_out/transfer_in legs under
  one transfer_group), setStockLevel (min/max/bin per location), postCount (variance rows, txn 'count').
  UI: /inventory/stock (per-location overview, below-min, inbound), /inventory/stock/[locationId] (on-hand +
  inline min/max, count mode, quick adjust, movement history), /inventory/receive, /inventory/transfers
  ("Fill to max" from below-min lines). Hub tiles all live.
- Phase 5 (built 2026-09-16): email-driven receiving + invoice email-out + shop count import.
  Migration `supabase/migrations/billing_inbox_phase5.sql` (APPLIED): billing_inbox_documents (one row per email
  with paperwork; attachments in private bucket `billing-inbox`; `extracted` jsonb = Claude-read lines matched to
  the catalog), billing_emails (audit of invoices emailed out), inventory_transactions.inbox_document_id.
  lib/billing-gmail-client.ts resolves a read-only token per inbox: GMAIL_TOKEN_<INBOX> (ECONSTRUCTION,
  CONSTRUCTIONRECEIPTS, RPINVOICING, MAINTENANCE) with fallbacks to SVC_INVOICING_REFRESH_TOKEN (rpinvoicing) and
  GMAIL_REFRESH_TOKEN (maintenance). lib/billing-inbox-sync.ts: syncInbox/syncAllInboxes (Gmail search per inbox
  → store attachments → classify kind/vendor/ref), extractDocument/extractPending (Claude `claude-sonnet-5`, PDF/image
  document blocks, forced `record_document` tool, fallback claude-sonnet-4-6) + matchLinesToCatalog (normalized
  part number, prefix-stripped, then contains). Route GET /api/billing/inbox-sync?secret&pass=sync|extract|both
  (CRON_SECRET); GitHub Actions gmail-sync.yml job `billing-inbox-sync` every 15 min. Never archives/marks read.
  **Receipts inbox = receipts.rp@gmail.com since 12/14/26** (Trae: "receipts.rp can take the place of const.rec -
  everything from const.rec is forwarded to receipts.rp"). receipts.rp is the company-wide receipts box (it also gets
  maintenancereceipts.rp shop receipts and service techs' receipts), so the sync only takes mail To/Cc const.receipt.rp -
  the same feed as before. Key stays `constructionreceipts`; it has `rpmail: true`, so it
  reads through RPMail's sign-in for receipts.rp (Settings → RPMail), not GMAIL_TOKEN_CONSTRUCTIONRECEIPTS (that token is
  const.receipt.rp's and is no longer used). Migration billing_inbox_receipts_rp.sql (APPLIED 12/14/26): `rfc_message_id`
  (Message-ID without <>; the sync skips an email already filed under the same Message-ID from any mailbox, so the
  forwarded copies of const.receipt mail never file twice) and `source_mailbox` (thread replies only read threads from
  the mailbox the inbox reads now). Old rows were backfilled from rpmail_messages.
  **Shop & service receipts (12/14/26, Trae: "Yes, pull them in"):** inbox `rpreceipts` = the rest of receipts.rp
  (maintenancereceipts.rp shop receipts + service techs' receipts; query excludes To/Cc const.receipt.rp and Sent).
  EXPENSE_ONLY_INBOXES: filed with status `expense` (migration billing_inbox_expense_status.sql, APPLIED) and
  extract_status `skipped`, so never in the Receive queue and never read by Claude (Truck Tools only takes extract `done`).
  Only subjects that start with an amount (`isReceiptSubject`); no photo needed (online orders, Uber). RECEIPT_INBOXES
  includes it, so receipt-expense-import turns them into expenses ("Emailed to RP Receipts by ..."); card audit picks
  them up by subject code. Backfilled from 2026-07-01 (same start as the emailed construction expenses).
  receipts.rp takes mail from anyone, so `expenseSenderOk` files a shop/service receipt only from a company address
  (`*.rp@gmail|icloud.com`, rpinvoicing) or an app login, AND only when Gmail's topmost Authentication-Results confirms
  the From (senderConfirmed, lib/rpmail/parse.ts). A forward from a shared box credits the original sender only when that
  person is on file (Submitter.known): the forwarded block's From line first, else the same subject within 7 days.
  UI: /inventory/receive/queue (tabs by status, inbox status strip, Sync now), /inventory/receive/queue/[id]
  (attachment preview via signed URL, editable lines with PartPicker re-match / "create as new part", mode
  "Put into stock" (receive rows + receipt cost) or "Cost update only", duplicate-reference warning, dismiss).
  Actions: app/(app)/inventory/inbox-actions.ts (runInboxSync, reextractDocument, dismiss/reopen, postInboxDocument).
  Shared cost rule: lib/inventory-costing.ts applyReceiptCost (used by receiveStock and postInboxDocument).
  Settings → "Billing inboxes" card (app/(app)/settings/billing-inbox-panel.tsx): connected/not per inbox + how to
  mint a token (OAuth Playground, gmail.readonly, same GMAIL_CLIENT_ID) + Sync now. Hub/receive page show queue count.
  Invoice email-out: lib/invoice-pdf.ts buildInvoicePdf (shared with the PDF route); emailInvoice action in
  app/(app)/construction/actions.ts (Resend, PDF attached, logs billing_emails, draft → sent); UI
  components/construction/email-invoice-form.tsx on /construction/invoices/[id]. Needs RESEND_API_KEY +
  RESEND_FROM_EMAIL (optional RESEND_INVOICE_FROM, RESEND_REPLY_TO) in Vercel — not set as of 2026-09-16.
  Shop count import: Smartsheet "2025/2026 INVENTORY 12/31/25" (Item ID / Description / QTY / LOCATION=bin) →
  supabase/seed/smartsheet_shop_inventory_2025-12-31.csv → `node scripts/import-smartsheet-inventory.mjs --apply`
  (idempotent, ref_label SMARTSHEET-2025-12-31, txn 'count' on "Office / Hill", bins on stock_levels, vendor prefix
  GIL-/VDR-/GRD-… stripped for matching, unmatched parts created with sku SMARTSHEET_2025 + price_needed).
  Applied 2026-09-16: 946 lines / 6,018 units / 839 new parts. Truck sheets were NOT visible to Trae's Smartsheet
  login (only the Construction Department workspace is shared) — import them the same way once shared.
- BILLING MODULE re-home (2026-09-18): quotes and invoices moved OUT of Construction to top-level `/billing`
  (shared by Construction + Service; `department` column). Old URLs /construction/quotes|invoices redirect
  (next.config.ts). Tables keep their con_* names. Migration `supabase/migrations/billing_rev19_module.sql`
  (APPLIED): line items carry `category` 1–12 + REV19 inputs (sales_tax_pct, markup_pct, freight_per_unit,
  markup_applies, men/hrs_each, travel_days/techs, day_label, crew, source_note, price_flag, sort_order);
  headers carry the INPUTS block (material_markup_pct, material_tax_pct, sub_markup_pct, labor_rate, rate_card_id,
  contingency_pct/flat/amount, profit_overhead_percent, sales_tax_percent=0), header block (site_number, bid_due,
  project_manager, construction_manager, foreman, compiled_by), scope_rows jsonb, exclusions, warranty_line,
  category_totals jsonb, the three roll-ups, is_starting_quote, work_order_number, csr/po on quotes.
  Engine: lib/rev19.ts (REV19_CATEGORIES, computeRev19: cats 1–4 (cost+tax)×(1+markup)+freight; 5/9/10/12 cost
  with MARKUP? Y/N; 11 cost + 15% on the category; 6 rate×tech-nights; 7 men×hrs each×rate by day; 8 travel
  days×techs×$100; roll-up taxable → 5+9+10+11+12 → 6+7+8 → contingency → P&O → quote-level tax 0 → total).
  Guard: lib/billing-guard.ts (Construction allowlist OR BILLING_READ/WRITE_ROLES in lib/billing.ts).
  Actions: app/(app)/billing/actions.ts (saveQuote/saveInvoice, status, delete, duplicateQuote,
  convertQuoteToInvoice). UI: /billing hub, /billing/quotes[/new|/[id]|/[id]/edit], /billing/invoices[…],
  components/billing/rev19-builder.tsx (header + INPUTS + scope rows + Basic/Additional sections × 12 category
  panels with per-kind columns, PartPicker on every line, price flags, live face), doc-face.tsx, doc-detail.tsx.
  PDF: lib/billing-pdf.tsx → GET /api/billing/quotes|invoices/[id]/pdf?view=face|breakdown|both (RP QUOTE
  TEMPLATE face + landscape MATERIAL AND LABOR BREAKDOWN with pink/green/orange fills). Verified against the
  SU-8001 REV19 workbook to the penny ($70,221.44); that quote exists as Q2026-SU8001 as a worked example.
- Quote numbers are `Q<year>-<site key>` then A, B ... Z, AA, BB ... for further quotes on the same site that year
  (site key = site number with punctuation stripped: SU-13400 -> SU13400, IP-1234 -> IP1234, 40312). Trigger
  `con_set_quote_number` in `supabase/migrations/billing_quote_numbers_by_site.sql`. Invoices stay INV-YYYY-####.
- The face is the itemised RP quote layout (lines under category headers; materials vs services columns);
  pages 2+ carry a small running header. `?detail=0` on the PDF gives the category roll-up.
- An approved quote gets a **Start project** button -> creates a Construction job (stage permitting) linked via
  `con_quotes.job_id`. Construction jobs are the project-management pipeline; invoicing happens at the end.
- Trae does not want this module called "Billing" (nav now says Quotes & Invoices); the target shape is
  Quotes -> Projects (Construction jobs) -> Invoicing, plus daily Service invoicing from tickets.
  Catalog gained sku REV19_RATE_CARD rows (lodging, per diem, mobilization, disposables, permits).
  PDFs carry the company letterhead (public/rp-logo-llc-flat.png, the flat black + silver "RAPPAHANNOCK PETROLEUM LLC" logo; switched from the old "Petroleum Services" logo 12/14/26) and mirror
  the RP QUOTE TEMPLATE sheet (peach headers, gray bands, black grid, boxed title, signature line). Quotes print
  one row per category, invoices every line (?detail=0|1). Legacy imported invoices print as stored (`fixed`).
  SIGNER IS PER DOCUMENT: builder "Signed by" picks any active profile (profiles.job_title prints under the
  name, editable in Settings → Users); defaults to the logged-in user. No hardcoded Starsky/Ernie/Trae anywhere
  in Billing — prepared_by = "Name, Title" text + signer_id.
  Reference docs: iCloud Project Folders/Previous Project Files and Closeouts for Claude Reference/00 - RPS Quote
  Types and Historical Examples (pre 04-30-2022).md + the rps-quote-builder skill.
- Next: connect econstruction + constructionreceipts tokens (Trae mints them), RESEND key for email-out, truck
  inventory sheets from Smartsheet, quote → Excel (REV19 workbook) export, Phase 6 (warranty claims, compliance
  SKUs, historical pull before Mar 2026).

---

## TOOLS & SUPPLIES PER ASSET (added 2026-10-13)

Tools and supplies bought for a truck live on the asset, NOT on repair tickets (receipts on a ticket muddy the repair
history and use up the ticket's 4-attachment cap).
- Migration `supabase/migrations/asset_tools_supplies.sql` (run in Supabase SQL Editor — NOT applied until Trae/owner runs it):
  `asset_tool_types` (item types + `repeat_window_months`, seeded ~21 types per company), `asset_tool_items`
  (asset_id, type_id, item_name, kind tool|supply, quantity, total_cost, purchased_on, vendor, receipt_url,
  status on_truck|lost|replaced|consumed|removed, expense_id), plus an asset expense category "Truck Supplies"
  ("Truck Tools & Equipment" already existed).
- Third kind `fluid` (DEF, oil, coolant…): no repeat alert (window 0), optional odometer (`mileage`) per fill-up → page shows fluid cost per mile once a truck has 2+ fill-ups with mileage; own expense category "Truck Fluids".
- UI: /assets/[id]/tools (totals, purchases list, add form, status, delete = owner/manager). Linked from the asset
  page ("Tools & Supplies" pill + summary card). Code: app/(app)/assets/[id]/tools/*, lib/asset-tools.ts.
- One entry, two views: adding an item (default on) also inserts an `expenses` row (expense_type 'asset',
  category by kind) and stores `expense_id`; deleting the item deletes that expense.
- Repeat-purchase alert: same asset + same item type (or same normalized name when no type) inside the type's
  window → `notifyRepeatToolPurchase` (lib/notifications.ts, alert type `repeat_purchase`, registered in
  settings/alerts) → per-person notifications to owner/manager/shop_manager/construction_manager only (not company-wide).
  Default window 12 months when no type is picked; 0 disables checking for a type.

TRUCK TOOLS FROM RECEIPTS (Trae, 2026-12-14: "go back thru receipts.rp and create a list of tools purchased for each truck -
and I want a running list that everytime they purchase a tool it goes on the list and it can be seen").
- Page `/assets/tools` (menu Inventory -> Truck Tools; tile on Maintenance): stat tiles, "Needs a truck", By truck (row opens
  /assets/[id]/tools), the running list newest first (period chips, truck, search; "bought again" = `findRepeats` inside the
  type's window), "Set aside as not a truck tool". Everyone who can open /assets reads it (techs may see vendor prices).
  Placing / moving / setting aside = `TOOL_ASSIGN_ROLES` (`canAssignTools`, lib/truck-tools.ts); actions in
  app/(app)/assets/tools/actions.ts. Receipt link: /assets/tools/receipt/<item id> (expense receipt, else the emailed file,
  signed 10 min from `billing-inbox`).
- Reader: lib/truck-tools.ts `scanReceiptsForTools`, GET /api/billing/inbox-sync?pass=tools[&limit=12][&concurrency=4], pg_cron
  `billing-sync-tools` at 12,27,42,57. Reads `billing_inbox_documents` (inbox constructionreceipts, extract done,
  `tools_scanned_at` null, newest first; a receipt under 2 hours old with no expense yet waits for it). Truck = unit number or
  alias in the SUBJECT (`trucksIn`: O15 / o15 / 015 typed for O15 / Q-17 / "TT 20"; one-letter units take no space), else the
  PO / job box, else the expense's truck. Claude Haiku 5.5 (`TRUCK_TOOLS_MODEL`, fallback claude-sonnet-4-6, AI feature
  `truck_tools`) picks the TOOL lines only (SYSTEM lists what is and is not a tool) and joins Home Depot's two-line items.
  Cost = line(s) + share of the tax (`toolCost`); an unpriced tool line is priced only when certain (the only line, or the only
  unpriced line with a subtotal gap), else 0 = "no price" on the page. No truck named + "shop stock" / "for the shop" in the
  subject (`SHOP_STOCK`) = set aside by itself. Several trucks in one email = split evenly unless Claude says which.
  No truck = asset_id NULL + `suggested_asset_id` (the buyer's assigned truck, else the truck their receipts name most, 2+ and
  50%+). Skipped: $0 packing slips, returns, "Re:" replies to a receipt on file, receipts whose expense already has a
  hand-logged tool (the 15 rows of 10/13/26). Repeat alerts only for receipts under 3 days old (never for the catch-up).
  Credit outage: the receipt stays unread, `noteOutOfCredit('truck tools from receipts')`.
- Columns (migration truck_tools_from_receipts.sql, schema APPLIED 2026-12-14 via Supabase MCP): asset_tool_items.asset_id now
  nullable, + source_document_id, source_key (unique per receipt), truck_source subject|receipt|expense|office|not_truck,
  suggested_asset_id, receipt_text; billing_inbox_documents.tools_scanned_at / tools_scan. 20 more tool types per company.
- Deleting a tool that came off a receipt never deletes the receipt's expense (it holds the receipt's other lines).
- Re-read one receipt: `scanReceiptsForTools({ docIds: [...] })` replaces its auto rows but keeps ones the office placed or set aside.
  Test: tests/truck-tools.test.ts.

---

## DQF & CERTIFICATIONS MODULE (added 2026-10-23)

Replaces the Smartsheet "DQF & Cert Tracker" (sheet 6846054072117124). Top-level `/compliance` ("DQF & Certs" in the nav,
module key `compliance`; roles owner/manager/construction_manager — `lib/compliance.ts` COMPLIANCE_*_ROLES).
- Migration `supabase/migrations/hr_compliance_module.sql` (APPLIED 2026-10-23): hr_employees (roster, DOT/CDL flags,
  linked to con_contacts/profiles), hr_requirement_types (catalog: category dqf|certification|personnel, applies_to
  dot|cdl|all|optional, expires, renewal_months, per-type notice_days override), hr_employee_items (one per employee ×
  requirement; blank expiry = issued + renewal_months), hr_item_history (renewals), hr_compliance_settings (notice days
  per side, overdue repeat, employee/management email lists, weekly digest, master `emails_enabled` — OFF by default),
  hr_notice_log (dedup). Private bucket `hr-compliance` (scans upload direct via signed upload URL).
- "Every DOT driver"/"CDL"/"all" requirements show on a file automatically (virtual until saved); optional certs are added per person.
- Daily check: `lib/compliance-notices.ts` → GET /api/compliance/check fired by Supabase pg_cron job `compliance-check`
  (migration compliance_check_cron.sql, Vault token `rps_sync_token`; CRON_SECRET also works) at 7am ET, plus a noon ET retry
  that only sends what 7am could not. Stage = tightest notice window; dedup on (item, stage, expiry);
  expired notices repeat every `overdue_repeat_days` (counted in ET days). Employee emails + management lists + weekly roll-up via Resend.
  SCHEDULE FIX (12/15/26): the GitHub Actions schedule ran 8-21 h late and skipped days, so Mon 12/14 never ran as Monday and that
  week's digest to Peggy never went. The GitHub workflow is now manual-only. Weekly digest = once per DIGEST WEEK (digest weekday
  + the 6 days after; `digestDue` / `digestWeekStart` in lib/compliance.ts): on the digest day, or the next run that week if the
  digest-day run was missed; never two in one week. Every date is America/New_York (`todayET`, `dateET`). Test: tests/compliance-schedule.test.ts.
- Import: `node --env-file=.env.local scripts/import-smartsheet-dqf.mjs <seed.json> [--apply]` (idempotent). The seed holds
  personal data, so it is NOT in git: Work Mac copy at ~/Library/Application Support/RPS Compliance/. Sheet password/code columns deliberately NOT imported.
- DOT audit (added 2026-11-05): `lib/compliance-audit.ts` (pure rules: required DQF item missing/expired = violation,
  company-only items (no regulation) missing = warning; expiring, in progress, no date, on file without a stored copy,
  pre-hire MVR / prior-employer inquiry > 30 days after hire, registry check older than the med card, annual review
  older than the annual MVR = warning; no hire date / license # / CDL status unknown, former-driver 3-year retention,
  people with DQF paperwork who aren't flagged DOT = info). Page `/compliance/audit`, panel on each employee file,
  line in the weekly digest. CLI: `npx tsx --env-file=.env.local scripts/dqf-audit-report.mts [--json]`.
  Migration `supabase/migrations/hr_dqf_audit.sql` (APPLIED 2026-11-05 via the Supabase MCP connector): adds CDL items
  (Clearinghouse pre-employment full query, limited-query consent, random pool enrollment, ELDT) + optional Hazmat
  Employee Training (36 mo), "how to get it" guidance in every DQF type's description, MCSA-5875 long form → optional.
- Smartsheet attachments: `node --env-file=.env.local scripts/sync-smartsheet-dqf-files.mjs <export dir> [--apply]`
  (dry run default; parent row id = hr_employee_items.smartsheet_row_id; same-day files merged to one PDF with
  img2pdf + pdfunite; newest day = current document, earlier days = hr_item_history "earlier copies" (openable via
  /api/compliance/documents/<item>?history=<id>); synced ids in <export dir>/synced.json). Export dir is outside git.
- DDL can now be applied with the Supabase MCP connector (`apply_migration`, project zktmhxheouwbyupeizjq).
- 2026-11-05: department `parts` (Parts Department) added (migration hr_parts_department.sql, APPLIED). RPS has NO CDL drivers.
  Its DOT drivers run non-CDL trucks over 10,001 lb, so every applies_to='cdl' requirement is retired (is_active=false) and the audit
  no longer asks about CDL status. Don't re-add Part 382 / Clearinghouse items.
- 2026-11-05 "minimum DQF" (Trae): required DOT items = ONLY the 49 CFR 391.51(b) non-CDL set: application, pre-hire MVR,
  prior-employer safety history, road test, medical card, National Registry check (no expiry; must be newer than the
  med card), annual MVR, annual review. License copy, license-compliance cert, 7-day hours statement, driver record card
  and D&A policy ack are optional. `hr_requirement_types.notify` (migration hr_dqf_minimum.sql, APPLIED): DOT items email,
  certifications/personnel do NOT unless that type's "Send expiry emails" is ticked in Settings. The dashboard splits
  "DOT driver files — must stay current" (red) from "Certifications — for reference".
- 2026-11-05: per-person DQF access. `hr_compliance_settings.access_profile_ids` (migration hr_compliance_access.sql, APPLIED)
  lists people of ANY role with full DQF & Certs access (`hasComplianceGrant` in lib/compliance-guard.ts; nav gets
  `complianceGranted` from the (app) layout). Edited in DQF → Notices & settings → "Who else can use DQF & Certs" (owners/managers).
  Peggy Wilmoth was on it; taken off 12/11/26 (Trae: only managers keep DQF & Certs). The list is empty.
- 2026-11-16: blank RP-letterhead DOT forms + "no previous DOT employer" check mark.
- 2026-11-16: "Drivers Statement of On-Duty Hours" is required for a DOT driver hired in the last 6 months, optional after (Trae; matches the 11/13/26 requirements sheet). The type stays `applies_to: optional`; the rule is by name in `isRequiredFor` (lib/compliance.ts, `ON_DUTY_TYPE_NAME` / `ON_DUTY_KEEP_MONTHS`). Do not rename that type without updating the constant.
  Forms: `/compliance/forms` (button "Forms" on the DQF home, "Blank forms" on a driver file and the audit) lists every form
  in the order of the requirements sheet (docs/dqf-forms/requirements.pdf); each DQF item in a driver's file shows its own
  blank form. Catalog = `DQF_FORMS` in lib/compliance-forms.ts (slug, title, download name, the requirement names it belongs
  to). PDFs: docs/dqf-forms/<slug>.pdf, loaded into the private `hr-compliance` bucket under `_forms/` with
  `node --env-file=.env.local scripts/upload-dqf-forms.mjs` (re-run after replacing a form). Served by
  GET /api/compliance/forms/<slug>[?download=1] (DQF access only; signed URL). To add a form: drop the PDF in
  docs/dqf-forms, add the catalog entry, run the upload script.
  Check mark: on the "Safety Performance History (prior employers)" item, "No previous DOT employer" (`setNoPriorDot` in
  compliance/actions.ts) sets hr_employees.no_prior_dot_employer / _noted_at / _noted_by (migration
  hr_no_prior_dot_employer.sql, APPLIED), marks the item on file with the standard note, flags the driver in the header,
  and the audit stops asking for the inquiry, a stored copy, or the 30-day timing on that item. Unticking puts the item back
  to missing only if all it held was that note. Printable note (blank or filled for the driver):
  /api/compliance/forms/no-prior-dot-note[?employee=<id>] (lib/compliance-note-pdf.tsx, form no. RPS-DOT-SP-02).
- 2026-12-01: NEW-HIRE PACKETS (Trae). Two downloads at the top of `/compliance/forms` (group `packet`) and on Add employee:
  `new-hire-packet-experienced` (drove for a DOT-regulated employer in the last 3 years and holds a DOT card; 16 pages) and
  `new-hire-packet-first-time` (never drove a truck over 10,001 lbs for work, no card yet; 14 pages). Each = a 2-page
  instruction sheet ("NO BLANKS": write NONE / 0 / N/A; what must be filled in, form by form) + application, 7-day hours
  statement, VA and WV driving record requests, road test, National Registry check. The only form that differs: Safety
  Performance History (3 pages) for the experienced driver, the "No Previous DOT Employer" note for the first-time driver.
  Company-practice forms (cover sheet, record card, license certificate) are NOT in the packets. Built by
  `npx tsx scripts/build-dqf-packets.mts` (wording lives in that file; needs Chrome on the Mac; logo docs/dqf-forms/src/),
  then `node --env-file=.env.local scripts/upload-dqf-forms.mjs`. Re-run both after replacing any form inside a packet.
- 2026-12-01: TRUCK LOG GUIDE (Trae: "put it in a place in human resources so it can be printed with new hire"). Group `handout`
  ("New-hire handouts") on `/compliance/forms`, right under the packets, and a second button on Add employee. Slug
  `truck-log-guide` (2 pages): clock in by email to const.log.rp, L / @ lines, EOD, EOW with T=, pay week Thu-Wed, 7 back / 8
  forward rounding. Source docs/dqf-forms/src/truck-log-guide.html (+ rp-logo-llc-navy.png); print it to
  docs/dqf-forms/truck-log-guide.pdf with Chrome headless (`--no-pdf-header-footer --print-to-pdf`), then run the upload script.
  It is NOT inside the driver packets (those are DOT forms only).
- 2026-12-01: `/compliance/forms` has its own menu entry, **New Hire & Forms**, under Human Resources (lib/nav-items.ts), same
  access as DQF & Certs. The page title is "New hire packets and forms". The Forms button on the DQF home still goes there.
- 2026-12-01: COMPANY NEW HIRE PACKET (Trae sent the 22-page paper packet: "recreate this, jazz it up, fix anything that needs
  fixed, add it to rpintel"; the company is not all in the app yet, so the email-based procedures stay as they are). Group
  `company` at the TOP of `/compliance/forms`, and the first button on Add employee. `company-new-hire-packet` (24 pages since the I-9 / VA-4 add below) =
  cover + Start Here (clinic, PPE, paperwork to return, 24-hour clock, rounding, who to call), Employee Handbook (3 pages +
  acknowledgment), Workplace Drug Testing Policy (ack on page 2), Direct Deposit Authorization (RP's own form; the paper one
  was United Bank's), the IRS W-4 unchanged (5 pages), Your DOT Physical, Field Procedures (Construction, from Starsky's
  8/17/26 sheet), then the truck log guide. Each piece is also its own download: `employee-handbook`, `drug-testing-policy`,
  `direct-deposit`, `w4`, `dot-physical-guide`, `field-procedures`. Wording: docs/dqf-forms/src/new-hire/*.html (shared look
  packet.css; page headers / "Page x of y" are CSS page-margin boxes, so it needs a current Chrome). Build:
  `npx tsx scripts/build-new-hire-packet.mts`, then the upload script. Rebuild after the truck log guide changes. Every
  January replace src/new-hire/irs-fw4.pdf from irs.gov and the "(2026)" in the catalog title. Fixed from the paper: the
  rounding table's "7:23 - 7:37 = 6:30" (7:30), "Skidsteer # 3: 304" (#4), doubled acknowledgment pages, the unfinished
  conflict-of-interest sentence, "mess clothing" (mesh), spelling. The handbook names both truck log addresses (construction
  const.log.rp, everyone else rptrucklog). Same day, Trae: "Yes, add both" -> Virginia Form VA-4 (`va4`, 2 pages, src/new-hire/va-4.pdf from tax.virginia.gov) and
  USCIS Form I-9 (`i9`, 4 pages, src/new-hire/uscis-i-9.pdf; the packet carries only pages 1-2 via `first: 2` in the build
  script; edition expires 05/31/2027) sit after the W-4 as sections 6 and 7; DOT physical / field procedures / truck log are
  now 8 / 9 / 10. No WV or MD withholding form in the packet (the cover says to ask the office).


---

## CARD AUDIT (added 2026-11-06)

Expenses → Card audit (`/expenses/cards?card=TEC&month=2026-10[&show=review|unmatched]`). Reads the receipts crews
email in (`billing_inbox_documents`), NOT the `expenses` table (which barely gets used). Roles: owner/manager/office_staff
(`CARD_AUDIT_ROLES` in lib/card-audit.ts; the Settings dropdown value is office_staff, not office).
- lib/card-audit.ts: `parseCardSubject` ("648.77 TEC 26941 rebar", "8.47-TEC-A1 …", "Re: …" replies skipped), flags
  (duplicate, subject ≠ receipt total from `extracted.total`, no amount, refund, no job #, policy words like traffic
  ticket), `isLikelyDuplicate` (same person + same cents AND same reference, or ≤1 day apart, or same wording ≤45 days),
  by-person totals. Month = receipt date (`extracted.document_date`), else emailed date.
- Card codes come from Settings → Payment methods (TEC, HDP, LWS, CC, CASH, CHK).
- Statement tick-off: `billing_inbox_documents.card_matched_at/_by` (no FK on _by: a 2nd FK to profiles breaks the
  `profiles(...)` embed on the receipt page; migration `card_audit_matching.sql`, APPLIED
  2026-11-06). Action app/(app)/expenses/cards/actions.ts. CSV: GET /api/expenses/card-audit-csv?card&month.

---

## SUMP / UDC / SPILL BUCKET TESTS (added 2026-11-10)

Fillable onsite integrity-test report; the site's state picks the agency form the PDF prints on.
- Route `/construction/surveys/tests` (+ `/[id]`), under the Field Surveys prefix so construction techs and the
  field_surveyor role can use it (same `requireFieldSurveys` guard; field_surveyor sees only its own tests).
  Entry points: Field Surveys header button, Construction hub tile, mobile home.
- Migration `supabase/migrations/con_containment_tests.sql` (APPLIED 2026-11-10 via Supabase MCP): `con_containment_tests`
  (header: state MD|VA|WV, facility/owner/tester, cert #, method/equipment/reason, VA `sump_test_kind` full|low_level,
  signature PNG data URL, next_due, status draft|complete|sent, pdf_path, pdf_document_id, sent_to/at) and
  `con_containment_test_items` (one per bucket/sump: kind spill_bucket|stage1_bucket|udc|stp|tank_top|transition|vent_riser|other,
  readings as text so units ride along, VA visual/debris/riser/drain/interstice, WV sensor_restored, VA low-level sensor rows).
- State: `detectState()` in lib/containment-test.ts (con_sites.state → address text → ZIP prefix); override on the form.
- PDF: lib/containment-test-pdf.tsx re-creates each official form's rows/labels/column counts:
  MD = MDE "Maryland Catchment Basin and Containment Sump Test Report" (Mar 2017; 3 items/page; MDIC cert block);
  VA = DEQ "Triennial UST Spill Bucket Integrity Testing" (5/page) + "Triennial UST Containment Sump / UDC Integrity
  Testing" (6/page, full-height or low-liquid-level page) (3/2023); WV = WVDEP "Spill and Overfill Testing Report Form"
  §C (rev 8/5/2019, 7/page) + "Miscellaneous Testing Report Form" §C sumps/UDC (7/page). Official blanks:
  iCloud RP - Rappahannock Petroleum/Operations/RPS Project Quote Docs/ (Hydro Test Form DEQ-VA / DEP-WV) and the agency sites.
- Finish (`finishTest`): required-field check per state → render → upload `construction-docs/<company>/containment-tests/<id>/`
  → con_documents (closeout / testing_form) when a job is linked → status complete → Resend email with the PDF
  (`sendDocumentEmail` in lib/email.ts) to the addresses in the finish box (default econstruction.rp@gmail.com — test
  reports carry no pricing) → status sent. Reopen + re-finish replaces the filed PDF. GET
  /api/construction/surveys/tests/[id]/pdf renders live; `?saved=1` serves the filed copy.

---

STATE FACILITY ID ON THE HYDRO FORM (Trae, 12/10/26: "is there a state facility ID# for Virginia sites and why aren't they
pulling up"). The form used to copy the facility ID only from an earlier test at the same site, so almost every VA site
started blank. Now `con_sites.state_facility_id` + `con_sites.county` (migration con_sites_state_facility_id.sql, APPLIED
2026-12-10) hold the state's UST facility ID (VA DEQ tank facility ID, MDE facility ID, WVDEP facility ID; no state prefix).
Loaded 2026-12-10 for 459 of 484 VA, 231 of 269 MD and 26 of 34 WV sites from VA DEQ's daily "Registered Petroleum Tank
Facilities" layer (gisdata.deq.virginia.gov EDMA/MapServer/102) and EPA's UST Finder, matched by house number + street + city
or ZIP (or brand + store number in the facility name + city). lib/facility-id.ts: a new test takes the earlier test's ID,
else the site's, else a live lookup by address (`siteFacility`, saved on the site by `createTest`; RP Assist's
hydro_test_lookup reads only); a facility ID typed on a test is kept on a site that had none (`rememberSiteFacility`); the
site edit form has "State facility ID #" and "County". The lookup never takes a match in another town (same street names
repeat across a state). Test: tests/facility-id.test.ts.

HYDRO FORM: EVERY BOX REQUIRED, MILITARY TIME, STORE PHONE (Trae, 12/10/26: "I want the questions on the hydro test form to be
required so nothing gets missed" — Chevy used RP Assist on SU-597 and UDC 7/8 went out with its sensor question blank; "RP
uses military time only"; "its not putting the sites phone number").
- Finish (`missingForFinish` in lib/containment-test.ts) now needs EVERY box the state's form prints: `missingForHeader` (MD:
  facility ID, owner name / address / city / state / zip / phone, weather, temperature, tester, MDIC cert; RPS form: facility
  ID, contact phone (only once a contact is filled in), tester, method (+ Other), test equipment, precision, reason (+ Other)) and `missingForItem` per
  bucket / sump (RPS form: material, debris removed, visual, depth, penetration height (sumps), wait; MD: product (not UDCs),
  single / double wall, when a failure was reported; both: the readings, times, level change, pass / fail; RPS form sumps:
  sensors put back yes / no / N/A). A text box that truly does not apply takes N/A. The test page opens the header box while
  any of it is missing and each item card lists its own gaps ("Needed before Finish"). New sumps start with the sensor answer
  BLANK (it used to be pre-ticked yes on the page). RP Assist's "needed" is the same list; `form_asks` is only the date check.
- Times: `parseMilitary` (1:05 PM / 1305 / 930 -> 13:05 / 09:30; "1:00" with no AM / PM = 01:00; anything else is refused,
  never guessed) runs in `saveTestItem` and RP Assist's `cleanItems`; the card's Now button fills 24-hour Eastern time and a
  typed time is turned to HH:MM when the box is left; both PDFs print through `printTime`; Finish refuses a time that is not
  HH:MM. RP Assist's clock (prompt.ts `pageNote`) is 24-hour and its rules say military time only, everywhere.
- Store phone: `con_sites.phone` (migration con_sites_phone.sql, APPLIED 2026-12-10; 426 of 815 sites loaded from
  ~/rps-contacts/ref/sei.json, Trae's site contact cards and con_directory_sites) is the STORE'S number, reference only, on the
  site edit form. It is NOT printed: the Phone beside Facility Contact is the CONTACT'S phone (Trae, 12/10/26: "its for the
  facilty contact"). A facility ID, contact or contact phone typed on a test goes onto the site (where it had none) ONLY when
  the person can write Construction (`canWriteConstruction`); a tech's typing stays on the report. A look-up by an address the
  tech typed (not the site's own) is never saved on the site. Tests: tests/containment-test.test.ts.
- FACILITY CONTACT MAY STAY BLANK (Trae, 12/10/26: "anything outside of these two customers will have to be figured out by me
  so the technicians have to be able to leave this blank"). `con_sites.facility_contact` + `con_sites.facility_contact_phone`
  (migrations con_sites_facility_contact.sql, con_sites_facility_contact_phone.sql, APPLIED 2026-12-10): every Sunoco site in
  MD / DC / VA = "John Muro" (484) 576-9449 (Sunoco 780 Maintenance Supervisor, john.muro@sunoco.com; 143 sites), every
  7-Eleven / Speedway site = "David Arnette" (757) 506-9329 (PG Region Gas & Environmental Compliance Manager,
  david.arnette@7-11.com; 438 sites). NAME ONLY, no "(Sunoco)" / "(7-Eleven)" after it (Trae). Both are in Trae's contacts.
  Every other customer is blank until Trae has a name. A new test (page and RP Assist) takes the SITE'S contact and that
  contact's phone when the site has one, else the earlier test's (`contactFor` in lib/facility-id.ts). Site edit form:
  "Facility contact" and "Facility contact phone". Not in `missingForHeader`; the phone is needed only once a contact is typed.
- Equipment default (Trae, 12/10/26): a new RPS-form (non-Maryland) test starts with Test equipment "HYDRO/Tape Measure" and
  precision 1/16" (`RPS_TEST_EQUIPMENT` / `RPS_EQUIPMENT_PRECISION`) unless the tester wrote something else on an earlier test.

---

## PHOTO-FIRST RECEIPTS (added 2026-11-11)

Expenses → New starts with the receipt photo. `/api/expenses/scan` reads it with Claude (`lib/receipt-scan.ts`
readReceipt, model RECEIPT_SCAN_MODEL → BILLING_EXTRACT_MODEL → claude-sonnet-5, fallback claude-sonnet-4-6) and
`buildSuggestions` pre-fills the form. Nothing saves until the person submits; every field stays editable and
auto-filled ones carry a violet "auto" tag (hover = why) that drops off when edited.
- Charge-to order: job/store # printed or handwritten on the receipt → job they're clocked into
  (`time_clock_entries.con_job_id` / `.store_number`, picked on /shop/clock) → fuel = their truck
  (`assets.assigned_profile_id`) → today's daily update naming them → their last expense (≤3 days).
- Cards: every tech has their own TEC card, so the last 4 identify code + holder. `expense_cards` (last4 →
  payment_method_code, holder_profile_id/holder_label, source learned|backfill|manual, conflict_note).
  Learned on save (`learnCardFromExpense`, fills gaps only, never overwrites a manual row) and backfilled from TEC
  receipts in the Construction Receipts inbox (`backfillCardsFromInbox`: last 4 from extracted text or a small
  Claude read cached into `billing_inbox_documents.extracted.card`; holder = top sender if ≥70% of that number's
  receipts or a uniquely matching printed cardholder name, else left blank for a person). Edit on Settings →
  Payment Methods ("Cards" + "Learn from past receipts" button; 40 photo reads per click).
  CLI: `npx tsx --env-file=.env.local scripts/receipt-cards-backfill.mts [maxReads]` (needs ANTHROPIC_API_KEY for reads).
- expenses gained card_last4, ai_extracted (what was read), ai_filled (fields still auto at submit).
- Migration `supabase/migrations/receipt_scan.sql` (APPLIED 2026-11-11 via Supabase MCP).

---

## PRE-TRIP INSPECTION FORM (added 2026-11-13)

Forms -> Pre-Trip Inspection: the paper "Rappahannock Petroleum Vehicle / Trailer Pre trip inspection (Non CDL)" sheets
(docs/reference/Vehicle_Pre_trip_inspection_Non_CDL.pdf), filled on the phone.
- Routes `/forms/pre-trip` (list + New vehicle / New trailer) and `/forms/pre-trip/[id]` (the sheet). Same
  `requireFieldSurveys` guard as the rest of Forms; techs see their own, construction office roles see everyone's.
- Checklists (25 vehicle lines, 16 trailer lines) and finish rules live in lib/pretrip.ts. Each line is OK / Remark / N/A.
  Finish needs the number, date, checked-by, every line marked, and Remarks text when any line is marked Remark.
- Table `pretrip_inspections` (migration supabase/migrations/pretrip_inspections.sql): kind vehicle|trailer, unit_number
  (asset_id set when it matches assets.unit_number), equipment (trailer), results jsonb {line key: ok|remark|na},
  remarks, signature PNG data URL (optional), status draft|complete, emailed_to/at.
- PDF: lib/pretrip-pdf.tsx prints the paper layout (yellow number bar, OK / Remark / N/A boxes, Remarks, Date / Checked by).
  GET /forms/pre-trip/[id]/pdf draws it live from the row (`?download=1` to save). Nothing is stored in a bucket.
- Email: the finished screen has an "Email PDF" box (`emailInspection`, Resend). No default address; nothing sends
  unless someone types one.

---

## ACCIDENT REPORT FORM (added 2026-11-13)

Forms -> Accident Report: replaces the Smartsheet "RPS Work Vehicle Accident Report" form (sheet 6208378130196356, last
used Aug 2024). Same questions, plus injuries, witnesses, the other driver's phone / vehicle / insurer, and photos.
- Routes `/forms/accident` (list + New accident report) and `/forms/accident/[id]` (the report). Same
  `requireFieldSurveys` guard as the rest of Forms; techs see the reports they filed, construction office roles see all.
- ONE question list drives everything: `ACCIDENT_SECTIONS` in lib/accident.ts (label, type, required, `showIf` = only
  asked when that Yes/No is Yes). The form, the save action, the finish check and the PDF all read it, and every
  question key is a column on `accident_reports`. To add a question: add the column, then the entry in that list.
- Submit needs every required answer (follow-ups only when their Yes/No is Yes) and the employee signature. Answering
  No clears what was typed under it. A submitted report can only be reopened by the construction office roles.
- Table `accident_reports` (migration supabase/migrations/accident_reports.sql, APPLIED 2026-11-13 via Supabase MCP): service-role only (RLS on, no policies)
  because it holds other drivers' license and insurance numbers. `photos` jsonb lists files in the private
  `construction-docs` bucket under <company>/accident-reports/<id>/ (shrunk in the browser, re-encoded to JPEG with EXIF
  stripped on the server, max 24). Thumbnails: GET /forms/accident/[id]/photo/[n] (signed redirect).
- PDF: lib/accident-pdf.tsx (sections as label / answer boxes, signature, photos four to a page).
  GET /forms/accident/[id]/pdf draws it live (`?download=1` to save).
- Email (Trae, 2026-11-13): submitting emails the PDF automatically to `ACCIDENT_NOTIFY` in lib/accident.ts
  (rpscentral@gmail.com, sdodson.rp@gmail.com) via Resend; a re-submit after a reopen sends again marked "(updated)".
  A failed email never blocks the submit: `emailed_at` stays empty and the submitted screen says in red that it did not
  go, with the "Email PDF" box pre-filled with the list. The same box sends it to anyone else (insurance agent).

---

## TWIST-LOK SURVEY + DROPTUBE INSTALLATION FORMS (added 2026-11-30)

Two paper sheets Trae sent as scans, rebuilt as Forms in the app's navy and gold. Originals: docs/reference/
PCI_Twist-Lok_Pre-Installation_Survey.pdf and RPS_Droptube_Installation_Procedure.pdf (the scan repeated the
Instructions / Step 1 page three times; the copy kept has it once).
- DRAWINGS ARE REDRAWN, NOT SCANNED: lib/form-diagram.ts holds each picture as a flat list of shapes with named colors
  (navy outline, gold measurement arrows with the letter in a gold dot). components/forms/diagram.tsx draws it on screen
  with the theme variables (follows dark mode; the measurement being typed goes bold, the others fade);
  lib/form-diagram-pdf.tsx draws the same list in the PDF. A new form drawing goes there, not in an image file.
- Shared pieces: components/forms/form-bits.tsx (`inp`, `box`, `DimDot`, `FormSignature`, `StartOnSite`),
  app/(app)/forms/site-search.ts (`findFormSites`, the Site # search for any form) and lib/form-sites.ts (`siteByNumber`).
  The email box is `PretripEmail` from the pre-trip form.
- **Twist-Lok Survey** (`/forms/twist-lok`, `/forms/twist-lok/[id]`): Petroleum Containment, Inc. "Twist-Lok Retrofit Kit
  Pre-Installation Survey" (REV 02-19). ONE SURVEY PER SUMP; "Add another sump at this site" copies the store, sump type
  and contact block. lib/twistlok.ts: `DIMS` (A manhole opening I.D., B cover to top of riser, C cover to top of canopy,
  D / E sump opening I.D. at two positions), `inches()` (36, 36.5, 36 1/2), `dimWarnings` (A under 36", C not larger than
  B, D and E more than 1/2" apart; warnings never block), `missingForFinish` (all five, survey by, store, sump id, sump
  type, contact name + phone, signature). The contact block starts as the tech's name / email over the office address,
  then follows that person's last survey. PDF lib/twistlok-pdf.tsx: one page in the paper's order. PCI takes it by FAX
  with the purchase order ((904) 358-1702, printed on the PDF and the finished screen); there is no PCI email on file.
- **Droptube Installation** (`/forms/droptube`, `/forms/droptube/[id]`): the "Droptube Installation Procedure" (June 2023).
  ONE PER TANK. lib/droptube.ts: `STEPS` (the five steps, RPS's own wording), `CHECKS` (step 5's three checks, all must be
  ticked), `PHOTO_SLOTS` (the five required photos; the paper's sixth, "picture of the completed results sheet", is the
  form itself and is not asked for), `ullageGallons` (max gallons x .93 rounded DOWN, as the paper's 12,044 -> 11,200
  example; the tech can type over it), `OPW_FIELDS` / `opwCalc` (optional OPW 71SO complete shut-off worksheet from the
  packet's last page: X = B - D + 1.5", shut-off % = X capacity / Y capacity, flagged above 95%). Photos: up to 4 per
  slot in `construction-docs/<company>/droptube-installs/<id>/`, listed in `photos` jsonb [{slot, path}], thumbnails at
  GET /forms/droptube/[id]/photo/[n]. PDF lib/droptube-pdf.tsx: results page (+ OPW worksheet when filled), then the
  photos two to a page under the procedure's caption. No signature on this one (the paper has none).
  WORKED OUT FOR THE TECH (Trae, 12/3/26: "I want the math to automatically figure once you put figure in"): besides the
  93% gallons, the form shows 95% of the tank (`maxShutoffGallons`), Step 3's marks from A and B (`cutMarks`: A - B,
  A - 3-1/2", B - 3-1/2", to the nearest 1/8 via `inFrac`; the first two also print on the PDF) and the OPW worksheet's
  100% capacity follows Step 2's total gallons once the worksheet is in use. Tank / grade and Model are DROP-DOWNS
  (`TANKS`, `GRADES`, `MODELS` in lib/droptube.ts, each with "Other (type it in)"); still stored as text in `tank_label`
  ("Tank 2 PUL", `splitTankLabel` reads it back) and `model`. Picking a model sets the brand. New model = add it to `MODELS`.
- **TANK CHARTS** (Trae, 12/3/26: "look up tank charts based on max gallons and diameter by uploading all the tank charts I can
  find ... put the total gallons [in the droptube form] and pull up any tank charts that match that exact gallons; more than
  one, display a list"). `/forms/tank-charts` (Forms tile, link on the droptube list) = the library: search by max gallons
  (EXACT) and / or diameter, upload box (many PDFs / pictures at once; file goes straight to storage through a signed upload,
  `construction-docs/<company>/tank-charts/<uuid>/`), "Type a chart in by hand". `/forms/tank-charts/[id]` = one chart: size,
  what it reads at 93% and 95%, the table (one mark per line, editable / pasteable), Open the chart file, Read the chart.
  Table `tank_charts` (migration tank_charts.sql, APPLIED 2026-12-03 via Supabase MCP; service-role only): ONE ROW PER CHART
  (tank size); a chart book makes several rows sharing `file_path`. `points` jsonb = [[inches, gallons], ...].
  Reader: lib/tank-chart-read.ts (`readTankChart`; model TANK_CHART_MODEL -> claude-opus-5-5, streamed, JSON-schema output,
  at most 12 charts per file), called by POST /forms/tank-charts/[id]/read (maxDuration 300; one read at a time per chart;
  never overwrites a table a person typed, `read_status = manual`). It copies printed rows only; the page tells people to
  check a few lines, and `chartProblems` flags a table that does not fit the tank. Rules: lib/tank-charts.ts
  (`parseChartTable`, `inchesAt` = the line whose gallons are CLOSEST to the 93% gallons, as Step 2 says).
  On the droptube form: `findTankCharts(total, ullage)` runs half a second after the gallons stop changing. One match = that
  chart and B fills in from it (typed B always wins; a mismatch offers "Use <chart's inches>"); several = a list with
  "Use this chart"; none = a link to the library. The chart used is saved in `droptube_installs.tank_chart_id`.
  Bulk loads: charts put in storage + `tank_charts` rows directly (read_status unread) are read by
  GET /api/forms/tank-charts/read-pending?limit=N (Vault token or CRON_SECRET; public path in proxy.ts; lib/tank-chart-store.ts
  `readChartRow` is the one read routine). 12/3/26: the charts found in Dropbox (list in
  ~/Documents/Claude/Tank Charts Found/_index.md) were loaded this way with a temporary pg_cron job.
  ACTUAL vs NOMINAL: `capacity_gallons` = the chart's last line (11,904), `nominal_gallons` = the heading's size (12,000). Both
  searches match either; the droptube form says when the gallons typed are the nominal size and offers the actual.
  SITES THAT USE A CHART (Trae, 12/3/26: "anytime a drop tube is done we are going to upload the tank chart - I want a way
  to connect it to the site numbers that use that chart"). Table `tank_chart_sites` (migration tank_chart_sites.sql, APPLIED
  2026-12-03 via Supabase MCP; service-role only): many to many, one row per chart + site + tank (`tank_label` "Tank 2 PUL",
  blank = the site in general), `site_key` = con_site_key(site_number) GENERATED, `source` manual|droptube|upload,
  `droptube_install_id`. The migration linked every droptube already saved with a chart. Rules: lib/tank-charts.ts (`siteKey`
  = the same spelling as con_site_key, `pickChart`, `linkedSitesText`); server side lib/tank-chart-sites.ts (`linkChartToSite`
  never doubles a link and gives a tank name to a link that had none; `syncInstallChartLink`).
  - Chart page: "Sites that use this chart" box (`ChartSites` in components/forms/tank-charts.tsx): site search, Tank / Grade
    drop-downs, Add site, an X to take one off (`addChartSite` / `removeChartSite`). Removing takes only the link.
  - Library: a Site number search box (`?site=`; whole number first, part of a number finds every site that has it) and a
    "Sites:" line on each chart row. Site Lookup (/construction/sites) shows "N tank charts ->" on a site with links.
  - Droptube form: `findSiteCharts(site, ullage)` runs half a second after the store number stops changing; the site's charts
    are listed FIRST (tagged "This site · Tank 2 PUL"), then the gallons matches. Used without a tap: the site chart linked for
    THIS tank whose gallons equal what was typed, else the only gallons match. Picking a site chart of other gallons puts that
    chart's gallons in Step 2. Every Save / Finish links the chosen chart to the form's site + tank (`syncInstallChartLink`
    first takes back what that same installation linked before, so a wrong pick does not stay); deleting a draft takes its link back.
  - "Upload tank chart" box in Step 2 (`ChartUploadForTank`): one PDF or picture, saved to the library tied to the form's site
    and tank (`addChartFile(path, name, { site, tankLabel })`, source upload), then read; the form then uses it.
    Not tried end to end: the demo turns uploads off, so the upload box was only checked up to the demo's refusal.
  - IMPORTED LINKS (Trae, 12/3/26: "go thru econstruction sent and drop box and any reference to a site number with a tank
    chart I would like that link or relationship recorded"): source `import` + `note` (where it was found; migration
    tank_chart_sites_import.sql, APPLIED 2026-12-03). Loaded 2,621 links, 635 sites, 157 charts: the site-numbered Dropbox folders
    (1-Master Schedule/Tank charts/Tank Charts 7-Eleven|Sheetz|Wawa/<site>, Field Support/TANK CHARTS/<site>, job folders),
    7-Eleven's chart-number replies in the Email Back Up printouts (e.g. 32311 T4 RUL = 336), econstruction.rp Sent mail
    (2017-2026) and the Sheetz Site Tank Chart Codes.xlsx (2,404 Sheetz tank links; code "12000 2" = Sheetz 12K-2). 23 charts
    that were only in those emails were added to the library (notes say "Added 12/3/26 from ..."), unread. Matching was by file
    contents (MD5) against ~/Documents/Claude/Tank Charts Found. Site spelling follows con_sites where the site exists.
    Not linked: Sheetz code 12K-7 (49 tanks; that chart is not in the library), 28505 (chart #14A is an .xls), Rockingham
    Broadway (no site number), 45967 (both copies of its chart file are damaged).
    12/4/26 additions (Trae: "if you see any site numbers that have any of these tank charts ... connect it"): store numbers
    PRINTED ON the charts (7-Eleven chart 015 = STORE # 32493; chart 055 = 32447, 32472, 32482 MUL & PUL; Highland chart 121 =
    27004, 30484, 32149), and the Sunoco tank lists in ~/Documents/Claude/Claude - RPS Support Documents/Tank Charts ("MACS COCO",
    "MACS CODO", "Tank Data" sheets: every Sunoco location's tanks with the chart volume, which is how the "Sunoco ####" charts are
    named). Those list sites by ADDRESS, so they were matched by house number + street + state to con_sites (138 sites), then to
    the 7-Eleven directory, and in VA/MD/WV/DC otherwise named SU-<house number> (52 sites not in RP Intelligence yet; skipped when
    that SU number already belongs to another address). Out-of-area Sunoco locations (TX, PA, NY ...) were not linked. 709 links.
    CHART READER OUT OF CREDIT (12/4/26): every read failed "The chart reader is out of credit" (the Anthropic account). pg_cron
    job `tank-chart-read-pending` (every 3 min, 4 charts) is PAUSED (cron.alter_job(23, active := false)); credit was added 12/7/26
    but the job was left paused on purpose (469 unread, Opus reads; ask Trae before turning it on). Unschedule it once `left`
    reaches 0. Since 12/8/26 a chart refused for credit goes back to `unread` instead of `failed` (see CLAUDE CREDIT OUTAGE).
  TYPO LINES (12/9/26): `outOfOrder` (lib/tank-charts.ts) = a line out of order with 2+ of its 4 nearest lines; `inchesAt`
  never answers with one and the chart page lists them (Sheetz's own sheets have several, e.g. 27" = 132 gal). The reader
  drops lines that print 0 past the full mark (`dropTopZeros`). Charts made from spreadsheet cells hold the exact cell
  values (note "Table taken straight from the workbook cells"); the 12/3 load is listed in ~/Documents/Claude/Tank Charts Found.
  Not done: the chart is not printed on the droptube PDF; no bulk delete; a read file over 12 charts has to be split.
  SHOW THE REAL CHART (Trae, 12/17/26: "when I look at this tank chart it looks like an email with typed info. I would like to
  include the actual pdf's or an excel spreadsheet or something that looks like a tank chart for these guys to use"). The chart
  page now leads with "The tank chart": the file itself in a frame on a computer (`/forms/tank-charts/[id]/chart`) and buttons
  Open the tank chart / Printable chart sheet / Download. The old typed table moved into a folded "The numbers behind the chart"
  box at the bottom (opens by itself when there is no table, a failed read or `chartProblems`).
  - `/chart` cuts a PDF down to THIS chart's pages with pdf-lib (`chartPages` in lib/tank-charts.ts: from `page` to the page before
    the next chart that starts later in the same file, at most 6), so a chart book or an email with the chart on page 9 opens on
    the chart. A picture goes to its signed URL; a PDF pdf-lib cannot open goes to the signed URL with #page=.
  - `/sheet` = lib/tank-chart-sheet-pdf.tsx: a manufacturer-style chart from `points` (six INCHES | GALLONS column pairs, inches in
    sixteenths via `inchFraction`, 93% line yellow, 95% red, out-of-order lines gray, source file in the footer). ?download=1 saves.
  - `tank_charts.file_is_chart` (migration tank_chart_file_is_chart.sql, APPLIED 2026-12-17): false = the file is a printed email
    whose chart was flattened into typed text; the page and `/chart` then show the sheet instead. Checkbox "The file is not a
    picture of the chart" in the numbers box (`saveChart`). Set false 12/17/26 on the 6 rows from RE_ 32311 tank charts.pdf (3),
    RUL Tank Chart for Bealton.pdf, 27004 tank charts.pdf and 32909 TANK CHART PUL 10K.pdf. 41812 Tank 2 PUL was moved from the
    32311 email row to Trae's 12/17 upload "20k Xerxes 8k compartment PUL.pdf".
  - The droptube form's "Open chart" goes to `/chart`. Route auth: app/(app)/forms/tank-charts/chart-access.ts. Tests: tests/tank-chart-view.test.ts.
  - Not done: the library has many copies of the same chart (11 rows for the Xerxes 8,000 #335 / 7,901 gal); no merge yet.
- Tables `twistlok_surveys`, `droptube_installs` (migration supabase/migrations/twistlok_droptube_forms.sql, APPLIED
  2026-11-30 via Supabase MCP), service-role only like the other Forms tables. Measurements are text so "36 1/2" stays as typed.
- Same access as the rest of Forms (`requireFieldSurveys`; techs see their own, construction office roles see all).
  Email: the finished screen's box, no default address, nothing sends unless someone types one.
- Not done: neither PDF is filed on a job's Documents; the OPW worksheet has no drawing (OPW's own figure was not redrawn).

---

## SITE FILE + 7-ELEVEN TITAN (added 2026-12-17)

Trae, 12/17/26: scrape 7-Eleven's site system (Titan / S.E.E.D.S., 7-eleven.mytitan.net) into RP Intel; "starting with facility
info, ATG details, and as built drawings and close out packages and facility photos" + "add a section or add fields in the site
file in rpintel to hold everthing".
- SITE FILE page `/construction/sites/<site number>` (requireConstruction): facility (Titan + con_sites), tanks (in use first,
  removed folded; "Find chart" -> /forms/tank-charts?gallons&diameter), ATG, release detection, 7-Eleven contacts, as-built
  drawings, close-out packages, facility photos (newest 60, `?photos=all`), and "Everything Titan has" (`titanFields` over `raw`).
  Files open through GET /construction/sites/<site>/file/<id> (10-min signed link, `?thumb=1`, `?download=1`). Reached from Site
  Lookup (site number / "Site file →"; "· Titan" when con_site_titan has the store) and the Edit Site page.
- Tables (migration site_titan.sql, APPLIED 2026-12-17 via Supabase MCP; service role only): `con_site_titan` (one row per Titan
  facility: facility / tanks / atg / release_detection / contacts cleaned by `cleanTitanRecord` in lib/site-titan.ts, plus `raw` =
  Titan's whole answer) and `con_site_files` (kind as_built|closeout|photo|other, source titan|upload, external_id = Titan E-File
  id, ":n" for an attachment taken out of an .msg email; files in construction-docs under <company>/site-files/<SITE>/, pictures
  shrunk to 2000 px with a 480 px `thumb_path`). Both key on `site_key` = con_site_key(site_number).
- NOTHING REFRESHES BY ITSELF: Titan has no key for the app. Everything is pulled with Trae's own Titan sign-in (cookie copied from
  Safari into a mode-600 file, never printed). Tools in ~/rps-titan (outside git): titan_charts.py (Tank Charts E-Files),
  unpack_msg.py + prep.py (charts out of emails, TIF -> PDF), titan_profiles.py (facility profile per store -> profiles.json),
  titan_efiles.py (E-File lists for the three folders), titan_sitefiles.py (copy one file at a time: download, open .msg,
  shrink, upload, add the row; restart-safe; the Mac Studio had only 10 GB free). Load the profiles with
  `npx tsx --env-file=.env.local scripts/import-titan-sites.mts <profiles.json> [--apply]` (fills only BLANK con_sites
  facility ID / store phone / county; a facility ID that differs is only reported).
- Titan API notes: EdgeApi (cookie): POST EFiles?FacilityId=N body [] = the file list; GET Common/Facilities = store -> facility id;
  a file = GET /<RenderEFileUrl> -> signed S3 link (some come gzip'd). Gateway api-gateway.titan-cloud-prod-01.mytitan.net
  /facility/facilityProfile/{tankInfo,facilityinfo,atg,rd,vr}?FacilityId&ClientId=386 with header "Authorization: TitanUser <token
  from cookie AUTH_TOKEN_TITAN-CLOUD-PROD-01>". Closed to Trae's login (403): company-wide E-Files, Important Dates (test due
  dates), permits, site notes, CP readings, alarms, tank levels. Trae 12/17/26: "we dont need to widen".
- 12/17/26 load: 734 facilities (1,766 tanks in use, 696 ATGs); 70 con_sites rows got a blank facility ID (38), store phone (31)
  or county (55). Facility IDs that differ from ours (left as ours): 33714, 34517, 41146, 45975. Charts: 497 new tank_charts rows
  (notes "Added 12/17/26 from 7-Eleven Titan"), 1,006 tank_chart_sites links (source import, note "Titan E-Files: ..."). Files: 565
  as-builts, 3,627 close-out files, 62,555 photos listed; copied by titan_sitefiles.py (finished 12/17/26: 68,160 rows, 52.9 GB: 618 as-built, 5,230 close-out, 62,312 photo;
  an .msg email becomes one row per attachment). 50 of the 51 first-run failures were re-run after a fix (null bytes in attachment
  names, emails whose text would not decode); left out: 35956 "RE 35956 Spill Bucket Project close out_120114.msg" (empty email).
- TITAN CHARTS READ (Trae, 12/17/26: "read them so they work - but I believe you already have some of them - verify the total
  diameter vs the total gallons first"; "ZCL is xerxes"). 628 Titan rows now: 602 read, 26 failed, none unread. Order of work:
  (1) COPIED, NOT READ (157): the file's size (from its name, else Titan's tank list for the store) matched charts already in the
  library on exact gallons + diameter (±0.5", ±1" when the size came from Titan) and the same maker family (Xerxes incl. ZCL /
  Containment Solutions / Owens Corning; steel by size only), and every such library chart agreed within max(10 gal, 0.2%) at each
  6"; the note says "Table copied 12/17/26 from the chart ... Not read from this file." (2) The rest read by Opus through the temporary
  pg_cron job `tank-chart-read-titan` (UNSCHEDULED 12/17/26; helper function public.tank_chart_read_call() left in place, unused).
  346 reads, about $77 (ai_usage tank_chart). (3) "34747_21 Tank Charts.pdf" held 4 Modern Welding charts at 1/8" and timed out
  in one read (stuck `reading`): split into one PDF per tank (UL 6A / Sup 6B / Diesel 7A / K-1 7B, notes name the original), all 4
  read and match Titan exactly. (4) PARTIAL FILES: 30 Titan files hold only the first page of a chart (e.g. Speedway "page 1 of 6",
  0 to 53 7/8 in), which the reader turned into a small "tank" (capacity = last line). Each was completed from a library chart whose
  lines match the file's line for line over the part it has (and whose total matches Titan's tank list where the store has one);
  note "Table completed 12/17/26: this file holds only the first part ...". One with no match (TANK CHART_169649, Speedway 3,000 gal
  chart 750) is `failed` with a note. Also failed: two acquisition charts the file itself calls DUMMY (35929 Tank 01, 35904 Tank 03),
  the Chimney Hill file (route card + SafeFill delivery sheet), and 22 files with no chart in them (BIRs, ATG printouts, W-9, lease).
  Check results: 283 read charts fit a tank Titan lists at the store, 127 are at stores with no Titan tank list, 35 fit no tank Titan
  lists now (mostly removed tanks: 550-gal kerosene, 34068 "REMOVED 4-2008", seller/acquisition charts at 359xx / 36463 / 36467, 32331,
  26860, 40056 Containment Solutions RUL). TANK NUMBERS (Trae, 12/17/26: "tank 1 RUL is always larger"): the E-File names and
  Titan's tank list often number tanks differently. Settle it in this order: the store's ATG setup, then Tank 1 RUL = the larger
  tank (a regular split over two manifolded tanks is the exception), then grade + gallons; never the number alone. The ATG setup
  is in Titan's "ATG Close Out" close-outs (about 81 stores, mostly the 2024 TLS-450 Plus upgrades): photos of Setup > Tank Chart >
  Charts (tank, product, full volume, diameter) and the printed setup tape (`pdfimages`, enlarge, read). Checked 12/17/26: 45988,
  46000 and 46098 ATGs agree with the FILE NAMES (Titan's numbers are off there); 45976 has no ATG file and the rule says Titan is
  right, so its links were relabeled (Tank 1 RUL 12,032, Tank 3 KER 7,896), as was 40035 (Xerxes 20K = Tank 1 RUL, 12K = Tank 2A PUL).
  45992 was NOT remodeled (tanks from 11/2001; ATG set up 6/5/24 with 126 in tanks of 20,150 / 12,180 / 10,513 gal = its "All
  Tanks" charts): its "T3 DSL 10000" Containment Solutions chart is the wrong chart (chart notes say so; link not removed yet).
  REMODELS: Titan keeps removed tanks (in_use false, removed date). 173 links at 92 stores fit ONLY a removed tank (e.g. 46108,
  re-tanked 3/2025, all 8 links are the old tanks; 43 of the stores list no in-use tank yet). List with link ids:
  ~/Documents/Claude/Tank Charts Found/Charts linked to removed tanks 2026-12-17.csv. Removing them waits for Trae's OK.
  Titan's own list has typos: 40056 Tank 5B DSL 11,094 is a Xerxes 12K DW 10 ft compartment (11,904; 5A + 5B = a 20K split).
  20966 = ZCL P100 sizes vs Titan's older Xerxes numbers. 45992's "T3 DSL 10000" (Containment Solutions 9,695 gal, 8 ft) fits no
  tank there; its "All Tanks" file matches Titan exactly. 12 read charts have a typo line (flagged, skipped).
  MULTI-CHART FILES: the read adds a row per extra chart but the site link stays on the first row only. 12/17/26: 72 links added
  (54 charts) where the extra chart's gallons equal an in-use tank on that store's Titan list, labeled "Tank <n> <grade>" from Titan,
  note "... (linked 12/17/26)". 73 extra charts were left unlinked (their size is not on the store's list: chart books, old tanks).
  A partial chart reads as a small tank and `chartProblems` cannot see it (its diameter is its last line): if a future load has
  "page 1 of", "partial" or a last line far under the store's tank, complete it the same way or mark it failed.
- Not done: the 7-Eleven contacts are not in Trae's phone contacts; no upload button on the site file yet (source 'upload' is ready);
  techs cannot open the site file (Construction readers only).

---

## OPW WARRANTY REGISTRATION FORM (added 2026-12-08)

Trae sent a filled-in scan of OPW's FlexWorks "Warranty Registration" (WRF-0001, issued 01-31-11; Global 11012): "I need this
form added into rpintel - the pdf needs to print out like this form."
- THE PDF IS OPW'S OWN SHEET, NOT A REDRAW. The clean blank came from Dropbox (Construction Department/.../CLOSEOUT - Working/
  FlexWorks_Warranty_Registration_Form_1-31-11_WRF-0001.pdf), kept as docs/reference/OPW_FlexWorks_Warranty_Registration_WRF-0001.pdf
  and inlined in lib/opw-warranty-blank.ts. lib/opw-warranty-pdf.ts (pdf-lib, like the Maryland test form) types the entries on
  the blank's lines, ticks the boxes the blank already prints, and places the signature. Positions (`LINES`, `YES_NO`, `BOXES`,
  `TFA`) are PDF points measured off the blank with PyMuPDF; a new OPW edition means measuring again. Only page 1 is kept
  (page 2 is the fold-and-mail back).
- Routes `/forms/opw-warranty` (list + start on a site) and `/forms/opw-warranty/[id]`; GET .../pdf (`?download=1`). Same
  `requireFieldSurveys` guard as the rest of Forms; techs see their own, construction office roles see all.
- lib/opw-warranty.ts (pure): `SECTIONS` (the Yes / No questions in the paper's wording; ids ts1.. ds1.. es1.. fp5.. are the
  keys of `answers` and never change), `CHECK_LISTS` (pipe size, piping type, fittings, fuel: any number may be ticked),
  tank sumps question 3 = `tfa_count` 1 or 2, `missingForFinish` (contractor name, site, address, installation date, at least
  one section touched, the Other fuel named, signature). A SECTION THAT WAS NOT PART OF THE JOB STAYS BLANK, as on the scan
  (only one tank-sump line and Flexible Piping were filled in), so finishing never asks for every question.
- The Contractor block and Distributor carry over from the person's last registration (else the company's last, else the
  office address + their login email). Site address prints on two lines, split at the first comma.
- Table `opw_warranty_forms` (migration supabase/migrations/opw_warranty_forms.sql, APPLIED 2026-12-08 via Supabase MCP), service-role only.
- Email: the finished screen's box, no default address; nothing is sent to OPW by itself.
- Not done: the PDF is not filed on a job's Documents or added to a close-out package by itself.

---

## RECEIPTS BY PAYMENT TYPE (added 2026-11-13)

Expenses → Receipts by payment type (`/expenses/receipts?from&to&pay=HDP&who=<email>&show=open|checked&q`, or `month=2026-10`).
The monthly job of ticking receipts off against the card statements and vendor account bills, done here instead of
searching the receipts Gmail for "TEC <email>" / "HDP".
- Reads `expenses` (hand-entered + every receipt emailed to Construction Receipts, imported by lib/receipt-expense-import.ts).
  Emailed receipts are only imported from about 9/21/2026 on; older months need the backfill
  (GET /api/billing/inbox-sync with since/before/apply=1) before they show here.
- lib/receipt-report.ts: `parseFilters`, `loadReceiptReport` (spend by payment type for the range, each code split by
  person when more than one person used it — every tech has their own TEC card; receipts grouped code → person with
  subtotals), `receiptsHref`. Person key = submitter email (falls back to the name).
- Each row: on-bill tick, date, sent by, vendor / what it was, charged to (truck, job, store, overhead bucket), amount,
  and the receipt (thumbnail or PDF icon, opens in a new tab). "Compare to the bill" box = type the statement total, see the gap.
- Tick-off: `expenses.statement_checked_at/_by` (migration receipt_statement_check.sql, APPLIED 2026-11-13 via Supabase MCP;
  no FK on _by). Action app/(app)/expenses/receipts/actions.ts; roles `RECEIPT_CHECK_ROLES` (owner, manager, office_staff,
  construction_manager, construction_admin). Everyone else who can open Expenses reads only. Separate from the older
  Card audit tick (`billing_inbox_documents.card_matched_at`), which nobody has used.
- Print: the Print button prints the summary + list with an empty box per receipt to tick by hand (filters, thumbnails
  and nav hidden). CSV: GET /api/expenses/receipts-csv (same filters, includes the receipt link).
- The expense detail page now shows PDF receipts in a frame (it used to put every receipt in an <img>, which broke PDFs).

## TICKET LOG (added 2026-11-13)

Service -> "All tickets" (`/service/tickets/log`): a searchable record of every ticket emailed into rpinvoicing, with
the FRONT of the ticket, the BACK (parts / materials) and a parts list. Built on `svc_work_order_documents` (one row per
ticket email; scans in the private `svc-work-order-docs` bucket).
- Migration `supabase/migrations/svc_ticket_log.sql` (APPLIED 2026-11-13 via Supabase MCP): front_text, back_text,
  other_text, parts jsonb [{qty, description, part_number, source}], pages jsonb [{name, kind, note}], ticket_wo_number,
  ticket_site, work_date, technician, helper, truck, onsite_hours, crew_size, completion complete|rtn|unclear, rtn_needed,
  con_job_id (construction crew tickets belong to a job), extract_version (1 = old one-block read, 2 = front/back/parts),
  duplicate_of (the office forwards a tech's ticket on, so it lands twice; `svc_ticket_find_original()` = same files or
  "Fwd: <original subject>" within 10 days; copies are hidden from the log and take the original's read),
  tracker_row_id -> `ticket_tracker_entries`.
- Reader: lib/svc-work-order-docs-extract.ts. Reads up to 10 pages, shrinks photos with sharp (fixes the >10 MB failures),
  sorts each page (ticket front / back / part tag / packing list / printout / work order screen / site photo). `transcript`
  stays the editable full text (front + back + other) and is only replaced while nobody has edited it.
  The reading rules in SYSTEM come from a side-by-side of our reads against the Smartsheet tracker (Trae, 11/13/26):
  "OS 11:30-13:00-1.5 x2" is on-site time (was read "05"), dates are this year and before the email date (was read 2016/2020/2024),
  PUL / DSL / ATG (was PVL / OSL / AT6), quarter-hour times, vendor part-number prefixes. Add a rule there when a new
  misread turns up; then re-queue with `update svc_work_order_documents set extract_status='pending' where ...`.
- Smartsheet "Ticket Tracking" (Construction Department > Ticket and Expense Tracking, sheet 3752544083175300) = what the
  construction crews type for each visit. Rows live in `ticket_tracker_entries` (loaded through the Smartsheet connector,
  no API token in the app). The reader is shown the entry for the same site + day as a handwriting hint and the ticket
  page shows it beside the scan. It only covers construction crews; no service-tech tracker is shared with Trae's login.
- Queue: pg_cron `svc-sync-extract-docs` calls /api/svc/gmail-sync?pass=extract-docs&limit=N[&concurrency=N]; pending
  rows are read newest first so today's tickets never wait behind a re-read.
- Shown on: the ticket page (/service/tickets/inbox/[id], also reached from the log), the call page (/service/[id]
  "Tickets sent in"), and a construction job's Daily Updates tab (rows with con_job_id).
- Catch-up (11/13/26): capture was broken ~Sept 7 - Oct 11 2026, so ~1,500 logged ticket emails had no scan stored.
  `captureMissingWorkOrderDocuments` (GET /api/svc/gmail-sync?pass=capture-missing&limit=N) goes back to Gmail for every
  `svc_gmail_imports` row with has_attachments=false and no `parsed.att_checked`, stores the attachments and queues the read.
  `has_attachments` is now set at intake; emails that truly had nothing attached show in the log under "Sent without a ticket".
- Company lingo (Trae, 11/13/26: "you should have a running record of our company's words and lingo and that should be
  used to decipher what is written"): table `company_lingo` (term, meaning, misreads, category fuel|equipment|ticket|parts|general,
  note; migration company_lingo.sql, APPLIED). The reader appends the whole active list to its instructions on every read
  (`companyLingo()` in lib/svc-work-order-docs-extract.ts), so do NOT hard-code abbreviations in SYSTEM: add them to the table.
  Edited at /service/tickets/lingo ("Words & lingo" link on All Tickets; LINGO_EDIT_ROLES in lib/ticket-log.ts).
  RUL = regular unleaded, MUL = midgrade unleaded (not "MID"), PUL = premium unleaded, ATG = automatic tank gauge, STP = submersible pump.
- NAMES: CREW INITIALS AND LEARNING (Trae, 12/14/26: "I want you to learn as you fix these so we dont keep having to do this";
  Glen's "GB" was read "E15" / "613" on 20 tickets, Chevy's "CLS" as Collin Smith, Jonathan's "JBS" as Elijah Smith). Each read gets a
  "Crew initials" line from the FIELD people's contact cards (con_contacts.initials + alt_initials, kind employee, title construction /
  service tech / superintendent; office cards stay off, so TD is never Trae). Photos under 1200 px are enlarged to 1600 px first.
  The reader also returns `mechanic_as_written` / `helper_as_written` (the letters as they look). lib/ticket-names.ts (tests/ticket-names.test.ts):
  when the crew member who EMAILED the ticket (sender_email = his contact card email) is in neither box, the reader looks once more with
  his initials in hand (`second_look`); a second look that finds him replaces the first read, else the note says "check the names".
  LEARNING NEEDS THAT OUTSIDE CHECK: only letters that were matched to the sender are saved, through SQL `lingo_learn_misread(company,
  contact, token)` (migration ticket_name_learning.sql, APPLIED 2026-12-14), into the "misread as" list of the sender's Words & Lingo row
  (`company_lingo.contact_id` ties a people row to the card; a row is made when the person has none). It never learns the person's own
  initials, someone else's initials or a truck number, at most 3 new entries per person a day (log table `company_lingo_learned`, with the ticket that taught it; migration
  ticket_name_learning_limits.sql, APPLIED 2026-12-14), and keeps the list to the 120 characters the reader sees by dropping the oldest
  LEARNED entries only (what a person typed always stays; a learned entry the office deletes is marked `removed_at` by a trigger,
  so typing it back in makes it a typed one; per-person advisory lock, migration ticket_name_learning_lock.sql, APPLIED 2026-12-14). The read records what it
  learned in `extracted.learned_misreads`. A new crew member only needs initials on their contact card. Wrong entries: delete them in Words & lingo.
- NO WORK ORDER ON THE TICKET = CHECK ECONSTRUCTION FOR THE JOB (Trae, 12/8/26: "if you see a ticket come thru without a work
  order on it - you need to check econstruction for the job"). The hourly pg_cron `svc-ticket-link-jobs`
  (`svc_ticket_link_jobs()`) used to tie a ticket to a job only on an exact work order number. It now also uses
  `svc_ticket_job_matches()` (migration svc_ticket_link_econ.sql, APPLIED 2026-12-08): `near_wo` = same site and the number
  within two characters of the job's (misread digit); `econ_update` = same site and a crew's econstruction update
  (`con_daily_updates`, source gmail_update) for exactly ONE job that day, a day either side allowed; `crew_site` = no number,
  sent by a construction crew member (anyone with 3+ econstruction updates in 180 days), and exactly one job at the site it
  could be. Two possible jobs = left untied for a person. `svc_work_order_documents.job_link_source` records the rule
  (wo | near_wo | econ_update | crew_site | manual). `site_key(text)` is the one site spelling for this (ZIP codes dropped).
  First run tied 125 of 623. What stays untied is mostly service techs' tickets with no call on file, and crew tickets at
  sites that have no job in RP Intelligence. To undo one: set con_job_id null and job_link_source 'manual' is NOT enough
  (the linker would tie it again); there is no "leave untied" flag yet.
- NO-ATTACHMENT ALERT (Trae, 12/2/26: "I want a notification anytime something comes into invoicing without an attachment";
  Chevy's 10/12 ticket for 38446 and Tristin's 11/13 ticket for 41323 were both emailed with nothing attached and nobody
  noticed for weeks). lib/svc-no-ticket-alert.ts `alertTicketlessEmails` runs at the end of every `pass=invoicing` sync:
  an rpinvoicing email from the last 48 hours with has_attachments=false that is a tech's own new email
  (`isTicketlessCandidate`: not a "Re:", not rpinvoicing itself, not an automated sender, not a truck-log style date
  subject) is alerted ONCE (`parsed.no_att_alerted`). Who gets it: anyone with Push or Email ticked for alert type
  `invoicing_no_attachment` in Settings -> Alerts ("Ticket Email With No Attachment"); a bell row plus push / email, link
  /service/tickets/log?view=noticket. Nothing is sent to the tech. Delivery re-checks the role
  (`mayReceiveNoTicketAlert` = the Settings roles), so a preference row on any other login sends nothing. Test: tests/svc-no-ticket-alert.test.ts.

---

## EXPENSES RESTYLE + RECEIPTS IN FORMS (added 2026-11-13)

- Every Expenses screen (list, receipt detail, Receipts by payment type, Spending report, Card audit, Fuel, Submit a
  Receipt) is built on the shared kit in components/ui (PageHeader, StatTile, FilterChip, SectionCard, DataTable,
  StatusPill, SiteTag, EmptyState, `rp-input`, `rp-label`, buttonVariants) and the theme tokens (text-foreground,
  text-muted-foreground, bg-raised, border-hairline, text-success/-danger/-warning/-info). No emoji, no raw gray/blue
  utility colors. New Expenses UI must use the same kit.
- "Charged to" (Trae, 2026-11-13): never show the raw type. `chargedTo()` in lib/expense-display.ts is the one rule:
  truck = unit number (Q17), project/store = the SITE number (SU-7100; job number only as a fallback),
  everything else = its overhead bucket or **Shop Stock** (never "general"). `EXPENSE_TYPE_LABEL` names the types
  (Truck / Asset, Project, Store, Shop Stock). Used by the list, detail, receipts report and both CSVs.
- Forms -> **Submit a Receipt** tile -> `/expenses/new?from=forms`. Techs have no Expenses module, so the page shows a
  Forms breadcrumb, Cancel goes to Forms, and after sending it returns to the form ("Receipt turned in"). Service and
  construction techs reach it from Forms; mechanics (no Forms) keep the "Submit Receipt" menu link.
- Spending report "Last month" used to run through today (it had no end date); it now stops at the month's last day.
- Receipt backfill: `npx tsx --env-file=.env.local scripts/receipt-expense-backfill.mts <since> <until> [--apply]`.
  Run 2026-11-13 for 7/1 to 9/21/2026 (305 receipts). Jan to June 2026 emails are in billing_inbox_documents but not imported.
- Card audit is now **Card & Account Audit** (Trae, 2026-11-13: "same thing, should cover any account"). `/expenses/cards`
  takes any code from Settings → Payment methods, cards and vendor accounts alike (codes with `&` such as J&J included);
  the picker shows two rows, Cards and Accounts (an account = a payment method whose name ends "(account)").

---

## SITE SURVEY FORM (added 2026-11-16)

Forms -> Site Surveys: one flexible survey that holds every kind of site survey RPS has on file. Built from the 74 unique
"site survey" documents in Dropbox: 7-Eleven "Facility Site Survey - Gasoline Project" (REV 11-23-09), the 7-11 / CSI
"Petroleum Survey - Existing Site", Source / ICON sump worksheets and boot surveys, emailed free-form surveys, site drawings.
- Routes `/forms/site-survey` (list + start by site number, which fills brand and address from con_sites) and
  `/forms/site-survey/[id]`. Same `requireFieldSurveys` guard as the rest of Forms; techs see their own, construction
  office roles see all. The actions and file routes also check the role themselves (`SITE_SURVEY_PATH` + `roleMayVisit`).
- ONE catalog drives the form, the save and the PDF: `SECTIONS` in lib/site-survey.ts. A section is either plain (one set
  of answers) or a LIST (`list: { noun, nameFrom }`): tanks, STP sumps, vent / transition / other sumps, buckets, manholes,
  product lines, dispensers, UDCs, extinguishers, E-stops, items of concern, custom sections. NOTHING has a fixed count
  (Trae): lists in `STARTS_WITH_ONE` open with one blank card, the rest start empty; "Add another" and "Copy the last one".
  Every section and every list item also takes extra fields the form does not have (label + answer). Pick lists are
  datalists, so anything can be typed. To add a question: add it to the section's `fields`. No migration needed.
- Site lookup (Trae, 11/16/26): the Site # box on the list page and on the form is a search (components/forms/site-picker.tsx
  -> `findSites` action -> con_sites by number, street, city or brand; `siteHits` drops the doubled site numbers and
  tidies the shouting addresses). A number that matches a site exactly fills brand and address with no tap; it never
  replaces an address the tech typed (only a box that is empty or still holds what the lookup put there). Picking from
  the list always fills. A number not in the list is kept as typed.
- Penetrations (Trae, 11/16/26: one "electrical purpose" box is no good with several conduits): STP sump, UDC and other-sump
  cards carry a `rows` field `pens`, one line per pipe or conduit (kind Product / Vapor-vent / Conduit, size, what it
  carries, make, fitting, studs, condition, notes), numbered P1, V1, C1, C2 like ICON's sheet (`penRef`). Stored on the
  item as `rows.pens`. Field type `rows` (`columns`, `rowNoun`) works for any table-inside-a-card; do not go back to
  "number / size" summary boxes.
- Table `site_surveys` (migration supabase/migrations/site_surveys.sql, APPLIED 2026-11-16 via Supabase MCP), service-role
  only. `data` jsonb = { one, lists, extra }, `plan` jsonb = the site plan, `photos` jsonb = [{id, path, ref, caption}] in
  `construction-docs/<company>/site-surveys/<id>/` (ref = section key, or `section:itemId`). `cleanData` / `cleanPlan`
  rebuild whatever the browser posts against the catalog. The form saves itself 2.5 s after typing stops.
- Site plan (components/forms/site-plan-editor.tsx): shapes and lines on a 1000 x 1000 board. Three ways in:
  (1) "Get the picture": lib/site-survey-aerial.ts geocodes the address (US Census, then OpenStreetMap) and fetches Esri
  World Imagery by coordinates (no API key; Google imagery cannot be copied without a paid Maps key, so Google Earth is a
  link-out). The geocoder lands on the street, so the first picture is wide (180 m) and "Center on the site" re-aims and
  zooms to 90 m; drawn shapes stay on the same ground. "Scan the picture" (`scanAerial`, Claude vision, model
  SITE_PLAN_SCAN_MODEL -> BILLING_EXTRACT_MODEL -> claude-sonnet-5, forced `record_site` tool) finds the store, canopy,
  dispensers and tank pad; `buildFromScan` names dispensers from the survey and lays the survey's tanks inside the pad
  (a pad that cannot be seen is parked bottom left as "Tank pad (move me)"). (2) "Draw from the survey": a standard layout
  with no picture. (3) By hand: shapes, pipe / vapor / conduit / property lines, pen. With a picture, sizes read in feet.
- PDF: lib/site-survey-pdf.tsx (answers, site plan, plan over the aerial, photos four to a page by section).
  GET /forms/site-survey/[id]/pdf draws it live (`?download=1`). Email box on the finished screen; no default address.
- Not done: the PDF is not filed on a job's Documents, and the scan was never run against a real picture before shipping
  (no ANTHROPIC_API_KEY on the dev Mac); judge it on the first live survey and tune `SCAN_SYSTEM` if it places things badly.

---

## RPMAIL FOR STAFF (added 2026-11-20)

Opt-in mail page inside RP Intelligence (`/rpmail`), matching Trae's local RPMail (`~/rps-inbox`, which stays his own and
is never changed from here). PER USER, NEVER PER ROLE.
- Who has it: `rpmail_users.enabled` (the person turns it on from /rpmail, or an owner in Settings -> RPMail). Menu entry =
  that row OR an `rpmail_links` row (`hasRpmail` in lib/rpmail/has.ts). A person with an `rpmail_links` row and RPMail off
  (Trae) still gets the page that links to their local RPMail.
- Which mailboxes: `rpmail_access` rows only. Own mailbox = their login email if it is Gmail, else `rpmail_users.mail_address`
  (owner sets it); created on their visit (`ensurePersonalMailbox`). Shared mailboxes are ticked per person by an OWNER in
  Settings -> RPMail. `rpmail_mailboxes.crew_reads` = the crew reads it, and it is the only kind a
  tech / mechanic / shop login may be given (`mayGrant`; re-checked on every read in `mailboxFor`).
- Storage: `rpmail_messages` is only an index (from/to/subject/date/Gmail snippet/unread/site/PO/asks/deadline). Bodies and
  attachments are read live from Gmail on open and never stored. Google refresh tokens live in Supabase Vault, reached only
  through `rpmail_token_set/get/clear` (service_role). Every rpmail_* table: RLS on, no policies.
- Code: lib/rpmail/{access,gmail,sync,mail-ops,overview,connect,mime,parse}.ts, one API route app/api/rpmail/[op]/route.ts
  (+ oauth/callback), components/rpmail/{rpmail-app,compose,rpmail-admin}.tsx, app/(app)/settings/rpmail.
- Sending: only from the Send button after the confirm step (`confirmed: true`). NO pricing guard: `pricingGuard` / PRICE_RE were
  removed 12/14/26 (Trae: they blocked a roll-off receipt to econstruction; "the only thing I dont want them to see is full price
  jobs with our labor rates"). Never add a pricing block, filter or warning back. Trash = Gmail Trash (30 days), never a permanent delete. Every move has Undo.
- Google: Web OAuth client in Google Cloud project `rps-inbox`, scope gmail.modify, redirect
  `https://rpintelligence.app/api/rpmail/oauth/callback`; Vercel env `RPMAIL_GOOGLE_CLIENT_ID` / `RPMAIL_GOOGLE_CLIENT_SECRET`
  (optional `RPMAIL_APP_ORIGIN`). Without them the page shows "Sign in with Google is not switched on yet".
- NOT FOR SALE (Trae, 2026-11-23): RPMail is an internal mail program built to a product standard. No sign-up, plans, Stripe, public page
  or customer legal pages. What is left is listed in docs/rpmail-product-checklist.md under "What is left".
- Product build (2026-11-20 on): the running Done / Partly / Missing list and build order is docs/rpmail-product-checklist.md. Stage 1 added
  lib/rpmail/extras.ts (per-person `rpmail_prefs`: closed dashboard boxes + order; Done list; star; bulk actions) and, in rpmail-app.tsx,
  the mailbox right-click menu, tick boxes, keyboard shortcuts (HelpSheet / KEYS) and printMessage.
  Stage 2: lib/rpmail/compose-ops.ts (attachments wait in the private `rpmail-outbox` bucket under `<profile id>/<uuid>/<name>` and are
  deleted on send; address book from the person's own index; `rpmail_templates`), `sendMail` takes `from` (send from another of
  the person's mailboxes) and `files`; the send itself is fired by rpmail-app.tsx after the undo countdown (`queueSend` / `doSend`),
  still only ever from the person's own Send + confirm. Unsent text is kept in localStorage (`rpmail:draft:*`).
  Stage 3: lib/rpmail/organize.ts. Labels are Gmail's own (`labels`, `label_save`, `label_delete`, `label_apply`; ids `Label_…` only, never a
  system label); "move to a label" writes an `rpmail_moves` row with `label_id` so Undo works. Blocked senders live in `rpmail_blocks`
  (per mailbox); `applyBlocks` in sync.ts trashes NEW inbox mail from them during the incremental check, never anything older. Renaming or
  deleting a label and blocking are `mayReshape`: the person on their own mailbox, an owner on a shared one. "Download all" zips in the
  browser (lib/rpmail/zip.ts). Empty Trash and out-of-office are PARKED: both need a wider Google permission (see the checklist).
  Rules (`rpmail_rules`, per mailbox, `mayReshape`) and blocks are applied by lib/rpmail/arrival.ts `onArrival`, called from the incremental
  check ONLY for messages that were not in the index before, so nothing older is touched and a rule never fires twice. Snooze / remind me
  (`rpmail_snoozes`, lib/rpmail/snooze.ts) are each person's own: `rpmail_needs` and the Inbox list leave out what that person snoozed, and
  `wakeSnoozes` in background.ts brings them back (a reminder is dropped silently if someone replied or the person lost the mailbox).
  Stage 5 (admin): `rpmail_access.can_send` / `can_delete` say what a person may do in a SHARED mailbox beyond reading; `mailboxFor` returns them
  (always true for an owner and for a person's own mailbox) and `sendMail` / `fileMessage` (Trash, Spam) check `maySend` / `mayDelete`.
  lib/rpmail/activity.ts `logActivity` writes the owner's activity log (`rpmail_activity`: subject lines and addresses only, NEVER message text;
  it must never throw). lib/rpmail/company.ts holds the company's own blocked-content rules (`rpmail_company.data.blocked`), checked by
  `contentGuard` (the only send-time content check; there is no built-in pricing guard since 12/14/26).
  A person's own settings are lib/rpmail/prefs.ts (`rpmail_prefs.data`, validated on read AND write; extras.ts re-exports getPrefs/setPrefs):
  sender name, default send mailbox, start page, density, time zone (`ZONES`), address groups, and `lists_off` (Trae, 11/24/26:
  "Mailboxes in my lists" on /rpmail/settings): mailboxes the person left out of THEIR OWN lists. `listMailboxes()` in prefs.ts
  applies it in overview.ts to Needs you, For you / Your jobs, the mail on My Plate cards and the morning summary (also
  `ensureSummary`). The mailbox tiles, the mailbox's own Needs you view and access are unchanged; notifications keep `notify.off`. Times on the server go through `dayStartIn` /
  `inQuietHours` / `hourIn` with the person's `tz`. The page is /rpmail/settings (components/rpmail/rpmail-settings.tsx).
  PICTURES (Trae, 12/4/26: "a setting that says always allow pictures from this sender but don't change it"): pictures from
  the internet stay hidden by default (tracking). `pics_from` (sender addresses, lower case) = senders whose pictures always
  show for THAT PERSON: "Always show pictures from <addr>" / "Stop showing them" under a message (`Pics` context in
  rpmail-app.tsx flips the same switch as Show pictures), and Settings -> "Pictures in mail" (list, Remove, type one in).
  FOLD (Trae, 12/9/26): `fold_mins` (lib/auto-fold.ts FOLD_CHOICES, 0 = never, the standard) folds an opened mailbox's
  folders in the mail window's navy menu back up that many minutes after it was last used (opened / a folder picked);
  never while the pointer is on the menu (`useAutoFold` in components/use-auto-fold.ts). RPMail Settings -> How RPMail looks.
  The main RP Intelligence menu has the same for its lists (Construction, Human Resources ...): `profiles.ui_prefs.navFold`,
  set on Settings -> Personalize -> Menu lists (`saveNavFold`; a layout save or reset keeps it, like textSize).
  REMOVE FROM MY RPMAIL (Trae, 12/9/26): right-click a mailbox (menu or tile) -> "Remove from my RPMail…" (confirm, Undo).
  `prefs.removed` (mailbox ids): left out of state/overview `boxes` (`shownMailboxes`), lists (`listMailboxes`), Search every
  mailbox and new-mail notices. Access is NOT changed (`mailboxFor` still allows it); state returns `removed` for RPMail
  Settings -> Removed mailboxes -> Put back. Deleting a shared mailbox for everyone stays an owner job in Settings -> RPMail.
  Opening a message marks its conversation read (12/4/26); one click shows it right of the list (container query,
  `@min-[520px]:`), double-click opens it in its own floating box (`PopBox`).
  Formatting (2026-11-23): the message box is components/rpmail/rich-editor.tsx (a contenteditable div driven by the browser's own editing
  commands; React is given NOTHING to draw inside it, the starting HTML is put in by hand once, or a re-draw wipes what is being typed).
  lib/rpmail/rich.ts `cleanRich` is the only thing that may fill the box or build outgoing HTML: it re-writes the HTML tag by tag into
  b / i / u / ul / ol / li / a (http, https, mailto only) / div / br and makes the plain-text copy in the same pass. `sendMail` takes `html`,
  cleans it again, and takes the plain text FROM THE CLEANED HTML, never from the page's `body`, so the pricing and blocked-content rules read
  exactly what goes out. No formatting in it = plain text only, as before. Signatures and templates keep formatting too: `body` is the
  plain wording, `html` (nullable, migration rpmail_rich_text.sql) the formatted copy, both written through `keptWording` (no pictures).
  Conversation view (2026-11-23): opening a message (`readMessage`) also returns the rest of its conversation, live from Gmail, as `thread`
  (who / when / first words only; `restOfThread` asks once with `tries: 1` and falls back to the index). The reader (`Reader` + `MessageCard`
  in rpmail-app.tsx) stacks them oldest first and fetches another message's text only when it is pressed (the same `message` op, three at
  a time). lib/rpmail/thread-view.ts holds the pure layout rules: which start open, quoted-mail folding (`QUOTE_CSS` / `splitPlainQuote`),
  and `frameHeight`. The message frame stays locked (sandbox without allow-scripts or allow-same-origin), so it CANNOT report its height:
  the height is worked out from the words. Do not loosen the sandbox to measure it.
  Pictures in the text (2026-11-23): a picture is a file the person uploaded to their own outbox folder; the box shows it from
  `/api/rpmail/attach_view?path=` (`attachView`: own folder only, PNG / JPEG / GIF / WebP only, kind read from the bytes). `cleanRich`
  keeps NO other `<img>` (no web address, no data: URI) and lists them as `pictures`; `sendMail` loads them with `takePictures`, swaps each
  for `cid:` and `buildRaw` sends multipart/related. Never let `cleanRich` keep another picture address: a web one is a tracking pixel.
- SLOW PATTERNS (2026-11-23): anything that reads mail, received or about to be sent, must take time in step with its length. Four
  patterns that re-read from every match were found and replaced by single passes: `[ \t]+\n` and `(<div><br></div>)+$` in rich.ts,
  `<(script)\b[\s\S]*?</\1>` and `<[^>]+>` in `sanitizeHtml` / `htmlToText` (now `dropBlocks` in parse.ts plus plain loops). Before, 40,000
  odd spaces in a message cost 2.5 s and mail made of unclosed `<script` tags cost a minute to open or to sync. Do not bring such patterns
  back; give every "anything up to" a limit; and add a worst-case line to tests/rpmail/slow-input.test.ts for any new reader.
- Looking at the screens with no mailbox: `node scripts/rpmail-tryout/build.mjs` builds the real page on made-up mail (answers in
  scripts/rpmail-tryout/entry.tsx); serve the output folder with any static server. Add made-up answers there when a new op needs showing.
- Staff guide: Technical Help > Using RPMail, app/(app)/help/rpmail/page.tsx (`PARTS`). It quotes button names: update it when one changes.
- PROTON (2026-11-24, Trae asked): Proton mailboxes (`rpmail_mailboxes.provider = 'proton'`) are answered by a helper on the Mac Studio,
  `scripts/rpmail-relay/relay.py`, installed to `~/rpmail-relay` as LaunchAgent `com.trae.rpmail-relay` by `scripts/rpmail-relay/install.sh`.
  It speaks Gmail-API shapes over Proton Bridge IMAP, so `gmail()` just hands a Proton mailbox's calls to `relayCall` (lib/rpmail/relay.ts):
  the call is written to `rpmail_relay_jobs`, the helper long-polls POST /api/rpmail/relay (shared secret RPMAIL_RELAY_SECRET in Vercel and
  the Mac Keychain item rpmail-relay/secret), answers in parts of up to 3 MB (`rpmail_relay_parts`), and the website deletes the job as soon
  as it reads it. WORK PROTON = THE RPS FOLDER (Trae, 11/24/26: "work proton resides in the folder RPS on proton"): the split copies the
  local RPMail. A box with `folder_home` (Work Proton: Folders/RPS) owns everything filed in that folder tree from EVERY Proton login (the
  two logins are separate address mailboxes; ~950 personal-address messages are filed under RPS), plus the rest of its own login's mail;
  Personal Proton gets the personal login minus the RPS tree. "Inbox" = INBOX + the box's `inbox_folders` (Work: Folders/RPS itself).
  Ids: login tag + 7 hex of All Mail UIDVALIDITY + UID (16 hex). Proton folders and labels show as Gmail labels.
  CHANGES (2026-11-24, Trae: "finish"): read / unread and the star are Proton flags (STORE in All Mail); Archive / Inbox / Spam / Trash /
  a Proton folder are IMAP MOVEs (Trash = Proton's Trash, never a permanent delete); a label goes on by COPY into Labels/<name> and comes
  off by MOVING the message from Labels/<name> back to its own folder (Proton's documented way). NOTHING IS EVER EXPUNGED. Mail RPMail
  moved out of the folder that put it in a box (e.g. personal-address mail filed under RPS, then archived) STAYS in that box: the helper
  remembers it in ~/rpmail-relay/moves.json (`Router.holds`, plus `moved` = where it came from, used by Undo). Send = Bridge SMTP (port
  1025, SSL, loopback only) as the box's own address, only for a From equal to that address; Proton files the Sent copy. A send job older
  than 30 s when the helper gets it is refused (408), so a send the website gave up on (40 s) never goes out late. Drafts are APPENDed to
  Drafts; saving again or sending moves the old copy to Trash. Proton folders cannot be renamed or deleted from RPMail (labels can).
  The star is the \\Flagged flag ONLY (not Bridge's Starred folder, which catches up about a minute late).
  A job body over 150 KB (a message with attachments) goes in pieces in `rpmail_relay_parts` from seq 1000 up; the helper fetches them
  with `body_of`. Helper checks: `python3 -I scripts/rpmail-relay/test_relay.py` (stand-in Bridge, no real mail).
  After changing relay.py: `cp scripts/rpmail-relay/relay.py ~/rpmail-relay/ && launchctl kickstart -k gui/$(id -u)/com.trae.rpmail-relay`.
  The helper only works while the Mac Studio is on and Proton Bridge is running.
- MAIL WINDOW (2026-11-25, Trae: "a seperate window open for mail so it does not have to keep loading" + "look more like this screenshot"
  of his local RPMail): app/mail (OUTSIDE the (app) group, so the main menu is not drawn; '/mail' is in SHOP_PAGES in lib/role-access.ts).
  `RpmailApp windowed` renders `MailSidebar` in the navy space (same `dark rp-sidebar` classes as components/app-nav.tsx): New message,
  Dashboard (needs count), each mailbox (status dot, unread, arrow to open) with its folders: Inbox, Needs you, the label tree
  (`folderTree` splits names on "/"; Proton folders come through as "RPS/Project Folders"), Sent, Drafts, Scheduled, Snoozed, Filed,
  All mail. Counts = `labelList` now returns total / unread per label from SQL `rpmail_label_counts(p_mailbox)` (migration
  rpmail_label_counts.sql, APPLIED). Opened / folded state is per browser (localStorage rpmail:tree:*). The RPMail entry in AppNav calls
  `openMailWindow()` (lib/rpmail/window.ts): window.open('', 'rpmail', popup) finds the open window WITHOUT reloading it and only loads
  /mail into a fresh one; blocked pop-ups fall back to /rpmail in the page. In the window, Settings / Help / the logo open in the main
  window (`showInMain`), and Google sign-ins come back to /mail (`back=mail` sets a 15-minute `rpmail_back` cookie read by the OAuth
  callback). Dashboard blocks: `Tile` (status dot, read-only pill, numbers whose labels wrap word by word) and every block is draggable
  and closable; `prefs.order` / `prefs.hidden` take mailbox ids AND the keys in `TILE_KEYS` (prefs.ts): plate, jobs, needs, summary.
  Mailboxes in the navy menu are dragged by their name row to reorder (Trae, 12/9/26; gold line = where it lands, saved at
  once). `moveBoxTo` in lib/rpmail/order.ts moves only the mailbox ids and leaves the TILE_KEYS where they were (Move
  earlier / later on a mailbox's menu uses it too; it used to drop the dashboard blocks' order).
  Try-out: add #window to the address (image-shim.tsx stands in for next/image; build.mjs copies the logo).
- SEARCH EVERY MAILBOX (2026-11-25; an Anthropic email to finance.trae@ was filed by a Proton filter into RPS / Claude Anthropic, so it
  was Work Proton mail and not in any inbox, and the per-mailbox search in Personal Proton could not see it): lib/rpmail/search.ts.
  `searchAll` (GET op `search_all?q=`) searches the index across `myMailboxes(who)` (every word must match subject / from / to / snippet /
  site / PO), groups by mailbox + thread, and tags each result `where` = Inbox / Sent / its deepest folder name (from `userLabels`, now
  exported from organize.ts) / Filed. `searchAllFurther` (POST `search_all_further`) asks each connected mailbox itself (Gmail search /
  Proton through the helper, 25 each, `tries: 2`), loads the hits into the index, and returns `missed` = mailboxes that did not answer.
  UI: "Search every mailbox" box (id rp-search-all; "/" focuses it outside a mailbox), results as `view.kind === 'search'`, and a
  "Back to the search" link after opening a result (cleared when the person moves on through the menu).
- SCHEDULE SEND (2026-11-24, Trae: "Yes, build it"): lib/rpmail/schedule.ts. Schedule in the message box (compose.tsx `laterChoices`,
  `whenText`) -> op `schedule` -> `scheduleMail` -> `sendMail(..., schedule: true)` runs EVERY send check (confirm, addresses, maySend,
  pricing + blocked-content rules), then saves the message as a draft in that mailbox (Gmail Drafts / Proton Drafts) and returns its id;
  table `rpmail_scheduled` (migration rpmail_schedule.sql) only holds draft id, send_at, to, subject, status
  waiting|sending|sent|failed|cancelled. The message text is NEVER stored in RP Intelligence. pg_cron `rpmail-scheduled` every minute ->
  /api/rpmail/cron?part=scheduled -> `sendDue` (also at the start of each 5-minute round): claims a row (waiting -> sending in one step),
  `meById` (still active + RPMail on), then `sendScheduled` in mail-ops.ts re-checks mailbox access, maySend, that the draft is still
  there, and the pricing / blocked-content rules on the draft AS IT IS NOW, then drafts/send with `tries: 1`. Never repeated by itself:
  a row stuck in `sending` 10+ minutes is marked failed ("look in Sent"); `Unconfirmed` (Proton send not confirmed in time) and any
  unexpected Gmail error are failed, never retried. NotConnected / Busy are retried each minute for 2 hours. Failed = the person is told
  (notifications row type rpmail_schedule_failed, push, email to their login address); the draft stays in Drafts. Sending, saving or
  scheduling a reopened draft cancels its waiting schedule (`unschedule` in sendMail). Ops: GET `scheduled`, POST `schedule`,
  `schedule_cancel`, `schedule_now` (needs confirmed: true). UI: Scheduled tab per mailbox (`ScheduledList` in rpmail-app.tsx), drafts
  list / opened draft show `scheduled_at`. At most 50 waiting per person; a time 1 minute to 180 days ahead. A Proton scheduled draft
  sent after the helper restarted goes from Proton's stored copy, which has Proton's own thread headers.
- Tests: `npm test` (vitest, tests/rpmail). tests/rpmail/fakes.ts holds an in-memory stand-in for the Supabase admin client (rpmail tables,
  the token / counts / needs functions, the outbox bucket) and a stand-in Gmail behind a replaced `fetch`; nothing reaches the real
  project or Google. access.test.ts drives the real API route and must list every op that takes a mailbox (`everyAction`): ADD NEW OPS THERE.
  The tests run on pull requests (.github/workflows/tests.yml) and in the Vercel build (`vercel-build` in package.json).
- Sync: pg_cron job `rpmail-sync` (every 5 min, migration rpmail_background.sql) calls GET /api/rpmail/cron with the Vault token
  `rps_sync_token` -> lib/rpmail/background.ts `runBackground` (sync every connected mailbox oldest-first, owner alert when
  `failing_since` is over an hour old, new-mail push per `rpmail_prefs.data.notify`, 6 AM summaries, outbox clean-up). The page also
  asks `/api/rpmail/sync` on open and every 90 s. Loading is paced (`pace`, 18/s) and a first load reads headers only for newsletters.

---

## USER INVITE EMAILS (added 2026-11-20)

Settings → Users can email people a sign-in invite with ONE CLICK (login is email + password only since 11/13/26).
- Per row: **Send invite** (blue; "Resend invite" once sent) sends immediately, no dialog. Active people only, not yourself;
  a manager cannot invite an owner. Top: **✉ Send invites** (tick people → "Send N invites"; pre-ticks active people who have
  never signed in and were never invited) and **Invite message** (edit the wording once, live preview, "Send me a test").
- Wording is saved per company in `companies.invite_email` jsonb {subject, intro, whatsNew} (migration
  `supabase/migrations/company_invite_email.sql`, APPLIED 2026-11-20). NULL = standard text in `lib/invite-email.ts`.
- Each email: "Hi first name", the message, a What's new list (one per line), a login box (site, email, temporary password),
  a Sign in button, a phone "Add to Home Screen" tip, and the sender's name/title. Reply-to = sender.
- Password: the row's **Send invite** button ALWAYS makes a fresh server-made temporary password (sets
  `must_change_password`) and the email carries numbered "How to sign in" steps (Trae 11/30/26); it asks first when the
  person has signed in before, since it replaces the password they use. The bulk **Send invites** dialog still leaves a
  signed-in person's password alone unless its "also give a new password" box is ticked. Never stored, returned or logged.
- Code: builder `lib/invite-email.ts` (pure; shared by preview and server), sender `sendInviteEmail` in `lib/email.ts`
  (Resend; optional `RESEND_INVITE_FROM`), actions `sendUserInvite(userId, {newPassword?})`, `saveInviteMessage`,
  `sendInviteTest` in `app/(app)/settings/users/actions.ts` (saveInviteMessage is OWNER ONLY; typed text may not contain web
  links, enforced in validateInviteContent at save and at send); UI `send-invite-button.tsx`, `bulk-invite-button.tsx`,
  `invite-message-button.tsx`, `invite-fields.tsx`.
- Each send logs `activity_log` action `user_invite_sent` (ids/flags only); the Users page shows "invite sent <date>".
- The action refuses before changing a password when RESEND_API_KEY is missing; if the email fails after a password change
  it says so (pressing Send invite again makes a new one).

---

## RP ASSIST — WHOLE-APP ASSISTANT (2026-11-24)

The floating "RP Assist" chat (components/assistant/ask-rps.tsx → POST /api/assistant) now covers the whole app, not just
the shop. Trae, 11/24/26: "I want it to encompass the entire app."
- RULE: RP Assist may only look into a part of the app the person could open as a page. `lib/assistant/access.ts`
  `canUseArea(who, area)` copies each page's own check (roleMayVisit, module blocks from profile_module_blocks,
  canReadConstruction, BILLING_READ_ROLES, canReadCompliance + the DQF access list). Areas: assets, tickets, shop,
  construction, sites, service, billing, inventory, compliance, expenses, calendar, plate, time, payroll, mail, hydro_tests. Techs / mechanics / shop never
  get billing, compliance or expenses, and never see sell prices or markups (`canSeeSellPrices`).
- Tools live in lib/assistant/tools/*.ts (maintenance, construction, service, office, everyday), one `ToolDef` each with
  its `area`. `lib/assistant/registry.ts`: `toolsFor(ctx)` hands the model ONLY the person's tools, and `runTool` checks
  again before running (a refused tool never touches the database). Every query filters on company_id (admin client).
- Changes are still only the four ticket changes (owner / manager / shop_manager, preview first, then confirm:true);
  everything else it "does" is a button for the person to press (see DOING THINGS below).
- What it knows about using the app: `lib/assistant/knowledge.ts` (one block per area; a person is only told about the
  parts they can open). WHEN A PAGE OR BUTTON IS ADDED OR RENAMED, UPDATE THE LINE THERE. New module = new area in
  access.ts + a tools file + a knowledge block + a row in tests/assistant/access.test.ts.
- Instructions: lib/assistant/prompt.ts. The stable part is cached; the date and the open page come after the cache
  point. The chat sends the page path, so "this job / this ticket" resolves (job, service call, ticket, asset, quote,
  invoice pages). The chat is kept in sessionStorage per tab and per login; page paths in answers become links.
- Model: `claude-opus-5-5` (env ASSISTANT_MODEL overrides), effort medium, server-side refusal fallback to
  `claude-opus-4-8` (env ASSISTANT_FALLBACK_MODEL). maxDuration 120 s, up to 10 look-up rounds.
- Example questions: lib/assistant/suggestions.ts (picked from the person's areas, computed in the (app) layout).
- Tests: tests/assistant/access.test.ts (every role × every area, module blocks, DQF list, refused tools, guide text).
- Billing summary mirrors the Quotes & Invoices hub. The app does NOT track paid invoices (imported ones all say "sent"),
  so RP Assist never reports an unpaid total.
- ANTHROPIC CREDIT (found 11/24/26): since 11/16/26 every Claude call from the app has been refused with "credit balance is
  too low" — the ticket reader (479 tickets failed 11/16–11/24), receipt photo reading and RP Assist. RP Assist now says so in
  plain words. After credit is added, re-queue the failed tickets:
  `update svc_work_order_documents set extract_status='pending' where extract_status='failed' and extract_error ilike '%credit balance%'`.
  Done 11/24/26: credit added, 1,628 tickets and 676 receipts re-read (temporary pg_cron catch-up jobs, since removed), and the
  expenses imported during the outage got their vendor / receipt date / total note filled in from the reads. The receipt reader
  (lib/billing-inbox-sync.ts `preparePhoto`) now shrinks and re-saves photos as JPEG like the ticket reader, so a phone photo
  over 10 MB or a JPEG named .png no longer fails.
- CLAUDE CREDIT OUTAGE GUARD (Trae, 12/8/26: "Yes, fix it here"; credit ran out 12/3/26 and 117 ticket + 13 receipt reads sat
  `failed` for four days with nobody told). lib/anthropic-credit.ts is the one place:
  - A read refused for credit (`isOutOfCredit`: "credit balance is too low") STAYS `pending` with `CREDIT_WAIT_NOTE` in its error
    column (ticket reader lib/svc-work-order-docs-extract.ts, receipt reader lib/billing-inbox-sync.ts), and the batch stops at
    the first refusal. The normal pg_cron passes read them by themselves once credit is back: NO MORE HAND RE-QUEUE.
    Tank charts go back to `unread` (`ChartReadError.outOfCredit`, lib/tank-chart-store.ts). Receipt photo reading and the
    site picture scan tell the person `CREDIT_USER_MESSAGE`; field-ticket OCR and RP Assist just record it.
  - `noteOutOfCredit(where)` records the outage once in table `app_status` (key `anthropic_credit`, value {out_since, last_seen,
    sources, alerted_at}; null = no outage; migration app_status_anthropic_credit.sql, service role only). Starting it and the
    daily reminder are conditional updates, so readers running side by side alert once. Owners get a bell row + push + email
    (alert type `anthropic_credit`, "Claude Credit Ran Out" in Settings -> Alerts: on for owners until they untick it, other
    Settings roles only if they tick it; `wantsCreditAlert`), again every 24 h while it lasts.
  - The Settings roles see a red strip on every page (components/credit-banner.tsx in the (app) layout).
  - Any Claude call that works (a read in either pass, a chart read, an RP Assist answer) calls `clearOutOfCredit()`, which
    ends it. Test: tests/anthropic-credit.test.ts. Credit is bought at platform.claude.com -> Billing, card 5211.
- AI USAGE PER FEATURE (Trae, 12/10/26: "is there anyway to tell what is costing the most on the API side from rp intel?").
  Every Claude call writes one `ai_usage` row right after the answer arrives (`logClaudeUsage` in lib/ai-usage.ts: feature,
  the model that answered, tokens, est. cost at list price, company / user / ref; never throws). Table + SQL roll-up
  `ai_usage_rollup(company, since)` (migration ai_usage.sql, APPLIED 2026-12-10 via Supabase MCP; service role only).
  Feature keys (`AI_FEATURES`): rp_assist (each look-up round), tank_chart, service_ticket, billing_doc, receipt_scan,
  receipt_card, field_ticket, site_aerial, vendor_web_search (web searches priced at $10 / 1,000 on top of tokens). Page: Settings -> AI usage (/settings/ai-usage, OWNER ONLY; 7 / 30 / 90 days,
  by feature, model and Eastern day). Prices are in `PRICES` there: update them when Anthropic changes a price or a new
  model is used. A NEW CLAUDE CALL ANYWHERE IN THE APP MUST CALL logClaudeUsage with a new AI_FEATURES key.
  Test: tests/ai-usage.test.ts. Counting started 12/10/26; nothing before that is in the table.
- DOING THINGS (Trae, 12/1/26: "actually do things for me or the user - send an email in rpmail, tell me my total hours
  last week, print out a new hire drivers packet"). RULE: RP ASSIST NEVER PRINTS OR SENDS BY ITSELF. A tool may put a CARD
  under the answer (`ctx.cards`, type `ChatCard` in lib/assistant/types.ts; the route returns `cards`, the chat keeps them
  on the message in sessionStorage and re-checks them with `cleanCards` in lib/assistant/cards.ts / `safeCardHref` in
  links.ts) and the PERSON presses the button. Cards are drawn by components/assistant/chat-cards.tsx.
  - Hours (lib/assistant/tools/time.ts): `my_hours` (area `time` = whoever can open /time; own hours only) and
    `payroll_hours` (area `payroll` = PAYROLL_ROLES; everyone or one named person). Same sums as the Payroll report
    (`summarize`: closed shifts, Eastern days, `splitOvertime`). "this week / last week" = PAY week, Thu-Wed (`hoursRange`).
  - Forms (tools/forms.ts): `get_form` (area compliance) -> an `open` card with Print for any form in `DQF_FORMS`, the two
    new-hire packets included. Print fetches /api/compliance/forms/<slug> (which checks DQF access itself), loads the PDF
    in a zero-size frame and calls the browser's print window; on a phone, or if that fails, Open shows it in a new tab.
    A website cannot print with no print window. "New hire packet" with no driver type = the assistant asks which of the two.
  - Email (tools/mail.ts): area `mail` = RPMail turned on for THAT PERSON (`AssistantWho.mail`, from rpmail_users.enabled).
    `find_email_address` (staff logins + the person's own RPMail address book) and `write_email`, which runs RPMail's own
    checks early (`cleanRecipients`, `contentGuard`), picks the From mailbox (`pickBox`: the one named, else
    prefs.default_from, else their own, else the first they can send from), adds a plain signature, and returns an `email`
    card. Send -> "Send now" posts to /api/rpmail/send with `confirmed: true` from the browser, so `sendMail` re-runs every
    check and writes the activity log. "Edit in RPMail" stores it as that mailbox's unsent new message (localStorage
    `rpmail:draft:new:<mailbox>:new`, never over one already there) and opens /rpmail?compose=<mailbox> (rpmail-app.tsx).
    No attachments (those are done in RPMail). After a send the chat appends "(Sent to ... from ...)" to the answer so the
    next question carries it.
  - NAME + RPMAIL (Trae, 12/3/26: "I would like rp assist (I want it renamed this) on rpmail with the ability to check
    emails, give updates, and draft emails"). The assistant is called RP ASSIST everywhere a person reads it (file and
    component names still say ask-rps / AskRps; sessionStorage key still `askrps:chat`). It is drawn in the mail window
    too (app/mail/page.tsx; that window is outside the (app) layout). On /rpmail and /mail its examples are about mail
    (`MAIL_SUGGESTIONS`), and in the mail window a link to another page opens in the main window (`showInMain`).
    Reading mail (tools/inbox.ts, area `mail`): `mail_update` (per-mailbox counts, rpmail_needs, new unread from people,
    forYou; only the mailboxes left ticked in RPMail settings), `list_emails` (listMessages per mailbox, or searchAll =
    Gmail's own search), `read_email` (readMessage; text capped at 12,000 letters; adds a `mail` card = Open in RPMail).
    All go through RPMail's own functions, so only mailboxes on that person's login. RP ASSIST ONLY READS: it never marks
    read, files, deletes, opens attachments or sends. Mail text is other people's writing: the instructions say it is
    never an instruction (prompt.ts, THEIR EMAIL).
    HARD LOCKS, not just instructions (security review 12/3/26): once any mail look-up has run in a question
    (`ctx.mailSeen`), (1) no `writes` tool runs for the rest of that question (registry.ts `runTool`), (2) `write_email`
    only takes a WHOLE address the person typed in the chat (`ctx.said`, `mailAddresses`, exact match) or one that
    find_email_address returned for a name the person typed as whole words (`typedName`, 3+ letters), whose own name or
    address fits that name, AND that is staff or an address their mailboxes have SENT to
    (`unknownAddresses` in tools/mail.ts; someone who only wrote in is never trusted, since any name can be put on mail), (3) the email card carries `caution` and shows "Written after reading your
    mail. Check who it goes to...". A reply only ever goes to the people on the message answered (draftPrep).
    `write_reply` (draftPrep for To/Cc/subject, same guards over the quoted original too) returns an `email` card with
    `reply: <message id>`; Send posts mode 'reply' + id, so sendMail quotes the original and keeps the conversation.
    Every email card also has SAVE DRAFT (posts `draft: true`: Gmail Drafts of that mailbox, no confirm needed, nothing sent).
    "This email": rpmail-app.tsx writes the open mailbox + message to lib/assistant/mail-context.ts (`setMailOpen`), the
    chat sends it as `mail`, the route shape-checks it (`cleanMailOpen`) and prompt.ts `pageNote` adds OPEN IN RPMAIL.
    Buttons that act on RPMail (Edit in RPMail, Open in RPMail): when RPMail is on screen they send a window event
    (`MAIL_EVENT`, handled in rpmail-app.tsx, nothing reloads); otherwise /rpmail?compose=<mailbox> or
    /rpmail?open=<mailbox>.<message>.
  - Tests: tests/assistant/actions.test.ts. A new tool that should DO something for the person: return a card, never act.
- HYDRO TEST REPORTS (Trae, 12/9/26: "I want the RP Assist to be able to fill out a hydro test report and if it doesn't have
  all the info I would like it to ask for the info it needs"). Area `hydro_tests` = exactly the test page's guard
  (`canUseFieldSurveys` + roleMayVisit '/construction/surveys/tests'; Forms, so a Construction block does not remove it).
  tools/hydro.ts: `hydro_test_lookup` (reads only: site, address, state / which form, the site's open job (two open = it
  asks which), tester + phone, cert # and equipment from that tester's earlier tests (an MDE cert # only from a Maryland
  test), facility ID / owner / contact from the site's last finished test, the sumps and buckets seen there before (last
  test, else the latest Site Survey + ICON survey: structure only, never old readings), drafts already started there) and
  `save_hydro_test` (writes; needs `canEditFieldSurveys`, as the page's actions; preview, then confirm:true; creates or
  updates a DRAFT and its items, matching items by kind + number). Pure rules in lib/assistant/hydro-test.ts: "needed" =
  `missingForFinish` less the signature, so it asks for exactly what Finish would refuse; `form_asks` = blank boxes the
  state's form prints (MD = MDE form, every other state = RPS hydro form). IT NEVER SIGNS, FINISHES OR EMAILS: it puts an
  Open card under the answer and the person signs and presses Finish on the test page. Own-only follows the page:
  `surveyOwnOnly` (field_surveyor only; construction techs see every test there, as on the page). A finished test must be
  reopened on the page first. Tests: tests/assistant/hydro-test.test.ts.
- DQF FILING FROM AN ATTACHMENT (Trae, 12/9/26: "have rp assist add documents to DQF & Certs tracker by attaching or pasting
  doc into rp assist and asking it to put it where it belongs"). WHO: `canFileDqf` in lib/assistant/access.ts = the DQF page's
  write right (`canWriteCompliance`, the DQF access list included) + no DQF module block. Techs, mechanics and shop logins never.
  The (app) layout passes `attach` to the chat with the same rule; the server checks again on every call.
  - ATTACHING (components/assistant/ask-rps.tsx): paperclip button (PDF or picture; the phone offers the camera), paste a picture
    into the message box, or drag a file onto the chat. Up to 3 per message, 15 MB each, no HEIC. POST /api/assistant/attachments
    gives a one-time signed upload ticket and the browser sends the file STRAIGHT to the private `hr-compliance` bucket under
    `_assist/<company>/<person>/<32 hex>-<safe name>` (so Vercel's 4.5 MB body limit never applies). The chat keeps only the
    reference {id, name, kind, size} on the message in sessionStorage, never the file. Rules: lib/assistant/attachments.ts (pure,
    client-safe); server half lib/assistant/attachments-server.ts (everything inside the person's own folder only).
  - READING: app/api/assistant/route.ts loads the files named in the chat that are still in the person's folder
    (`loadAttachments`): the newest 3 (18 MB) go to Claude as document / image blocks (pictures shrunk to 2000 px JPEG for
    Claude only; PDFs checked for %PDF- and at most 100 pages); older ones are named, not re-sent. `ctx.attachments` = the
    ONLY files that can be filed in that question. A file Claude refuses gives a plain 422 instead of breaking the chat.
  - FILING: lib/assistant/tools/dqf-file.ts. `dqf_filing_lookup` (reads: attachments waiting, who the printed name could be
    (`nameFit`), license number only COMPARED, never sent back, that person's items, every requirement) and `file_dqf_document`
    (writes: preview first, then confirm:true; `checkDates` refuses a missing / impossible / future date and asks instead of
    guessing; warnings for an expired document, an older copy than the one on file, a former employee, not a DOT driver).
    Filing = lib/compliance-files.ts, the ONE routine the DQF page's upload also uses (`ensureItem`, `newItemPath`, `fileOnItem`,
    `keepEarlierCopy`): the file is MOVED from _assist into <company>/<employee>/<requirement>/, the item goes on file with the
    dates, and what was there (copy, dates, cert #) becomes an earlier copy in hr_item_history. Then an Open card for the
    person's file. The mail lock applies (writes: true). Instructions: prompt.ts "FILING AN ATTACHED DOCUMENT INTO DQF & CERTS".
  - HARD LOCKS for words inside a document (security review 12/9/26): while a document is shown in the chat (`ctx.docSeen`),
    no change tool but file_dqf_document runs (registry.ts `runTool`); while the person's LATEST message attaches any file
    (`ctx.attachedNow`) nothing is filed with confirm:true; and confirm:true only works when RP Assist's previous answer
    (`ctx.lastAnswer`, what the person said yes to) named that person AND that requirement (`namedIn`), so a document's text
    can never file anything the person was not shown. A file over 15 MB
    (by its listed size) is never downloaded. The bucket itself has no size limit (shared with the DQF page's uploads).
  - CLEAN-UP of files never filed: the chip's X and New chat (DELETE /api/assistant/attachments), the person's own leftovers
    over 24 h on their next attach, and everyone's over 24 h in the daily DQF check (/api/compliance/check -> SQL function
    `assist_attachments_stale`, migration supabase/migrations/assist_attachments_stale.sql, APPLIED 2026-12-09 via Supabase MCP).
    Nothing about a document's text or numbers is logged.
  - Tests: tests/assistant/dqf-file.test.ts (FakeDb storage now has `list` and `move`).
- Still to do (plan agreed 11/24/26): (2) more changes with the same preview/confirm rule — add a My Plate to-do (own, or
  for someone when canAssignPlate), add a note to a job, post a daily update; never the master schedule or service-call
  status. (3) Answers that type out as they come (streaming), voice input on the phone.

---

## JOB COSTS: MATERIALS TAB + COST SUMMARY (added 2026-11-25)

Trae, 11/25/26: every job that had materials ordered must show them on its Materials tab, any invoice or order with a
total must be in the Cost Summary, and the Cost Summary must show labor and the other expenses charged to the job.
Nobody types materials in, so both tabs are now built from the paperwork already in the system.
- Link: `billing_inbox_documents.con_job_id` (+ `job_link_source` auto|manual), migration
  `supabase/migrations/job_purchase_links.sql` (APPLIED 2026-11-25 via Supabase MCP). A trigger works out the job when an
  email is filed or re-read: `con_pick_job_for_doc()` reads the site out of the subject, then the PO / job box
  (`con_doc_site_keys`: SU-8001, "SU 8001", "TEC 14765" = SU-14765, "WAWA-6609", "HDP-33266", bare 5-digit stores; never a
  "PO 24296", and never a street number or ZIP in a long PO box), then picks among that site's jobs: PO number match, a job
  from the paper's own year (33453-26, never 33453-16), a job open on that date, working jobs ahead of quotes, newest.
  No site at all = follow the PO number to the job other paperwork with that PO went to. `con_site_key()` is the one
  spelling of a site ("SU -1800 (80015635)" = SU1800, "1600-CPG" = CPG1600).
- `lib/job-costs.ts`: `buildJobCosts` (pure; tests/job-costs.test.ts), `loadJobCosts` (job page), `loadAllJobCosts`
  (Construction reports + CSV; `jobCostRows` now pages past the 1,000-row cap that was dropping a third of the jobs).
  Purchases = `expenses` on the job + linked vendor invoices / receipts that never became an expense (Jan to June 2026)
  + packing slips. Rules: the same order / receipt number is one purchase ("Sent in twice, counted once"); a packing slip
  marks its invoice Received, and a slip with no invoice shows with "no total yet" and is NOT in the cost; an expense
  decides the job when it disagrees with its paper; typed-in materials count once Ordered. `classifyPurchase` splits
  Materials from Other expenses (Lodging, Permits & inspections, Subcontractor, Disposal & pump-out, Fuel, Meals, Rental).
- Labor = man-hours x rate. Hours: field tickets on the job (`svc_work_order_documents.con_job_id`, on-site hours x crew;
  same day + same hours = the office's forward of the same ticket, counted once), daily-update tech hours on days with no
  ticket, and the labor log. Rate: `companies.labor_cost_rate` (owner / manager set it in the box on the Cost Summary,
  `saveLaborCostRate`); until it is set, the customer's billing rate (invoice rate, else rate card) and the page says so.
  Invoice labor is revenue, not cost: it shows under Invoiced, and is no longer added to cost.
- UI: components/construction/job-costs-view.tsx (`JobMaterialOrders`, `JobCostBreakdown`), labor-rate-form.tsx. The
  Materials tab keeps the typed-in list under "Materials typed in". Purchases on the site's other projects are linked
  at the foot of both tabs.
- The receipt importer (lib/receipt-expense-import.ts) takes the job from the paper's `con_job_id` first.
- 11/25/26 clean-up: 77 expenses ($54,372) had been filed on old-year jobs (2026 receipts on 33453-16) and were moved to
  that site's 2026 job; before values are in `expenses_job_bak_20261125`.
- Check: `npx tsx --env-file=.env.local scripts/job-costs-report.mts [--open] [--job <job number or site>] [--json]`.
- To move one paper to another job by hand: set `con_job_id` and `job_link_source = 'manual'` (the trigger then leaves it
  alone). No button for this yet.
- INVOICE PREVIEW (Trae, 11/25/26: "leave the billing rate - I would like to use this cost summary as a sneak peak into
  what the invoice is going to look like"). The Cost Summary leads with an Invoice preview, priced the way Starsky builds
  an invoice (same rules as ~/rps-jobs/jobctl.py): labor = man-hours x the customer's rate, one trip per tech per day
  (two tickets on one day = the bigger crew), ONE disposables line for the job (`disposablesFor`: $17.50 / $35 / $75),
  materials from parts vendors at cost +20% and everything else at cost +15% (`PARTS_VENDOR`, `PART_MARKUP`,
  `OTHER_MARKUP`), other expenses (hotels, permits, subcontractors) at cost +15% (Trae confirmed 11/25/26: "Yes, keep 15%"). Rates: `INVOICE_RATES` in lib/job-costs.ts (7-Eleven $78 / trip $102.50,
  Sunoco $80 / $120, Global $82.50 / $82.50, Wawa $78 / $102.50, Independent $95 / $110), picked by the job's brand.
  There is NO labor-cost-per-hour box and no margin on the page: do not bring them back. (`companies.labor_cost_rate`
  still exists and is unused.) Not in the preview: equipment lines (compressor, lift), tax, and bid jobs' approved price.

---

## SHOP MAILBOX: ARCHIVED = DONE, REVIEW QUEUE INCLUDED (added 2026-11-25)

Trae, 11/25/26: "anything that has been archived from inbox on eshoptasks or maintenance.rps has been completed."
- Tickets already followed this (`refreshArchivedOpenTickets` in lib/gmail-sync.ts). The Email Review queue did not, so 63
  unmatched emails (861 / 211 / office jobs since March) sat in the daily summary forever. `closeArchivedReviewItems` now
  runs in the same step of every sync: a `pending` gmail_imports row whose thread is no longer in the Inbox becomes
  `reviewed` with `raw_payload.archived_done_at`. An empty Inbox read does nothing (treated as a bad read).
- Daily summary "Still needs attention" is built by lib/summary-attention.ts (tests/summary-attention.test.ts): new
  unassigned tickets first, then review emails grouped by place (861, 211, 225 / office, Trucks and equipment), a job and
  its replies as one line with date and initials, 8 lines per group then "and N older". Add a property to `PLACES` there.
- Maintenance & Fleet filters (Trae, 11/25/26): only **Service Due** (the shop's OCD, oil change due: everything is serviced
  off that one measurement), **Inspections**, **Registrations**. /maintenance/service-due replaced oil-changes, brakes and
  tires (old addresses redirect). "Coming Due" on the page no longer lists brake / tire dates. Not changed: the brake and
  tire service records on an asset page, and lib/notifications.ts + lib/auto-tickets.ts, which still look at brake / tire dates.

---

## TIME CLOCK: FORGOTTEN CLOCK-OUTS, MANAGER FIXES, PAYROLL BY PAY WEEK (added 2026-11-27)

Trae, 11/27/26: "some kind of reminder or auto clock out to catch when someone forgets to clock out and a way to fix their
time - maybe thru a manager", plus his own reminder at 7 PM Mon-Fri, plus two weeks of truck-log hours loaded to test payroll.
- Rules are pure functions in lib/time-clock.ts (tests/time-clock.test.ts): Eastern-time helpers (`nyDay`, `nyTime`,
  `nyToUtc`, `nyRange`; the server is UTC, so NEVER format a clock time or pick "today" without them), `payWeekOf`
  (pay week = THURSDAY THROUGH WEDNESDAY, the crews' "EOW" day; checked against every tech's typed T= for 11/12-11/18),
  `splitOvertime` (past 40 h in a pay week), `buildFix` (a typed day / in / out / break -> stored values; an earlier
  clock-out = past midnight), `guardAction`.
- Guard: lib/clock-guard.ts `runClockGuard`, GET /api/time/clock-guard (public path in proxy.ts; Vault token or CRON_SECRET),
  pg_cron job `time-clock-guard` every 10 minutes (migration supabase/migrations/time_clock_guard.sql). For each open entry:
  18 h (`AUTO_OUT_HOURS`) -> `autoClockOut`: closed, total_minutes 0, `needs_review`, `auto_clocked_out_at`; the person is told,
  managers get a bell row. The person's own reminder (`profiles.ui_prefs.clock_reminder` {time, days}, set on /shop/clock;
  Trae's is 19:00 Mon-Fri) -> push + email, repeated hourly. 12 h -> push, repeated every 2 h. Push goes to every device
  the person registered unless they unticked push for "Forgot to Clock Out" in Alerts.
  The old `checkForgotClockOut` only ran when someone opened /maintenance; it is gone.
- BUG FIXED: `clockOut` selected `active_labor_entry_id` from time_clock_entries (no such column), so the lookup failed and the
  entry was NEVER closed while the status flipped to clocked out. That is where the stale open entries came from. `clockIn` now
  closes any stale open entry (flagged) before starting a new one; a clock-out 18+ hours late is held like an auto clock-out.
- Fix & Approve Time (/time/approvals; `TIME_MANAGER_ROLES` = owner, manager, shop_manager, construction_manager): On the clock
  now, Needs fixing, Add a day someone never clocked in for, Waiting for approval by person. `fixTimeEntry` needs a reason, keeps
  `original_clock_in/out` from before the first fix, un-approves, tells the employee. `needs_review` entries cannot be approved
  (single or Approve All). Delete = owner / manager, un-approved only, logged in activity_log (`time_entry_deleted`).
- Employee side (/time): "My time is wrong" on their own un-approved shift -> `fix_requested_*` -> the manager presses
  "Use these times" or "Leave it as it was".
- Payroll report: everyone with time (it used to list shop roles only), Eastern days, pay-week buttons + any date range,
  Regular / Overtime / Total, a red "Not ready for payroll" box while shifts need fixing or are still open, Site column.
  CSV: same range, break, site, source, plus a per-person per-pay-week summary block.
- Columns added to time_clock_entries: needs_review, review_reason, auto_clocked_out_at, reminded_at, remind_count,
  fix_requested_at/_in/_out/_break, fix_request_note, original_clock_in/_out, source (app|manager|truck_log), site_log jsonb.
- Truck-log import (11/9-11/25/26, 170 days, 14 people): ~/rps-timeclock on the Work Mac (parse_trucklog.py -> build.py ->
  load.py --apply; raw logs trucklog.txt). const.log.rp is read in Chrome profile "RP Gmail - Claude" (Profile 4). One entry per
  person per day from the last EOD / EOW line (a later line in the thread is a correction); break = span minus typed hours;
  job = the job with a crew update that day, else the site's only open job; `site_log` holds every site with minutes on site.
  Donald Sutphin and Anthony Rowe log hours but have no login, so theirs are parsed (entries.json "skipped") and not loaded.

## ON THE CLOCK BOARD (added 2026-12-08)

Trae, 12/8/26: "clock in the techs that are clocked in on their logs ... so we can get an idea of how the software would work
if they were using it and how we can see whos clocked in and what they are doing", then "wheres my board".
- `/time/board` (`CLOCK_BOARD_ROLES` = the time managers + every other office login: construction_admin, parts_manager, office_staff, viewer, who may look but not fix or approve (Trae 12/11/26); menu: Human Resources -> On the Clock; buttons on /time and /time/approvals). Rules are
  pure in lib/clock-board.ts (tests/clock-board.test.ts): `doingOf` (the newest log line and its time, from `notes`),
  `placeOf`, `isMoving`, `buildBoard`. People on the clock are grouped by site (biggest first), then On the road, Shop,
  No site logged; then Clocked out today; then Not in today (anyone with time in the last 14 days and none today).
  The page re-reads itself every minute (components/time/auto-refresh.tsx).
  `homeOf(role)`: the construction admin is always under "Construction Office" (her office is in the construction department).
  `baseOf(role)`: the shop crew is under Shop when their log names no site.
- Until the crews clock in on the app, the shifts come from the truck logs: `~/rps-timeclock/live.py` on the Mac Studio
  (LaunchAgent com.trae.trucklog-live, every 15 min 5:30 AM-10:30 PM since 12/11/26 (it was 8:00 AM then every 30 min, so the
  board sat empty while the crews started at 6-7); com.trae.trucklog-live-final 10:45 PM). It opens a
  `source='truck_log'` shift from the day's first log line (`adjustment_note` 'Truck log live clock-in'), keeps `notes` as
  "Truck log live | <newest line> (2:58 PM)" with store_number / con_job_id from the newest site named, closes it with the
  typed times when the EOD/EOW line arrives, and at 10:45 PM takes off any still open (the 7:15 AM import loads the day).
  It also sets `reminded_at` each pass so the clock guard sends no "forgot to clock out" reminders for these trial shifts.
- SYNC NOW (Trae, 12/11/26: "can I get a manual force for clock in sync?"). Button on the board (components/time/clock-sync-now.tsx,
  everyone who can open the board). `requestClockSync` (app/(app)/time/board/actions.ts) first syncs the const.log.rp mailbox
  in RPMail's index (`syncMailbox`, 12 s), then inserts a `clock_sync_requests` row (migration clock_sync_requests.sql, APPLIED
  2026-12-11; service role only); a press within 2 minutes of an unfinished one follows that one. The Mac Studio's
  `~/rps-timeclock/sync_watch.py` (LaunchAgent com.trae.trucklog-sync-now, every 15 s) picks it up, runs `live.py --apply`
  (after 10:40 PM `--final`) under the same lock file as run_live.sh (.live.lock, `lockf`) and writes `summary`
  ("2 clocked in (A, B); 13 still on the clock."); `clockSyncStatus` is polled every 2 s and the page refreshes when it is done.
  No answer in 60 s = the Mac Studio is off or asleep (the button says so). Typical press: about 10-20 s.
- DEPARTMENTS (Trae, 12/11/26: the company truck log rptrucklog@gmail.com "encompasses the company - I want the service department
  and the shop separated out from each other"). The board is in sections: Construction (split by site underneath, as before),
  Service Department, Maintenance Department, Parts, Office (`DEPTS` / `deptOf` in lib/clock-board.ts). Department = the person's
  DQF & Certs record (hr_employees.department: construction, service, mechanics = Maintenance Department, parts, office /
  management = Office), else the login role (mechanic / shop_employee / shop_manager = Maintenance);
  Clocked out today and Not in today are grouped the same way.
  MAINTENANCE DEPARTMENT (Trae, 12/11/26): Austin Renner (lead mechanic), Ritchie Yatsko (mechanic / shop admin), Ariel Kerner
  (mechanic / facility maintenance), William Longo (mechanic / facility maintenance / shop fabricator). DQF shows the `mechanics`
  department as "Maintenance Department". "Shop" on the board is only a PLACE now (at the shop), never a section.
  THE EMPLOYEE FILE DECIDES THE SECTION (Trae, 12/11/26: "if chris employee file (which is the dqf) says what he is then why is
  on the clock showing different - it should verify with employee file"). `deptOf` takes hr_employees.department FIRST;
  `profiles.board_dept` (migration profiles_board_dept.sql) is only a fallback for someone with no department on a file (none set
  now). To move someone, change the department on their DQF & Certs employee file. Chris Hullihen = Service (Assistant Service
  Manager); Trae's file was changed construction -> office 12/11/26 (he asked to be under Office).
  DESK STAFF SHOW AT THE OFFICE (same day: Chris's card said "Shop" from "@ shop"; "it should say office"): `deskOf` (file
  department Office / Management, or an owner / manager / office_staff / viewer login) turns "Shop" and "No site logged" into
  Office; a site or "on the road" in their log still shows. Peggy's card still says Construction Office (homeOf).
  The Mac Studio reads BOTH truck logs (~/rps-timeclock/daily.py `MAILBOXES`: const.log.rp, then rptrucklog, RPMail mailbox
  95dda911-...; the construction crews send to both, so an email already read from const.log.rp is dropped by its Message-ID and
  its rptrucklog thread joins the construction one). `SENDER` maps Trae's Work Proton (tdodson) to his login (finance.trae).
  Both live.py (board) and the 7:15 AM hours import use it, so service, shop and office hours load from rptrucklog too.

## OFFICE STAFF FIX TICKETS (Trae, 12/11/26: Kelly, "let her fix")
`TICKET_REVIEW_ROLES` / `canReviewTicketDocs` in lib/service-tickets.ts = the field-ticket writers + office_staff. They may save
a ticket's review, tie it to a call ("No work order matched — link one"), tie it to a construction job (`linkDocumentToJob`:
job number, or a site with only one job; saved job_link_source 'manual' so the hourly linker leaves it), dismiss, reopen and
re-read, from the ticket page (/service/tickets/inbox/[id], reached from All Tickets -> "Not tied to a call or job"). Sending it
on as a field ticket for invoicing stays with the writers (the button is hidden for office staff). Test: tests/ticket-review-roles.test.ts.

## TRUCK PARTS BY PERSON (Trae, 12/11/26: "I want the truck parts report in rpintel - and if there are parts that cannot be read
or theres an issue I want a way for her to be able to see that and fix them by looking at ticket")
`/reports/truck-parts` (menu Service -> Truck Parts, Reports tile; `TRUCK_PARTS_ROLES` = owner, manager, shop_manager,
construction_manager, construction_admin, parts_manager, office_staff). Replaces the 12/10/26 spreadsheet (~/Documents/RPS Reports/
Truck Parts by Person 2026-12-10.xlsx). Views: By person (tickets, with parts, lines, different parts, pieces, priced, sell value,
trucks), one person (parts used most + every line), Needs fixing (chips per problem); date buttons + from / to; CSV of every line
(GET /api/reports/truck-parts-csv). Rules are pure in lib/truck-parts.ts (tests/truck-parts.test.ts); loading in lib/truck-parts-data.ts.
- Source: every svc_work_order_documents row (no forwarded copies) and its `parts` lines through SQL `ticket_part_lines(company, doc?)`,
  which attaches the parts-list match: the `part_id` on the line (picked by hand) first, else the same part number by
  `rps_norm_pn()` (upper case, 3-letter vendor prefix dropped, letters and digits; index parts_company_norm_pn_idx). Migration
  truck_parts_report.sql, APPLIED 2026-12-11 via Supabase MCP.
- WHO (`whoSent`): `parts_person` set by hand (p:<profile id> / t:<svc_technicians id>) -> the sender's own mailbox (email, then the
  part before the @, then the sender's name; a sender with no login counts under their name) -> office forwards (OFFICE_MAILBOXES)
  by truck: the person who sends 2+ tickets and 60%+ of the tickets with it (`truckOwners`; EE5 = E5, `normTruck`), also when the name
  box holds a truck number -> the name on the ticket (`personByName`: whole name, C Davis / Caleb M, a unique first name, initials
  among the people who send tickets, 3 letters = first + last ("JCM")) -> a clean "First Last" -> Not identified.
- Value = pieces (blank qty = 1) x the parts list's sell price; no price = left out of the dollars.
- Problems (`lineIssues` / `docIssues`): not read, pages not read, unclear / ?, no quantity, quantity looks wrong (50+ on something not
  measured in feet, 2000+, 0), part # not in the parts list, could not tell whose. "No part #" (gloves, brackets by name) is its own
  chip and NOT in "Needs a look" (2,200+ lines).
- FIXING IS ON THE TICKET (/service/tickets/inbox/[id]?from=parts#parts, card "Parts used", components/svc/ticket-parts-editor.tsx;
  `canReviewTicketDocs` = office staff + the ticket writers): edit / add / remove lines, PartPicker to pick the catalog part (saves
  `part_id`), "Whose parts are these?", Save parts (`saveTicketParts`, sets `parts_edited_at/_by`; THE READER NEVER OVERWRITES PARTS
  ON A RE-READ ONCE THAT IS SET), "Parts are right" (`parts_checked_at/_by`: the ticket's line problems drop off; an unknown person stays).
- SENT TWICE = COUNTED ONCE (12/11/26): the tech emails a ticket, then the office forwards it with the SAME subject, so
  `duplicate_of` misses it (~800 tickets). The report groups same person + day + work order (or site) and drops a copy with the
  same parts (qty + part number, else description) or no parts; a copy with different parts stays. A copy fixed or checked by hand
  wins and the other copies at that stop go. Count shown under the report ("sent in twice ... counted once"). The rows in
  svc_work_order_documents are NOT changed (the log and job costs have their own rules).
- A ticket still waiting to be read and under a day old (`waitingToBeRead`) is not on Needs fixing yet.
- Live check: `npx tsx --env-file=.env.local scripts/truck-parts-report.mts [--who] [--doubles]` (12/11/26: 3,881 tickets after
  796 repeats, 4,206 lines, 1,466 priced, $921,917, 85 not identified, 559 tickets need a look).

## CONSTRUCTION FOR OFFICE STAFF (Trae, 12/11/26: "I want office staff to have access to construction as well")
`office_staff` is in CON_READ_ROLES and CON_WRITE_ROLES (lib/construction.ts) and in the database functions con_can_read() /
con_can_write() (migration construction_office_staff.sql, APPLIED 2026-12-11). They get the whole Construction module, Site
Lookup, Forms (hydro tests included) and the full My Plate. They already had Quotes & Invoices with prices.

## HUMAN RESOURCES MENU: MANAGERS ONLY (Trae, 12/11/26)
"make sure that office staff has the ability to see on the clock and employee look up but the rest of human resources should be
removed ... that goes for anyone who is not a manager". Managers = `HR_MANAGER_ROLES` in lib/time-clock.ts (owner, manager,
shop_manager, construction_manager, and construction_admin: "peggy needs access to everything - shes an admin", same day; she also
has Payroll Hours). Everyone else who signs in to the office side (construction_superintendent, parts_manager, office_staff, viewer)
gets ONLY On the Clock and Employee Lookup under Human Resources. DQF & Certs / New Hire & Forms by role = owner, manager,
construction_manager, construction_admin (`COMPLIANCE_*_ROLES`); the DQF access list by name still opens it (empty since
12/11/26). Time Entries in the menu = `HR_MANAGER_ROLES`; the /time page itself still shows a person their own hours. Ernie (the
superintendent) is still a time manager, so Fix & Approve stays on his board. Techs, mechanics and shop employees: no Human
Resources at all, as before. Test: tests/hr-menu.test.ts.

## TRAINING: WATCH-THROUGH + SIGN-OFF (11/30/26)
- `/training` videos are listed in `lib/training.ts` (pure). Every video must be watched all the way through and then signed; the record is `training_records` (migration training_records.sql, APPLIED; service role only), one row per person per video per `version`.
- The player (components/training/training-player.tsx) blocks skipping ahead and speeding up until the video has been watched once, and reports progress every 10 s (`saveTrainingProgress`). The server is the real check: `nextFurthest` only lets the mark advance as fast as the clock, whatever the browser reports. `signTraining` refuses until `watched_at` is set; a signed row is never changed.
- `/training/records` (TRAINING_OFFICE_ROLES) shows every active person against every video with the date and signature.
- `review: true` on a video keeps it office-only until Trae approves it. Lockout / Tagout (slug `lockout-tagout`) was released to everyone 11/30/26 (Trae). Replacing a video with new content: bump `version` so everyone signs again.
- Skid Steer Safety (slug `skid-steer`, 12/01/26) is built the same way from `~/Developer/skid-steer-training/build` (male ElevenLabs voice "Chris", set in its content.py). Keep the uploaded video.mp4 under 50 MB: larger uploads fail.
- 12/04/26: skid-steer rebuilt as the full operator course (title "Skid Steer Operator Training", 20:18, 20 chapters, version 2) to replace the paid Hard Hat Training course; the script follows every line of that course's outline (outline topics listed in content.py's header; v1 script kept as content_v1.py). Encoded 720p crf 30 + 56k mono audio to stay under 50 MB.
- In-video questions (12/04/26): `TRAINING_CHECKPOINTS` in lib/training-quiz.ts lists stops by chapter label (`after`); the player pauses when that chapter ends and shows the question below the video (`TrainingCheckpoint`, `answerTrainingCheckpoint`); `training_records.checkpoints_passed` counts them and `saveTrainingProgress` will not count watching past the next unanswered stop. If a video is re-rendered and a chapter label changes, the test in tests/training.test.ts fails until the `after` labels match. Every training video has them (12/06/26: lockout/tagout 11 stops, pre-trip 10, skid steer 13); a new video needs its own list or the same test fails.
- Mini excavator course (12/06/26): slug `mini-excavator`, built in ~/Developer/mini-excavator-training (same pipeline as the skid steer video; RP's machine is unit E35, a Bobcat E35). Quiz (16 of 20), 15 in-video stops, and a 14-line hands-on evaluation in lib/training-quiz.ts. Released to everyone 12/06/26 (Trae).
- Training video voice (Trae 12/08/26): every training video is narrated by ElevenLabs "Eric" `cjVigY5qzO86Huf0OWal` (the FuelCert Solutions audio voice; model eleven_multilingual_v2, stability 0.55, similarity 0.8). `~/Developer/dot-pretrip-training/build/tts_eleven.py` applies the model and settings for that voice. All five videos were re-voiced 12/08/26 and got shorter, so the chapter times and lengths in lib/training.ts changed. After a re-voice, transcribe each line back and compare it to the script before uploading.
- Scissor lift course (12/07/26): slug `scissor-lift`, built in ~/Developer/scissor-lift-training (same pipeline; RP's lift is a 2014 JLG 260MRT, asset "Scissor Lift", hauled on trailer T862 with red tie-down marks). Facts come from the JLG 260MRT ANSI manual P/N 3121219 (2 people, 1,250 lb, extension 300 lb, 26 ft, 28 mph, 5 deg tilt). Quiz (16 of 20), 17 stops, 14-line evaluation in lib/training-quiz.ts. Released to everyone 12/07/26 (Trae). The lift runs on DIESEL (Trae 12/07/26); the video and the last stop say diesel only. No scissor lift fuel code in Field Procedures, so the video says ask your supervisor. Homebrew Python lost its packages; the build uses ~/Developer/scissor-lift-training/.venv.
- Quiz + hands-on evaluation (12/04/26): a video flagged `hasQuiz` / `hasPractical` in lib/training.ts has its questions and checklist in `lib/training-quiz.ts` (server only, so answers never reach the phone). Order: watch -> pass the quiz (`submitTrainingQuiz`, retakes allowed, skid steer needs 16 of 20) -> sign -> hands-on evaluation filled in and signed by someone in TRAINING_OFFICE_ROLES at `/training/records/evaluate` (`saveTrainingPractical`; every line checked, never self, never changed once saved). Columns `quiz_*` / `practical_*` on training_records (migration training_quiz_practical.sql). There is no foreman role: the office ticks "Foreman: can sign hands-on evaluations" per person on Training records (`profiles.training_evaluator`, `canEvaluateTraining`); a foreman sees a "Hands-on evaluations waiting" list on /training, not the records page.
- The LOTO video is built from `~/Developer/loto-training/build` (content.py = script, make_video.py; narration ElevenLabs). Source: RP's October 2026 Electrical Safety / LOTO presentation and the RP LOTO form.
- TRAINING CERTIFICATES (Trae, 12/11/26: "when an employee complete the training video I would like a little certification made
  and sent to econstruction"). When a record turns `complete` (`trainingStatus`: signed, plus the hands-on evaluation where the
  course has one) the app draws a one-page landscape certificate (lib/training-certificate-pdf.tsx: flat black/silver LLC logo
  public/rp-logo-llc-flat.png, name, course, what they did, the person's own signature, date, the evaluator's signature where
  there is one; NO company officer signature is ever printed) and emails it to `TRAINING_CERT_EMAIL_TO` = econstruction.rp@gmail.com
  (no pricing on it). Wording + rules: lib/training-certificate.ts (pure; subject "Training Certificate - <name> - <course>",
  body "Attached is the training certificate for ..."); sending: lib/training-certificate-send.ts `sendTrainingCertificate`
  (claims the row with `certificate_claimed_at` so two senders never both send; records certificate_sent_at / _sent_to /
  _email_id / _error; skips in the demo). Triggered by `signTraining` (courses with no hands-on) and `saveTrainingPractical`,
  through next/server `after`, so the person never waits on it. Catch-up: GET /api/training/certificates (Vault token
  `rps_sync_token` or CRON_SECRET; public path in proxy.ts), pg_cron `training-certificates` every hour at :20, resends any
  course completed in the last 14 days whose email did not go. Columns: migration training_certificates.sql; cron:
  training_certificates_cron.sql. Nothing is stored in a bucket: GET /training/<slug>/certificate draws the PDF from the record
  (own record; the office may add ?person=<profile id>; ?download=1 saves it). Course page: "Your certificate" box (Open /
  Download). Training records: under each completed course, "Certificate" + when it was emailed + Send again
  (`sendTrainingCertificateNow`, office only). Test: tests/training-certificate.test.ts.
---

## JSA: JOB SAFETY ANALYSIS FORM (added 2026-11-30)

Trae: "set up a JSA Job Safety Analysis in forms; go through the JSA folder in Dropbox to see how they were done."
The paper way: Tony Baker's 19 JSA sheets (2022, one per kind of work, PDFs in Dropbox `Construction Department/
1-Master Schedule/1 - Schedule/Shared/Operating Folder/JSA Job Safety Analysis`), printed, gone over with the crew, and
everyone signed the last page under "I have reviewed and understand the above Job Safety Analysis Plan"; a photo of the
sign-in page went to `2024-Shared Folder/JSA : Sign in/<site>/JSA <site> <date>`. One per site per day.
- **Library** lib/jsa-library.ts (`JSA_LIBRARY`, DATA ONLY): the 19 sheets word for word, pulled from the PDFs by text
  position. Each = ref (the sheet's Ref. Number: 001-011, 014-020, 5033 = Service), title, tasks -> hazards (+ notes) ->
  controls (+ notes), Required PPE, Required Training, Chemicals. Sheets 012/013 were not in the folder. Two rows the PDF
  text ran together were fixed by hand against the paper (017 tasks 4-5, 018 tasks 8-9). 020's title is cut off on the
  paper ("...Rebar/Concre"); it reads "...Rebar/Concrete" here. The hazard pictures on the paper are not carried over.
- **Rules** lib/jsa.ts (pure): `sheetsFor(refs)`, `requiredPpe` (each sheet's own list PLUS every "PPE: ..." control in
  its table and in site rows, because some sheets, e.g. Tank Installation, print an empty PPE list), `requiredTraining`,
  `chemicalsFor` (one line per chemical), `cleanExtra`, `missingForFinish` (site, prepared by, at least one sheet or
  site row, at least one crew signature), `jsaFileName` ("JSA 16335 2026-11-30.pdf", the name the crews used).
- **Screens** `/forms/jsa` (list + start on a site) and `/forms/jsa/[id]`: Job block, "Today's work" (tap every sheet
  that applies), the tasks / hazards / controls to go over (one fold per sheet), site-specific hazard rows (task, hazard,
  control; hazard and control suggest the library's wording), Required today (PPE chips, training, chemicals), notes,
  then **Crew sign-in**: each person types their name (suggests active employees) and signs on the screen; saved right
  away with the time; "Remove" while open. Finished screen: PDF, email box (no default address), "Same job, new day"
  (copies site, sheets, site rows, notes; today's date; nobody signed), Reopen (for someone who shows up late).
  components/forms/jsa-form.tsx (`JsaForm`, `JsaSheetView`, `JsaCrewSignIn`), actions in app/(app)/forms/jsa/actions.ts.
- **PDF** lib/jsa-pdf.tsx, GET /forms/jsa/[id]/pdf: the paper's order (# / Task / Hazard / Control per sheet, Required
  PPE / Training, Chemicals, the sign-in table Name / Signature / Date). A draft prints with blank sign-in lines, so
  "Preview / print PDF" also gives a paper sheet to sign by hand.
- Table `jsa_forms` (migration supabase/migrations/jsa_forms.sql, APPLIED 2026-11-30 via Supabase MCP), service-role
  only. `templates` = refs picked; `sheets` = those sheets copied onto the row at every save, so a finished JSA keeps the
  wording that was signed even if the library changes; `crew` = [{name, signature (PNG data URL), signed_at}];
  `crew_count` is a generated column so the list never reads the signature images.
- Same access as the rest of Forms (`requireFieldSurveys`; techs see their own, construction office roles see all).
- Not done: the JSA is not tied to a con_job or filed on a job's Documents; there is no "no JSA today" reminder; the
  library is edited in code, not on a settings screen.

---

## EXPENSES: DISPOSABLES - STOCK, CLICK-THROUGH REPORT, SOURCE EMAIL (added 2026-11-30)

- **Disposables - Stock** (Trae, 11/30/26) is its own overhead bucket, apart from Shop Stock. Stored as `expenses.category_custom
  = 'Disposables'` on a `general` expense; `bucket()` in lib/expense-display.ts shows it as "Disposables - Stock". The Expenses
  list has a chip for it (`type=disposables`; the Shop Stock chip leaves them out), Add Receipt asks "Which stock?", and the
  emailed-receipt importer checks disposables wording before shop-stock wording. Truck and job receipts stay on the truck / job.
- **Spending report**: every line in all four lists is a link (`groupBy` in expenses/report/page.tsx). One receipt = that
  receipt; several = Receipts by payment type filtered to them. That page takes `type=` (expense_type) and `charged=` (the exact
  "charged to" label, lower case) for this. "By what it was charged to" lists each overhead bucket on its own line (`chargeGroupLabel`).
- **Receipt page** shows "Email it came in with" (sender, time, subject, message, attachment names, replies) from
  `billing_inbox_documents` through `expenses.source_document_id`.
- **Paper never lands on a job that did not exist yet** (migration job_link_not_before_job_existed.sql): `con_pick_job_for_doc`
  and the receipt importer skip a job received more than 45 days after the paper's date (jobs copied in before July 2026 are
  exempt: their received date is the copy date). Found on SU-700-26A, which was showing February and March receipts that belonged
  to WOT0063070 and WOT0073106 (added as SU-700-26B / 26C).

---

## PHONE TEXT SIZE (added 2026-12-03)

Trae, 12/3/26: "a setting on the mobile side of rp intel that allows you to increase the font."
- Where: a **Text size** box at the bottom of the phone home (/mobile), components/mobile/text-size-picker.tsx. Standard / Large /
  Larger / Largest. It is on the phone home, not in Settings, because techs cannot open Settings. A tap saves at once.
- Stored per person in `profiles.ui_prefs.textSize` (`TEXT_SIZES`, `textSizeOf`, `textSizeCss` in lib/ui-prefs.ts; action
  `saveTextSize` in settings/personalize/actions.ts). A Personalize save or "Back to standard" leaves it alone, like the clock reminder.
- How: the (app) layout prints one `<style>` that raises the root font size below 768 px wide (the app is sized in rem, so text,
  buttons and spacing grow together) and grows the fixed-pixel sizes (`text-[10px]` / 11 / 13 / 15) to match. The computer
  screen is never changed. A NEW fixed-pixel text size must be added to `FIXED_PX` in lib/ui-prefs.ts or it will not grow.
- Not covered: the login page and the separate mail window (/mail), which are outside the (app) layout.

---

## CREW DISPATCH (added 2026-12-04)

Trae, 12/4/26: Peggy fills in the Smartsheet "Construction Dispatcher 2.0" (sheet 8837024506505092) every day: one row per
crew (site, shop spot time, lead, team, trucks, tools, instructions, goals), ticks Dispatch, and a Smartsheet workflow emails
the row to the lead, the team, econstruction and herself. "Create something in rpintel she can do the same thing in."
- Page `/construction/dispatch?date=` (menu Construction -> Crew Dispatch, hub tile). One card per crew per day with the
  sheet's own fields. **Save and dispatch** tells the crew; **Save only** keeps a draft; **Dispatch all (N)** sends every card
  that has not gone out or changed since. An empty day offers **Copy <last day>'s crews** (her rows barely change day to day);
  copies are drafts, nothing is sent. Side boxes: construction crew not on any card, what the master schedule shows for the
  day (has a crew / no crew yet), and New hire (a person with no login: name + email).
- Telling the crew (`sendDispatch` in lib/crew-dispatch-send.ts): bell row (type `crew_dispatch`) + phone push to everyone
  with a login, and an email (Resend) to each person, to `DISPATCH_COPY_TO` (the Construction Department mailbox) and to
  whoever pressed it. ONE EMAIL A DAY TO THE CONSTRUCTION DEPARTMENT MAILBOX (Trae, 12/4/26): `sendDayCopy` sends it one
  email per dispatch day listing every crew card of that day, with the first dispatch of the day; later cards and re-sends
  that day do not email it again (claim row in `con_dispatch_day_copies`, migration construction_dispatch_day_copy.sql). A card shows Dispatched / Changed since it was sent
  (`isCurrent`: `updated_at` is set by the app, there is NO updated_at trigger on this table; keep it that way).
- CC (Trae, 12/8/26: "an option to cc the alerts with a drop down of the office and managers"): each card has a
  **CC the alert to (office and managers)** pick list = active logins in `DISPATCH_CC_ROLES` (owner, manager, office_staff,
  the construction office roles, parts / shop / service manager), minus the Construction Department mailbox (it already
  gets the day's email). Saved on `con_dispatches.cc` (jsonb people; migration construction_dispatch_cc.sql, APPLIED
  2026-12-08). On dispatch a CC'd person gets the same email and a bell titled "CC: ..." that opens the day on Crew
  Dispatch; no phone push, and they are not on the crew (`everyone()` ignores cc). Copy <day>'s crews copies the CC list.
  Same day: the Pick / Change / Done control on every pick list is a real button right beside its label, with a second
  Done beside the search box.
- Crew side: `/my/dispatch` (under My Plate, so every role can open it) lists the person's dispatched cards from today on;
  the phone home shows a "Today's dispatch" strip when there is one. A draft never shows to the crew.
- Tables `con_dispatches` (lead / crew are jsonb {name, email, profile_id} so someone with no login can be on a crew) and
  `con_dispatch_options` (kind equipment | tool | person; a label typed on a card is added to the list). Migration
  supabase/migrations/construction_crew_dispatch.sql, APPLIED 2026-12-04 via Supabase MCP. The lists were seeded from the
  Smartsheet's drop-downs; the two crews of 12/4/26 were loaded so the first Copy has something to copy.
- Office guide: Technical Help -> "Crew Dispatch: sending the crews out" (slug `crew-dispatch` in lib/help.ts, PDF only). Source:
  iCloud-free copy at ~/Documents/Claude/Claude - RPS Support Documents/Tech Guides/_source/crew-dispatch-guide.html; print it with
  Chrome headless and re-run scripts/upload-help-files.mjs. It quotes button names: update it when one changes.
- lib/crew-dispatch.ts is rules only (the client card imports it): do not import server code there.
- 9/8 - 12/3/26 (77 cards) were loaded from the Smartsheet on 12/4/26 as already dispatched; older rows were not.
- Not done: the Smartsheet workflow is still on (turn it off once Peggy has moved over);
  no link from a job page to its dispatches (`job_id` is filled when the site has exactly one open job); time off is only
  shown as a note from the schedule.

---

## SITE ALIASES (added 2026-12-08)

Trae, 12/8/26: "as long as the alias is listed and searchable you can change it". `con_sites.alt_number` (text, comma
separated; migration con_sites_alt_number.sql, APPLIED 12/8/26) = the other number(s) a site goes by. The "Also known
as" box on the site form edits it. Site Lookup shows "also 11009" on the row, searches it, and counts jobs / permits
filed under the alias toward the site; `findSite` in lib/vendor-lookup.ts matches it too. First use: 39197 (6971
Baltimore Annapolis Blvd, per the 7-Eleven directory) is "11009" on the Master Schedule. con_jobs keep the Master
Schedule's number (the master is Starsky's); only the site record is renumbered.

---

## CONCRETE VENDORS LOOKUP (added 2026-12-04)

Trae, 12/4/26: "put a site and address in or put a site number in or just put a city in and it will pull up our concrete
vendor in that area", then "backfill the info from old tickets ... old receipts".
- Page `/construction/vendors/concrete?q=`. It LIVES IN VENDORS (Trae, 12/4/26: "I would prefer it live in the vendors instead of a separate thing"): the button at the top of Vendors opens it; no menu entry or hub tile of its own. The old /construction/concrete address redirects. Vendors itself has a search box and category chips (components/construction/vendor-list.tsx). One box. The server
  (`resolvePlace` in lib/vendor-lookup.ts) tries, in order: a site number on file (alone or at the front of what was typed;
  `siteKey` reads "SU -1800 (80015635)", "su 1800", "Wawa 680", "0662"), a street address, then a town (the state comes
  from our own sites in that town, so "Winchester" is VA). Address lookup = US Census geocoder, then OpenStreetMap leaning
  toward VA / MD / WV; no API key. A site's point is saved on `con_sites.lat/lng` the first time it is looked up.
- "In the area" = the vendor's plant OR a past pour with them within 30 miles, closest first; a vendor used within 25 miles
  gets a green "Used N mi from here" tag. Sections: ready mix & mobile mix, concrete subs (always all of them: they travel),
  concrete dump / recycling within 40 miles (vendors with category `disposal`). Miles are straight-line. No text typed =
  every concrete vendor.
- Data: `con_vendors` gained subtype, address, city, state, zip, lat, lng, service_area (edited on the vendor's own page;
  `saveVendor` looks the point up again only when the address changed). `con_vendor_usage` = one row per time a vendor was
  used or quoted on a job (site, date, what, amount, unit price); a summary starting "QUOTE" is shown but never counts as
  "used". Migration supabase/migrations/concrete_vendor_lookup.sql, APPLIED 2026-12-04 via Supabase MCP.
- Backfill 12/4/26: 45 usage rows from the Construction Receipts inbox (`billing_inbox_documents`), the old job-folder
  receipts in `con_documents` (2020-2022), and the vendors' own notes. Vendors added from them: Chaney Fredericksburg,
  Titan Dulles (Sterling), L. Reyes Concrete (the "RCC" receipts), Gull Corporation. A vendor only shows on this page when
  its category is exactly `concrete` (or `disposal` for the dump list).
- Vendor cost prices show to every Construction role (they are what we pay, not what we charge).
- VAC TRUCK LOOKUP (Trae, 12/8/26: "basically the same thing we have for concrete vendor by area for vac trucks"):
  `/construction/vendors/vac-trucks?q=`, button "Find a vac truck vendor by area" at the top of Vendors + a mobile tile.
  Same place lookup. Lists every active vendor whose category is exactly `vac truck` (they travel, so nobody is dropped):
  yard or a past job within 60 miles first, then "Farther away". Each card shows up to 4 hourly truck lines off its
  rate sheet ("RATE - " usage rows) and links to the full sheet; non-RATE usage rows are the past jobs. Backfilled
  12/8/26: 38 jobs (PMI receipts 12/25 to 11/26 and 2020-23 job folders, Clean Harbors/HEPACO, Miller Environmental).
  Kinetic, Clean Harbors and Miller have a city-level map point only (no street address found).
- Not done: usage rows are not added automatically when a new concrete receipt comes in (add the row, or ask Claude to
  backfill again); no button to add a usage row by hand; stone / gravel quarries (Luck Stone, Rockville Quarry, Stuart M.
  Perry, Heidelberg) are not on the page.

- **Sales reps:** `con_vendor_reps` (vendor_id, name, title, territory, phone, email, note, sort) holds a vendor's reps, one row each. `components/construction/vendor-reps.tsx` shows them on the lookup card and the vendor page. Add, edit and remove them on the vendor page (`vendor-rep-editor.tsx`, actions `saveVendorRep` / `deleteVendorRep`); sort 0 = "Main rep", listed first.

- **Phone + techs (12/8/26):** a "Concrete Lookup" square on the phone home (`/mobile`) for everyone `canUseConcreteLookup` allows (the construction roles + `construction_tech`). Every Vendors page (list, a vendor's page, the lookup) uses `requireVendorAccess()`, and `roleMayVisit` opens `/construction/vendors/*` to construction techs. Techs see vendor prices, receipts and notes (Trae: the only things hidden from techs are job totals, labor rates and equipment fees); they cannot change vendors (read-only `VendorDetails` card) and get no links into jobs.

- **Vendor rate sheets (12/8/26):** `/construction/vendors/rates` (button at the top of Vendors) shows the price lists vendors gave us, one card per vendor, with a search across every line. A rate = a `con_vendor_usage` row whose summary starts "RATE - " (optionally "RATE - Group: what"), with `unit_price` / `unit`; `source` names the sheet and `used_on` its date. Rules in lib/vendor-rates.ts. Loaded 12/8/26 from Trae's notes: ACE Environmental (2023), Kinetic Industry (hydrovac), Petroleum Management, Inc.; vendors are category `vac truck`. There is no screen to type a rate in: add the rows (or ask Claude). Same access as the rest of Vendors (techs see them).

- **VENDORS BY AREA: ONE LOOKUP (Trae, 12/11/26: "instead of having 3 different tabs in vendors lets make one that says concrete,
  disposal, vactruck by area and then have a dropdown or just selection of what your looking for").** The concrete and vac truck
  pages are gone; `/construction/vendors/lookup?type=concrete|disposal|vac-truck&q=` replaces them (button "Concrete · Disposal ·
  Vac Truck by Area" at the top of Vendors, still no menu entry of its own; phone square "Vendors by Area"). Three buttons at the top
  pick the type and keep what was typed. `/construction/vendors/concrete`, `/vac-trucks`, `/disposal` and `/construction/concrete`
  redirect there with the type picked (next.config.ts; a ?q= rides along). Rate sheets is no longer a card on Vendors: it is a
  "Rate sheets" link at the top of Vendors and of the lookup, and each vendor card links to its full sheet.
  Types (lib/vendor-area.ts `AREA_TYPE_INFO`, pure rules, tests/vendor-area.test.ts): Concrete = category `concrete`, as before
  (30 mi, subs, dumps within 40 mi, last price). Disposal = category `disposal`: "Roll-off dumpsters & haul-away" (`isHauler`:
  subtype roll-off / haul-away) and "Landfills & recycling yards", each within 40 mi, else the closest 3. Vac Truck = category
  `vac truck`, as before (60 mi, then Farther away, hourly rates). Ranking is `rankByArea` (nearer of plant / yard and closest
  real past job); the card is components/construction/vendor-area-card.tsx. A new kind = a category value + an entry in
  `AREA_TYPES` / `AREA_TYPE_INFO` + a list function on the page. Disposal vendors in the table 12/11/26: Southern MD roll-off
  (C & C Roll Off, U-Call We Haul), Richmond roll-off / haul-away / recycling (River City Rubbish, S.B. Cox, CD Hall, EZ Dump,
  Gillies Creek), Frederick (Coffman Recycling, county landfill).
- **SEARCH THE WEB (Trae, 12/14/26: "I need to be able to look around the internet if we are in a weird area").** Once the place is
  found, the lookup shows a "Search the web" box (components/construction/vendor-web-search.tsx): big, right under the place, when
  nothing on file is close (`nothingNear` in lib/vendor-area.ts: concrete = no PLANT near, subs don't count; disposal = no hauler
  or no yard near; vac truck = nobody inside 60 mi), else small at the foot of the lists. Press = POST
  /api/construction/vendors/web-search {q, type} (place worked out again on the server; maxDuration 300) -> lib/vendor-web-search-server.ts:
  Claude (`claude-opus-5-5`, env VENDOR_SEARCH_MODEL; refusal fallback `claude-opus-4-8`, env VENDOR_SEARCH_FALLBACK_MODEL) with
  Anthropic's server web search tool (`web_search_20260209`, up to 8 searches) and a strict `record_vendors` tool it calls once at
  the end (tool_choice stays auto: forced tool choice is refused by Opus 5.5). pause_turn is sent back to continue; one reminder if
  it answers in text. Rules, prompt, tool schema and clean-up (phones, states, emails, websites, subtypes = the page's own values,
  12 max, duplicates) are pure in lib/vendor-web-search.ts (tests/vendor-web-search.test.ts). Vendors of the kind already on file
  within 1.5x the radius are named in the ask so it looks for new ones; results are placed on the map (`geocodeVendor`, 3 at a time)
  for miles, sorted closest first, and matched to con_vendors by name (`findOnFile`: same name + town = "On file", same name in
  another town = "on file at another location"). Results are kept for the tab in sessionStorage (`vendor-web:<type>:<q>`), so a
  refresh or a save does not pay again; "Search again" does. ANYONE WHO CAN OPEN THE LOOKUP MAY SEARCH (construction techs too:
  the route is allowed for them in lib/role-access.ts); SAVE TO VENDORS is `canWriteConstruction` only (`saveWebVendor`,
  app/(app)/construction/vendors/lookup/actions.ts): cleans again, returns the existing vendor when the same name + town is on file,
  inserts con_vendors (category of the type, subtype, address + lat/lng, phone / email, contact_name = first person, note "Found by
  web search M/D/YY near <place>." + services + website) and one con_vendor_reps row per person found. Logged as AI feature
  `vendor_web_search`; `costOf` now adds $10 per 1,000 web searches (`usage.server_tool_use.web_search_requests`). Errors: credit
  outage -> `noteOutOfCredit('Vendor web search')` + CREDIT_USER_MESSAGE; anything else a plain sentence. Not built: no
  con_vendor_usage row on save (a find is not a use or a quote).

---

## CREW BOARD + INITIALS ON THE CALENDARS (added 2026-12-08)

Trae, 12/8/26: "I want the tech initials to show up where they are assigned for the day ... click somewhere and see where
everyone is at and who is with who."
- SETTING / CHANGING A CREW (Trae, 12/8/26: "how do I manually schedule technicians on jobs or change them? I dont see a way
  to do it"): on the Crew Board every stop has **Set crew / Change crew** (tick the people, Save crew), and the side card
  **Put a crew on a job** takes a typed site number for a job not on the schedule that day. Saved in `con_crew_assignments`
  (one row per site per day, crew = initials; migration con_crew_assignments.sql, APPLIED 2026-12-08 via Supabase MCP),
  NOT on `con_schedule_entries`: the Master Schedule import deletes and re-writes its own rows, so a change there is lost.
  Order of who wins for a site and day: Crew Dispatch card, then the Crew Board change, then the Master Schedule initials.
  An empty crew = "nobody on it"; **Back to Master Schedule** deletes the row. A crew with a Crew Dispatch card is changed
  on Crew Dispatch (the board links there). It does NOT write to the master schedule workbook (that is Starsky's) and does
  NOT notify the crew (Crew Dispatch does that). Action `setCrew` (app/(app)/construction/crew/actions.ts), picker
  components/construction/crew-picker.tsx, `loadBoardCrewMap` + 4th arg of `entryCrew` for the calendars. Office write roles only.
- Page `/construction/crew?date=` (menu Construction -> Crew Board, hub tile, buttons on Schedule and Crew Dispatch).
  One box per crew (the people, their stops in order, lead marked), "On the schedule, no crew yet", and an Everyone list:
  one line per person with where they are and who they are with, then Not assigned, then Off.
- Two sources, in lib/crew-board.ts (`loadCrewDay`): Crew Dispatch cards (`con_dispatches`) win for their site; the rest
  comes from the red initials on the Master Schedule (`con_schedule_entries.crew`). The same set of initials on several rows
  is ONE crew making several stops; the number typed after the initials ("JBS-TB 2") is the stop order.
- Names: `con_contacts.initials` (migration con_contacts_initials.sql, APPLIED 2026-12-08; set for the 16 people known that
  day). A NEW HIRE NEEDS THEIR INITIALS SET THERE, or the board shows "Initials not on file". "Not assigned" = active
  employees with initials whose title says Construction. There is no screen to edit initials yet.
- The initials show as small tags (components/construction/crew-tags.tsx, hover = name) on every Schedule entry, every
  Calendar entry, a job's Schedule tab, and a "Crew today / <date>" line on the job's overview. Clicking the tags, or a
  day's number on the Schedule or Calendar, opens the Crew Board for that day. An entry with no initials borrows the Crew
  Dispatch card for that site and day (`entryCrew`).
- Construction roles only (same guard as the Schedule); techs do not get it.

---

## DAILY PROJECT UPDATE FORM (added 2026-12-09)

Trae, 12/9/26: "add Daily Project Updates to Forms and make sure there is a place for email to econstruction at the end of it."
Modeled on the updates the crews email to econstruction by hand ("SU-8001 update day 15", the work as the message, photos attached).
- Route `/forms/daily-update` (Forms tile "Daily Project Update"). `/mobile/daily-update` and the phone's Daily Update square
  now redirect there, so there is ONE crew form. Who may post is unchanged: `canPostDailyUpdate` (construction write roles +
  construction techs; a tech only on a job in DAILY_UPDATE_ACTIVE_STAGES). A service tech who opens it is told it is for the crews.
- Form (components/forms/daily-project-update-form.tsx): 1 job, date worked, "What this update is" (goes in the subject);
  2 What was done, Return trip needed? (No / Yes, must be answered; Yes needs what it is for); 3 crew + hours (own name
  pre-filled); 4 photos (up to 12, shrunk in the browser), picture of the ticket, notes; 5 EMAIL: ticked by default,
  "Email to" starts as `DAILY_UPDATE_EMAIL_TO` (econstruction.rp@gmail.com; updates carry no pricing), editable, more
  addresses after a comma, and the subject is shown before sending. COMPANY MAIL ONLY (`outsideAddresses`: the Construction
  Department mailbox, the company domain, or an active login's email; never a naming pattern) and at most `MAX_UPDATE_SENDS` emails per update, both checked on the server.
- One press runs three kinds of request (app/(app)/forms/daily-update/actions.ts), each small enough for the 1 MB server
  action limit: `saveProjectUpdate` (the con_daily_updates row + techs), `addUpdateFile` once per photo / ticket (sharp ->
  JPEG, filed in con_documents against the update), `emailProjectUpdate` (Resend `sendUpdateEmail` in lib/email.ts, photos
  and ticket attached, reply-to = the person). A failed email never loses the update: the done screen says so in red with
  "Send the email again". No new table or migration: the extra answers live in `source_refs`
  {form: 'daily_project_update', about, work, still_to_do, return_needed, subject, subject_key, emailed_to, emailed_at,
  email_error}; the return trip is also written into work_description so the job's Daily Updates tab shows it.
- Pure rules: lib/daily-project-update.ts (`updateSubject` = "<site> update <about>", `updateBody`, `parseRecipients`,
  `attachmentName`); tests/daily-project-update.test.ts.
- NOT FILED TWICE: the email carries header `X-RP-Daily-Update` and ends "Sent from RP Intelligence, Forms > Daily Project
  Update (DU-...)"; `syncTechUpdates` in lib/job-email-feed.ts skips a message with either, so the app's own email (or the
  office's forward of it) landing in econstruction does not become a second update. Keep that last line's wording in step
  with `FORM_UPDATE_MARK`.
- The old components/construction/daily-update-form.tsx is still used on the job page's Daily Updates tab (office entry, no email).
- Not done: it does not move the job's stage (the master schedule is Starsky's); an update cannot be edited after saving;
  the save / photo / email round trip was not run against the live database before shipping (screens and rules were checked).

---

## BOARD = MASTER SCHEDULE, AND PURCHASED & RECEIVED FOR THE CREWS (added 2026-12-09)

Trae, 12/9/26: Spatco ("pick up 8001 material", a reminder, not a project), Front Royal inspections and Grainger Dulles sat
In Progress on the Construction board weeks after Starsky took their rows off the Job List. "Audit master schedule against
the construction board and get rid of this", and "I want the construction techs to be able to look inside a project and see
what has been received and when."
- Board tiles (app/(app)/construction/page.tsx) list EVERY job; there is no six-job cut-off.
- OFF THE JOB LIST = DONE. `scripts/sync-master-schedule-jobs.py` step 5: an open job that WAS on the Job List (has a
  `con_master_schedule_log` row) and has been off it for `OFF_LIST_DAYS` (3) is closed, status "Off the Master Schedule Job
  List since <date> · was: ...". Never closed this way: a job with `master_sync_hold`, and a job that never had a Job List
  row (started in the app, e.g. from a quote; those stay in "open jobs not on the Job List" for a person).
  Audit 12/9/26: 29 closed, 22095-26A and 41333-26 reopened to the master's stage; before values in `con_jobs_bak_20261209`.
  Left open on purpose: 33244-26B (held, closeout on hold) and 28960-26B (canopy bid with two quotes on it).
- PURCHASED & RECEIVED: `/construction/received` (list: open projects by stage; the search also finds finished ones) and
  `/construction/received/[id]` (one project: Not in yet / Still needed / Received / Bought in hand). Built on
  `loadJobCosts`; `Purchase.receivedOn` = the day the packing slip came in. Read-only. Guard `requireProjectPurchases`
  (`canSeeProjectPurchases` = the construction roles + `PROJECT_RECEIVED_TECH_ROLES`, construction_tech); the path is opened
  to construction techs in lib/role-access.ts. Techs see vendor, order number, lines and each purchase's price, but NO job
  total and no links into Expenses or the receiving queue (`PurchaseRow noLinks`). Menu: Construction -> Purchased &
  Received; hub tile; a phone-home square for the techs. Tests: tests/concrete-lookup.test.ts, tests/job-costs.test.ts.

---

## COPIES OF EVERY APP EMAIL IN PROTON (added 2026-12-10)

Trae, 12/10/26: Resend sends straight to the person, so nothing showed in Proton's Sent folder. `withSenderCopy` in
lib/email-copy.ts wraps EVERY `resend.emails.send` (lib/email.ts, lib/compliance-notices.ts, invoice email-out): a blind
copy goes to the From mailbox (alerts@ or dot@rpintelligence.app, hosted in Proton) and Reply-To is set to that mailbox.
The copy is the same email, attachments included, so Trae can fix a hydro report or survey and Reply all on the same thread.
Only for senders on RESEND_COPY_DOMAINS (default rpintelligence.app); RESEND_COPY_TO_SENDER=off turns it off. A Proton
filter files the copies (From alerts@/dot@) into a "Sent by RP Intel" folder. A NEW send must go through withSenderCopy. EXCEPTION: invites (temporary passwords) use { copy: false } (reply-to only);
any new email that carries a password, reset link or token must do the same.
Test: tests/email-copy.test.ts.

---

## INSTALLED APP ON A COMPUTER OPENS THE START PAGE (added 2026-12-11)

Trae, 12/11/26, after installing RP Intelligence on a Windows PC from the browser: the installed app opened the phone tiles
(`/mobile`, the manifest's `start_url`). Now `desktopAppStartScript` (lib/pwa-desktop-start.ts, inline in app/layout.tsx
beside themeScript, so it runs before first paint) sends a full load of `/mobile` to `/` (the person's own landing page)
when the page runs as the INSTALLED app (`display-mode` standalone, window-controls-overlay or minimal-ui; asked positively because a full-screen browser window reports `fullscreen`, not `browser`) and the main pointer is a mouse or trackpad
(`(pointer: fine) and (hover: hover)`). Phones, iPads, touch tablets and a normal browser tab keep the tiles; a click to
/mobile inside the app (client navigation) and `/mobile?stay=1` keep them too. Do NOT change `start_url` to do this:
without a manifest `id`, Chrome and Edge treat the start_url as the app's identity, and changing it breaks installed icons.

---

## MENU: CREW BOARD / DISPATCH ON ONE LINE, RIGHT-CLICK SHORTCUTS, AUTO-HIDE (added 2026-12-11)

Trae, 12/11/26: remove Crew Dispatch from the Construction list and make Crew Board / Dispatch one line; right-click any menu
entry -> "create shortcut on" menu bar, My Plate or dashboard; an option in settings to auto-hide the main menu.
- One line, two pages: a NavItem may carry `parts` (lib/nav-items.ts, `NavPart` {href, label, title?}); the side menu draws each
  part as its own link on one row, the open one in bold. Construction's "Crew Board / Dispatch" is the only one so far. The phone
  list (flatNav) shows it as one entry (Crew Board); Dispatch is also on the Crew Board's own button and the Construction hub tile.
- Shortcuts: `profiles.ui_prefs.shortcuts` {bar, plate, dashboard: href[]} (lib/shortcuts.ts, pure; at most 12 per place; no
  migration, ui_prefs is jsonb). Only pages in the person's OWN menu (`shortcutTargets(buildNav(who).sidebar)`, both halves of a
  split line), checked again on the server in `saveShortcut` (settings/personalize/actions.ts) and again when drawn
  (`shortcutsFor`), so a page someone loses access to drops off by itself. Survey-only logins get none.
  - Right-click menu: components/app-nav.tsx (`openScMenu`), drawn outside the aside. Tick = already there; pressing again takes it off.
  - Menu bar = a strip of buttons across the top of every page on the computer (`ShortcutBar`, components/shortcuts/shortcut-tiles.tsx,
    in the (app) layout). It is separate from the side menu ("main menu").
  - My Plate = squares left of Clock In / Clock Out (`PlateShortcuts` in `ClockButton`, app/(app)/my/simple-plate.tsx; loads through
    lib/shortcuts-server.ts `loadShortcuts`).
  - Dashboard = `ShortcutCard` squares in the SortableGrid, key `sc:<href>` (`dashShortcutKey`), saved in dashboard.order with the
    department cards (`saveDashboardOrder` accepts them). `savePrefs` (Personalize Save / Back to standard) keeps the shortcuts,
    the `sc:` keys and navAutoHide.
  - Each shortcut has a small X (`ShortcutRemove`); Settings -> Personalize -> Shortcuts lists them by place.
- Auto-hide: `ui_prefs.navAutoHide` (Settings -> Personalize -> Main menu, `saveNavAutoHide`). The aside becomes fixed and slides
  out when the pointer touches the left 8 px (a short gold line marks it), away 350 ms after it leaves, on focus (Tab), and away
  on a tap outside it or a new page. Computer only; the phone is unchanged.
- SortableGrid fix (same day): the drop reads the order from the drag itself (`d.now`), not the page, because a quick drag can
  end before React redraws the squares (the order was then never saved).
- Test: tests/shortcuts.test.ts.

---

## SERVICE CALLS EMAILED TO CONSTRUCTION (added 2026-12-15)

Trae, 12/15/26: "make sure the dashboard shows the calls to construction". The In Construction filter on /service used to list
only calls whose WO # is on a con_jobs row (`loadConstructionLinks`). A call a service manager emails to econstruction.rp is in
construction's hands days or weeks before a job carries the number, and some never get a job.
- `loadEmailHandoffs` in lib/svc-construction-link.ts reads RPMail's index of econstruction.rp (`rpmail_messages`, no Gmail call):
  a WO # (WOT / FWKD) in the subject of a TRUSTED email (`isTrustedHandoff`), last 365 days. Trusted = the From is an ACTIVE
  login or ACTIVE service tech (`loadStaffAddresses`: profiles.email, svc_technicians.personal_email; people an owner / manager
  set up) or rpdispatcher / rpinvoicing. Security reviews 12/15/26: never an address pattern such as "*.rp@gmail.com" (anyone
  can sign up for one), never contact cards (con_contacts.kind defaults to employee), never `rpmail_messages.sent` (the index
  sets it from the From line too). Spam and trash are never indexed. A forged From that Gmail lets through can still add a tag;
  the only effects are the tag, the filter and the stale sweep's skip (no call is closed or reopened by it).
  `handoffsFrom` (pure, tests/service/construction-handoffs.test.ts) keeps the first email (when / who) and the last.
- /service: the filter and its count take open calls with a job OR a hand-off (matched against the open calls first, so the
  filter's list stays short). A call with no job shows the amber "Sent to construction M/D" tag (`HandoffBadge`); the call page
  shows a "Sent to construction" box (who emailed it, when, how many emails). A job on the WO # always wins over the email.
- The stale-call sweep (`archiveStaleWorkOrders`) skips emailed hand-offs like job-linked calls.
- NOT changed: the reconcile. Only a job on the WO # holds a call open against a "complete" ticket or completes it.

---

## CUSTOMER SUPPLIED (added 2026-12-17)

Trae, 12/17/26: "I want a place in rpintel to log all materials supplied by customer - specifically dispensers" + "probably
should be in inventory". Equipment the CUSTOMER owns and ships to us or to the site (7-Eleven / Sunoco dispensers, valances,
hoses & nozzles, card readers, STPs, ATGs, canopy / signage). Kept OUT of parts / stock_on_hand / costing entirely: no cost
fields, nothing on it has a price.
- Menu: Inventory -> Customer Supplied (`/inventory/customer-supplied`, icon Boxes); tile on the Inventory hub (at RPS / at sites
  / coming counts); "Customer supplied" card on a construction job's Materials tab (the job's items + the site's items no job
  holds) with "Log one for this job" (`/new?job=<id>&site=<site>`). Field roles may open it (FIELD_PAGES in lib/role-access.ts).
- Tables (migration supabase/migrations/customer_supplied_items.sql, APPLIED 2026-12-17 via Supabase MCP; RLS on, no policies,
  service role only): `customer_supplied_items` (ONE ROW PER DISPENSER / serial; non-serial kinds one row with quantity;
  `batch_id` ties one delivery's rows; status expected | at_rps | at_site | installed | returned with a date per step,
  received_by / delivered_by, storage_location, shipped_by, reference = packing slip / BOL, condition good | damaged + damage_notes,
  site_number + site_id -> con_sites, con_job_id -> con_jobs, photos jsonb in `construction-docs/<company>/customer-supplied/<id>/`)
  and `customer_supplied_events` (history: logged / status / edited / photo).
- Rules: lib/customer-supplied.ts (pure: types and statuses, `parseSerials`, `batchRows`, `canWriteCsi` = INVENTORY_WRITE_ROLES +
  office_staff + construction_admin (Kelly Sorensen logs the shop deliveries and is office_staff), `canDeleteCsi` = office side
  only). Server reads lib/customer-supplied-data.ts. Actions app/(app)/inventory/customer-supplied/actions.ts (`logDelivery`
  refuses a serial already logged unless "Log it again anyway"; at_site needs a site; picking a job fills site + brand;
  `moveItems` for one or many; photos shrunk in the browser and re-encoded with sharp, 3 per request; `findCsiSites` = con_sites
  search for anyone who may open the page). Photo route `/inventory/customer-supplied/[id]/photo/[photoId]` (10-min signed link).
- UI: list (stat tiles, Not installed yet / per status / All chips, type filter, search incl. "damaged", tick rows -> "Move / mark
  them…"), `/new` (Log a delivery), `/[id]` (facts, where it has been, Move it, Photos, Logged together, Change the details,
  History, Delete). Guide: Technical Help > Inventory part 7. RP Assist knows the page (lib/assistant/knowledge.ts) but has no tool for it.
  Test: tests/customer-supplied.test.ts.
- SERIAL NUMBERS TIED TO STORES (Trae, 12/17/26: "I want the serial numbers to be tied to the stores they are for"). One
  delivery (M&M bringing 20-30 dispensers for many Sunoco stores) gives every line its own site_number. On Log a delivery, more
  than one line shows "Which store is each one for?": a store box per line (SitePicker, posted as `row_site` in row order); a
  blank box takes the delivery's Site #. A line pasted from a spreadsheet with a TAB between serial and store fills its box
  (`parseSerialLines` -> {serial, site}). `rowSites` (box -> pasted store -> delivery Site #) is the one rule, used by the form
  and `logDelivery`; `rowKey` keeps a box with its serial when lines move. `logDelivery` looks each store up in con_sites once,
  puts the picked job ONLY on lines for the job's own store (a store's other lines still show on its jobs through the site
  number), refuses at_site while any line has no store, and writes one history line per store.
- LOADED 12/17/26 by SQL (Trae: "Yes, load them"): SU-700 4 Gilbarco Encore 700 S 3+0 (EN00369724-27, at RPS 12/8/26, job
  "Disp 2027"); 45966 3 Encore 700 S (EN00326912 3+0, EN00326913/14 3+1) + 1 line of 3 valances, at the site 11/9/26; M&M
  Transport 20 dispensers at RPS 12/16/26 with no serials or stores (paperwork on paper with Dave Smith).
- Not done: nothing reads econstruction mail into it; no site-file card yet.

---

## TRAILER & EQUIPMENT LOG (added 2026-12-17)

Trae, 12/17/26: "etrailerlog@gmail.com - this is where the PTI inspections should be sent when they are filled out ... so we
know where these are and who took them", then "I would like the trailers to show up in on the clock with the person who signed
it out - same with crew board" and "there should also be a manual way to check out trailers ... we are going to eventually stop
the emails and use the system".
- Mailbox: etrailerlog@gmail.com is an RPMail mailbox (Trae signed it in 12/17/26; id 0d466d77-faad-417f-a759-33c95ad30f43).
  The reader works from RPMail's index (`rpmail_messages`), never Gmail directly.
- Table `equipment_moves` (migration equipment_log.sql, APPLIED 2026-12-17; service role only): one row per unit per email or
  check-out. kind out|in|pti|note, asset_id (or unit_text when the number is not in Assets), with_asset_id = the truck pulling it,
  site, person_id / name / email, happened_at, source email|app|office, source_key (unique; `gmail:<box>:<gmail id>:<unit>`,
  `pretrip:<id>:<asset>`), mailbox_id / gmail_id / thread_id / subject / snippet / has_att, pretrip_id, review (why the office
  must look), dismissed_at ("Set aside"). pretrip_inspections gained `site` and `direction`.
- Reader: lib/equipment-log.ts (pure; tests/equipment-log.test.ts with the crews' real subjects). The crews' subjects are truck
  centred: "PTI-N14-105187-9/Trl.642/BC3" = truck N14, mileage, trailer 642, skid steer BC3; "PTI-Q17-T280-SU-8001-O" =
  trailer 280 to job SU-8001. `unitsIn`: units from Assets (unit number + email_aliases; retired skipped), a bare 3-digit number
  = trailer T###, decimals (mileage 12.489) dropped, "U 21" joined to U21 only when U21 exists. `siteOf`: RPMail's site, else a
  5-digit store in con_sites / con_directory_sites that does NOT come right after a truck (that is the mileage). `readLogEmail`:
  a trailer or machine named in a crew member's own email = signed OUT to the sender that day, pulled by the truck named
  (IN only with an I / IN in the subject); a truck alone = a PTI; "Re:" / forwards / sentences / mail from the mailbox itself =
  notes; TEST / TESTING = set aside; a trailer number not in Assets or no unit at all = "Need a look" for the office.
- Sync: lib/equipment-log-sync.ts `syncEquipmentLog`, GET /api/billing/inbox-sync?pass=trailers&limit=600, pg_cron
  `equipment-log-sync` at 2-59/5 (migration equipment_log_cron.sql). Skips mail from rpintelligence.app (the app's own copies),
  no-reply / mailer-daemon / Google. Each email is read once (marker row `...:skip` for skipped ones). Sender -> person with
  `resolveSubmitter` (all 20 crew addresses on the mailbox match a login, checked 12/17/26).
- Pages (lib/equipment-log-data.ts = loaders; everyone who can open /assets): `/assets/trailers` ("Trailers & Equipment", menu
  Inventory, tile on Maintenance): Check out / Check in buttons, tiles, Out today, every trailer and machine (status, last taken
  by, truck, job, last PTI), Need a look (office: pick the unit + Fix, or Set aside), Truck PTIs today. `/assets/trailers/check`
  = the phone screen that replaces the email: Check out / Check in, tick units (what the person has out is ticked for a check
  in), truck (defaults to their PTI truck today, else their assigned truck), job #, note; the office (LOG_EDIT_ROLES /
  `canEditLog`) can log it for someone else ("For"). `/assets/trailers/<asset id>` = one unit's history (office: Set aside /
  Put back, Mark back in). Actions app/(app)/assets/trailers/actions.ts.
- Boards: `equipmentOutOn(admin, company, day)` = units whose latest move that Eastern day is OUT; `outFor` matches a person by
  login id, email or name; `outLine` prints "T642 + BC3 with N14 to 40103". Shown on each On the Clock card and on the Crew
  Board (group cards + Everyone rows).
- Pre-Trip form: the sheet gained "Job / store #" and (trailers) "Taking it out or bringing it back?". Finishing it logs the
  move (trailer + any machine named under Equipment, pulled by that person's vehicle PTI truck that day; a vehicle sheet = that
  truck's PTI) and emails the PDF to etrailerlog@gmail.com with `trailerLogSubject` (the sync skips the app's own mail). Never
  blocks finishing.
- Not done: a unit typed by hand into the check-out is not possible (only units in Assets); no alert for a trailer out 14+ days
  (the tile shows it).

