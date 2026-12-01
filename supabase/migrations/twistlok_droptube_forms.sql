-- Two field forms added to Forms on 2026-11-30.
--
-- twistlok_surveys (Forms -> Twist-Lok Survey): Petroleum Containment, Inc.'s "Twist-Lok Retrofit Kit Pre-Installation
-- Survey" (REV 02-19). One row per sump: measurements A-E (text, so 36 1/2 stays as typed), sump type, the contact
-- block, signature. The measurement list lives in lib/twistlok.ts.
--
-- droptube_installs (Forms -> Droptube Installation): the "Droptube Installation Procedure" (June 2023). One row per
-- tank: A, max gallons, 93% ullage gallons, B, the step 5 checks, the optional OPW 71SO worksheet, and the required
-- photos, which sit in the private `construction-docs` bucket under <company>/droptube-installs/<id>/ and are listed
-- in `photos`. Lists live in lib/droptube.ts.
--
-- Both PDFs are drawn from the row on demand, so no PDF is stored.
create table if not exists public.twistlok_surveys (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id) on delete cascade,
  site_number     text,
  store_name      text,
  site_address    text,
  sump_id         text,
  sump_type       text check (sump_type in ('fiberglass', 'plastic')),
  dim_a           text,   -- manhole opening I.D.
  dim_b           text,   -- bottom of manhole cover to top of sump riser
  dim_c           text,   -- bottom of manhole cover to top of sump canopy
  dim_d           text,   -- I.D. of sump opening (position 1)
  dim_e           text,   -- I.D. of sump opening (position 2)
  survey_by       text,
  survey_date     date not null default current_date,
  notes           text,
  contact_name    text,
  contact_address text,
  contact_city    text,
  contact_state   text,
  contact_zip     text,
  contact_phone   text,
  contact_email   text,
  signature       text,                                                    -- PNG data URL from the phone screen
  signed_at       timestamptz,
  status          text not null default 'draft' check (status in ('draft', 'complete')),
  completed_at    timestamptz,
  emailed_to      text,
  emailed_at      timestamptz,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists twistlok_surveys_company_idx on public.twistlok_surveys (company_id, survey_date desc);
create index if not exists twistlok_surveys_created_by_idx on public.twistlok_surveys (created_by);

create table if not exists public.droptube_installs (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id) on delete cascade,
  site_number     text,
  store_name      text,
  site_address    text,
  tank_label      text,
  brand           text check (brand in ('opw', 'defender', 'other')),
  model           text,
  install_date    date not null default current_date,
  installed_by    text,
  dim_a           text,   -- bottom of tank to sealing surface, inches
  total_gallons   text,   -- max gallons of tank
  ullage_gallons  text,   -- 93% ullage, gallons
  dim_b           text,   -- 93% ullage, inches from the tank chart
  checks          jsonb not null default '{}'::jsonb,                      -- { "valve_b": true, "seal_a": true, "bottom_gap": true }
  opw             jsonb not null default '{}'::jsonb,                      -- OPW 71SO worksheet: { "d": "...", "w": "...", ... }
  photos          jsonb not null default '[]'::jsonb,                      -- [{ "slot": "stick_a", "path": "..." }]
  notes           text,
  status          text not null default 'draft' check (status in ('draft', 'complete')),
  completed_at    timestamptz,
  emailed_to      text,
  emailed_at      timestamptz,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists droptube_installs_company_idx on public.droptube_installs (company_id, install_date desc);
create index if not exists droptube_installs_created_by_idx on public.droptube_installs (created_by);

-- Service role only, like the other Forms tables: every read and write goes through the server, which applies the
-- Forms rules (techs see their own, the construction office roles see all). No policies, so the browser cannot read them.
alter table public.twistlok_surveys enable row level security;
alter table public.droptube_installs enable row level security;
