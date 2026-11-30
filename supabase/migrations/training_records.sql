-- Training sign-off (Trae, 11/30/26): one row per person per training video (and per version of that video).
-- `furthest_seconds` is how far the person has watched without skipping ahead; the server only lets it grow as fast
-- as the clock (app/(app)/training/actions.ts). `watched_at` is set when it reaches the end, and only then can the
-- person sign. The signature, the name signed as and the exact statement agreed to are kept on the row.
-- The record outlives the login: if a profile is removed the row stays, with the name it was signed under.
create table if not exists public.training_records (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  profile_id       uuid references public.profiles(id) on delete set null,
  person_name      text,
  slug             text not null,                      -- lib/training.ts
  version          integer not null default 1,         -- bumped when a video is replaced with new content
  furthest_seconds numeric not null default 0,
  started_at       timestamptz not null default now(),
  watched_at       timestamptz,
  signed_name      text,
  signature        text,                               -- PNG data URL from the phone screen
  statement        text,
  signed_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (profile_id, slug, version)
);
create index if not exists training_records_company_idx on public.training_records (company_id, slug);

-- Service role only: every read and write goes through the server. No policies, so the browser cannot read or forge a record.
alter table public.training_records enable row level security;
