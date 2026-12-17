-- The site file: what 7-Eleven's Titan (S.E.E.D.S., 7-eleven.mytitan.net) holds for a store, added 2026-12-17.
--
-- Trae, 12/17/26: "starting with facility info, ATG details, and as built drawings and close out packages and facility
-- photos would be fantastic" + "you might need to add a section or add fields in the site file in rpintel to hold everthing".
-- Loaded by scripts/import-titan-sites.mts from the pulls in ~/rps-titan (Trae's own Titan sign-in; Titan has no key
-- for the app, so nothing refreshes on its own). Shown on the site page /construction/sites/<site number>.
--
-- con_site_titan: one row per Titan facility (a store can have two). The columns the page shows are cleaned out of
-- Titan's answers; `raw` keeps every answer as Titan gave it, so nothing is lost.
create table if not exists public.con_site_titan (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete cascade,
  site_number        text not null,                                  -- "41812"
  site_key           text generated always as (public.con_site_key(site_number)) stored,
  titan_facility_id  integer not null,                               -- Titan's FacilityId (80892)
  state_facility_id  text,                                           -- as Titan prints it: "3-044350"
  facility           jsonb not null default '{}'::jsonb,             -- name, status, address, county, phone, email, lat/lng, franchisee ...
  tanks              jsonb not null default '[]'::jsonb,             -- every tank Titan lists, removed ones included
  atg                jsonb,                                          -- console: model, serial, location, install, connection, notes
  release_detection  jsonb,                                          -- tank + piping methods, wells, spill / overfill, corrosion
  contacts           jsonb not null default '[]'::jsonb,             -- 7-Eleven's people for the store: [{role, name, email, phone}]
  raw                jsonb not null default '{}'::jsonb,             -- tankInfo, facilityinfo, atg, rd, vr exactly as Titan answered
  pulled_at          timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (company_id, titan_facility_id)
);
create index if not exists con_site_titan_site_idx on public.con_site_titan (company_id, site_key);
alter table public.con_site_titan enable row level security;   -- service role only

-- con_site_files: documents and pictures kept on a site (not on a job). First source: Titan E-Files in the folders
-- As Built Drawings, Close-out package and Facility Photos. Files live in the private construction-docs bucket under
-- <company>/site-files/<site key>/; `thumb_path` = a small JPEG for pictures.
create table if not exists public.con_site_files (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  site_number   text not null,
  site_key      text generated always as (public.con_site_key(site_number)) stored,
  kind          text not null check (kind in ('as_built', 'closeout', 'photo', 'other')),
  source        text not null default 'titan' check (source in ('titan', 'upload')),
  title         text,                                                -- Titan's description
  file_name     text not null,
  file_path     text not null,
  thumb_path    text,
  content_type  text,
  size_bytes    bigint,
  file_date     date,                                                -- the date Titan files it under
  folder        text,                                                -- Titan's E-Files folder name
  external_id   text,                                                -- Titan E-File id (one file per id)
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index if not exists con_site_files_ext_idx on public.con_site_files (company_id, source, external_id) where external_id is not null;
create index if not exists con_site_files_site_idx on public.con_site_files (company_id, site_key, kind);
alter table public.con_site_files enable row level security;   -- service role only
