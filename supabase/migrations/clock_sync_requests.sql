-- On the Clock "Sync now" (Trae, 12/11/26: "can I get a manual force for clock in sync?").
-- The board's button (app/(app)/time/board/actions.ts) pulls the newest const.log.rp mail into RPMail, then leaves a row here.
-- The Mac Studio watcher (~/rps-timeclock/sync_watch.py, LaunchAgent com.trae.trucklog-sync-now, every 15 s) picks it up,
-- runs the same truck-log clock-in pass the schedule runs (live.py --apply), and writes back what it did.
create table if not exists public.clock_sync_requests (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  requested_by  uuid references public.profiles(id) on delete set null,
  requested_at  timestamptz not null default now(),
  picked_at     timestamptz,                -- the Mac Studio started the pass
  finished_at   timestamptz,
  ok            boolean,
  summary       text                        -- e.g. "2 clocked in, 9 updated, 1 clocked out"
);
create index if not exists clock_sync_requests_waiting_idx on public.clock_sync_requests (requested_at) where picked_at is null;

-- Service role only: the server action and the Mac Studio watcher both use the service key.
alter table public.clock_sync_requests enable row level security;
