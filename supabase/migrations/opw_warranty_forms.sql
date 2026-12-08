-- Forms -> OPW Warranty Registration, added 2026-12-08.
--
-- OPW Fueling Containment Systems' FlexWorks "Warranty Registration" (publication WRF-0001, issued 01-31-11), the sheet
-- the contractor fills in after installing sumps, entry seals or flexible piping. It goes in the close-out package and
-- back to OPW within 14 days. One row per installation.
--
-- `answers` = the Yes / No questions, { "ts1": "yes", "fp16": "no" }; the ids and wording live in lib/opw-warranty.ts.
-- A question left out was left blank on the sheet (a section that was not part of the job stays blank).
-- `pipe_sizes`, `pipe_types`, `fittings`, `fuels` = the boxes ticked on Flexible Piping questions 1 to 4.
-- The PDF is OPW's own blank with the row marked on it, drawn on demand, so no PDF is stored.
create table if not exists public.opw_warranty_forms (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete cascade,
  site_number        text,
  store_name         text,
  site_address       text,
  install_date       date not null default current_date,
  distributor        text,
  contractor_name    text,
  contractor_address text,
  contractor_city    text,                                                  -- second address line: city, state, zip
  contractor_email   text,
  contractor_fax     text,
  contractor_phone   text,
  cert_expiration    text,                                                  -- training certification expiration date, as typed
  answers            jsonb not null default '{}'::jsonb,
  tfa_count          text check (tfa_count in ('1', '2')),                  -- tank fitting adapters used
  pipe_sizes         text[] not null default '{}',
  pipe_date_code     text,
  pipe_types         text[] not null default '{}',
  fittings           text[] not null default '{}',
  fuels              text[] not null default '{}',
  fuel_other         text,
  signature          text,                                                  -- PNG data URL from the phone screen
  signed_at          timestamptz,
  sign_date          date,                                                  -- the Date under the signature
  status             text not null default 'draft' check (status in ('draft', 'complete')),
  completed_at       timestamptz,
  emailed_to         text,
  emailed_at         timestamptz,
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists opw_warranty_forms_company_idx on public.opw_warranty_forms (company_id, install_date desc);
create index if not exists opw_warranty_forms_created_by_idx on public.opw_warranty_forms (created_by);
create index if not exists opw_warranty_forms_site_idx on public.opw_warranty_forms (company_id, site_number);

-- Service role only, like the other Forms tables: every read and write goes through the server, which applies the
-- Forms rules (techs see their own, the construction office roles see all). No policies, so the browser cannot read it.
alter table public.opw_warranty_forms enable row level security;
