# Public demo (demo.rpintelligence.app)

A sandbox prospects can click around in. It is fully separate from production:

| | Production | Demo |
|---|---|---|
| Vercel project | `rps-maintenance` (rpintelligence.app) | `rp-intelligence-demo` (demo.rpintelligence.app) |
| Supabase project | `rp-intelligence` (`zktmhxheouwbyupeizjq`) | `rp-intelligence-demo` (`mkgxfxnvubravxrqvhdi`) |
| Data | real | fictional only, wiped and reseeded nightly |
| Keys | real | demo database keys only. No Resend, Gmail, VAPID or Anthropic keys |

## How demo mode works

`NEXT_PUBLIC_DEMO_MODE=1` (set only on the demo Vercel project) turns on:

- the amber "Demo — sample data" banner (`components/demo-banner.tsx`)
- the one-click **Try the demo** sign-in (`app/login/demo-actions.ts`). It signs in as
  `demo@demo.rpintelligence.app` (owner) and first resets that login's password, active flag, role and
  module blocks, so one visitor can't lock out the next
- `lib/supabase/admin.ts` blocks account changes (create, delete, re-password) and storage uploads
- placeholders instead of real mailboxes, vendor contacts, customer names and personal emails

With the flag off, all of this is skipped and production behaves exactly as before.

## Data

- `demo_seed.sql` defines `public.demo_reseed()`. It truncates every public table and inserts the fictional
  company "Summit Petroleum Services (Demo)": 16 staff, 22 assets, 20 repair tickets, 44 service calls,
  26 construction jobs across every stage, permits, quotes, invoices, inventory, DQF items and expenses.
  Dates are relative to today.
- `demo_lockdown.sql` drops browser upload policies on storage and schedules the nightly reset with
  pg_cron (`demo-nightly-reset`, 08:00 UTC).
- The 16 logins in `auth.users` were created once and survive resets. The seed finds them by email.

**Only ever apply these files to the demo project.** `demo_reseed()` refuses to run unless the demo
login exists, but it still truncates the whole public schema.

## How the demo stays current (set up 2026-12-01)

Every deploy of the `rp-intelligence-demo` Vercel project runs this Build Command (Vercel project setting, not in the repo):

    node scripts/demo-migrate.mjs && npx vitest run && node scripts/demo-scrub.mjs && npx next build

1. `scripts/demo-migrate.mjs` brings the demo DATABASE up to the code: it applies any file in `supabase/migrations/`
   the demo has not seen (kept in `demo_meta.applied_migrations`, through the service-role-only function
   `public.demo_apply_migration`), re-applies `demo_seed.sql` / `demo_lockdown.sql` when they changed, then wipes and
   reseeds the sample data. It refuses to run unless demo mode is on AND the database is the demo project.
2. The tests run on the untouched code.
3. `scripts/demo-scrub.mjs` rewrites the real company name, address, phone, mailboxes and people's names that are typed
   into the code (PDF letterheads, email footers, the JSA library, placeholders) to the fictional company, in the build
   copy only. If a listed real name is still there afterwards, the build fails.
4. `next build`.

If any step fails the deploy fails, Vercel emails the owner, and **the demo keeps serving the previous version**.

The demo database can never call out: there is no pg_net there (schema `net` is a do-nothing stand-in) and every
scheduled job except `demo-nightly-reset` is removed after each migration. No Anthropic, Resend, Gmail or Google keys
are set, so Ask RPS, emailing, receipt reading and mailbox sign-in are off. `CRON_SECRET` is a random value nobody uses.

### What triggers a deploy

The demo deploys the branch set as **Production Branch** in the Vercel project (Settings -> Environments -> Production).

- **Now:** `feat/demo-mode` = `main` + the demo-mode code. A small job on the Work Mac (Mac Studio) checks every
  30 minutes: when `main` has moved it merges `main` into `feat/demo-mode` and pushes, and Vercel builds the demo.
  LaunchAgent `com.trae.rp-demo-sync`, script and log in `~/Library/Application Support/rp-demo-sync/` (`sync.sh`,
  `sync.log`). It only runs while that Mac is on. If `main` ever stops merging cleanly it changes nothing, shows a
  notification on the Mac and writes MERGE CONFLICT to the log; fix by hand in a checkout of the branch:
  `git fetch origin && git merge origin/main`, resolve, `git push`.
- **Once the demo-mode code is merged into `main` (PR #227):** set the Production Branch to `main`, change the project's Ignored Build Step
  (it names `feat/demo-mode`) to name `main`, and remove the Mac job. From then on every
  push to `main` deploys the real app and the demo together, with nothing to sync. The demo code does nothing in the
  real app: it is all behind `NEXT_PUBLIC_DEMO_MODE=1`, which only the demo project has, and the two scripts above are
  only called by the demo project's Build Command.

### Turning it off

- Pause the 30-minute sync: `touch ~/Library/Application\\ Support/rp-demo-sync/OFF` (delete the file to resume).
  Remove it: `launchctl bootout gui/$(id -u)/com.trae.rp-demo-sync` and delete `~/Library/LaunchAgents/com.trae.rp-demo-sync.plist`.
- Stop the demo updating: Vercel -> rp-intelligence-demo -> Settings -> Git -> turn off deployments for the production
  branch (or set Ignored Build Step to "Don't build anything"). The demo stays up on its last version.
- Take the demo down: remove the `demo.rpintelligence.app` domain from that project.
- Stop the nightly data reset: in the demo database, `select cron.unschedule('demo-nightly-reset');`.

### When a new feature needs sample rows

A new table arrives empty in the demo (the page works, the list is blank). Add rows for it at the end of
`demo_seed.sql` (section 11 is the pattern) and push; the next deploy re-applies the seed. Use only fictional people
(the 16 demo staff), sites and numbers.

### When the build stops on a real name

`demo-scrub` prints the file and line. Add the name to `PEOPLE` (or a rule to `RULES`) in `scripts/demo-scrub.mjs`,
and to `MUST_BE_GONE` if it should be checked for from now on.
