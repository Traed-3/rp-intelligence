-- Tank chart library (Forms -> Tank Charts), added 2026-12-03 for the Droptube Installation form.
--
-- One row per CHART (one tank size). A file can hold several charts, so several rows may share a file_path.
-- `points` is the chart itself, [[inches, gallons], ...], read off the file by the reader or typed in; it is what
-- lets the droptube form find the inches for the 93% gallons. Files sit in the private `construction-docs` bucket
-- under <company>/tank-charts/. Lists and rules live in lib/tank-charts.ts.
create table if not exists public.tank_charts (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  title            text not null,
  manufacturer     text,
  capacity_gallons numeric,                                    -- max gallons of the tank; what the search matches on
  diameter_in      numeric,
  length_in        numeric,
  points           jsonb not null default '[]'::jsonb,         -- [[inches, gallons], ...]
  file_path        text,
  file_name        text,
  page             integer,                                    -- page of the file this chart is on, when known
  read_status      text not null default 'unread' check (read_status in ('unread', 'reading', 'read', 'failed', 'manual')),
  read_note        text,
  notes            text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists tank_charts_company_capacity_idx on public.tank_charts (company_id, capacity_gallons);

-- Which chart the tech used for B on a droptube installation.
alter table public.droptube_installs add column if not exists tank_chart_id uuid references public.tank_charts(id) on delete set null;

-- Service role only, like the other Forms tables.
alter table public.tank_charts enable row level security;
