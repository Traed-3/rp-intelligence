-- Forms -> JSA (Job Safety Analysis), added 2026-11-30.
--
-- One row per site per day: the crew lead picks the JSA sheets that match the day's work (the library is Tony Baker's
-- 2022 sheets, kept in lib/jsa-library.ts), adds anything particular to the site, and every person on the crew signs
-- on the phone under "I have reviewed and understand the above Job Safety Analysis Plan". This replaces the printed
-- sheet + photo of the sign-in page that used to go in Dropbox (2024-Shared Folder/JSA : Sign in/<site>/).
--
-- `templates` = the Ref. Numbers picked; `sheets` = those sheets copied onto the row at every save, so a finished JSA
-- keeps the wording the crew signed even if the library is edited later. `extra` = site-specific rows
-- [{ "task": "...", "hazard": "...", "control": "..." }]. `crew` = [{ "name": "...", "signature": "data:image/png...",
-- "signed_at": "..." }]. The PDF is drawn from the row on demand, so no PDF is stored.
create table if not exists public.jsa_forms (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  site_number      text,
  store_name       text,
  site_address     text,
  jsa_date         date not null default current_date,
  prepared_by      text,
  work_description text,
  templates        text[] not null default '{}',
  sheets           jsonb not null default '[]'::jsonb,
  extra            jsonb not null default '[]'::jsonb,
  notes            text,
  crew             jsonb not null default '[]'::jsonb,
  crew_count       integer generated always as (jsonb_array_length(crew)) stored,   -- so the list never reads the signature images
  status           text not null default 'draft' check (status in ('draft', 'complete')),
  completed_at     timestamptz,
  emailed_to       text,
  emailed_at       timestamptz,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists jsa_forms_company_idx on public.jsa_forms (company_id, jsa_date desc);
create index if not exists jsa_forms_created_by_idx on public.jsa_forms (created_by);
create index if not exists jsa_forms_site_idx on public.jsa_forms (company_id, site_number);

-- Service role only, like the other Forms tables: every read and write goes through the server, which applies the
-- Forms rules (techs see their own, the construction office roles see all). No policies, so the browser cannot read it.
alter table public.jsa_forms enable row level security;
