-- App-wide status flags written by the server (12/8/26). First use: key 'anthropic_credit' = the Claude credit outage
-- ({out_since, last_seen, sources, alerted_at}; null value = no outage). See lib/anthropic-credit.ts.
-- Service role only: RLS on, no policies.
create table if not exists public.app_status (
  key        text primary key,
  value      jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_status enable row level security;
insert into public.app_status (key, value) values ('anthropic_credit', null) on conflict (key) do nothing;
