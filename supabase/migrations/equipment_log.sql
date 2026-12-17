-- Trailer & Equipment Log (Trae, 2026-12-17): "etrailerlog@gmail.com ... is where the PTI inspections should be sent when
-- they are filled out. I would also like to incorporate the data into this so we know where these are and who took them."
--
-- One row per trailer / skid steer / truck named in a Trailer Log email (or a pre-trip finished in the app, or the office
-- marking one by hand). The current place of a trailer = its newest 'out' or 'in' row. Rules: lib/equipment-log.ts.
--   kind  out  = taken out (Peggy's subject "BC1-34516-O": unit - job - O)
--         in   = brought back ("... - I", "IN")
--         pti  = a pre-trip inspection with no out/in on it (truck PTIs, "R18-PTI-TJD")
--         note = anything else about the unit ("T642-Bobcat binder not secured properly"); never moves it
-- An email that names no unit gets one row with asset_id NULL and `review` set, so it is read once and the office sees it.
create table if not exists public.equipment_moves (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  asset_id       uuid references public.assets(id) on delete set null,
  unit_text      text,                                   -- the unit as written ("074", "bc1")
  kind           text not null check (kind in ('out', 'in', 'pti', 'note')),
  site           text,                                   -- store / job as written or read off the subject ("34516", "SU-8001")
  with_asset_id  uuid references public.assets(id) on delete set null,   -- the truck pulling it, when the subject names one
  person_id      uuid references public.profiles(id) on delete set null,
  person_name    text,
  person_email   text,
  happened_at    timestamptz not null,
  source         text not null check (source in ('email', 'app', 'office')),
  source_key     text unique,                            -- email: 'gmail:<mailbox>:<message>:<asset or none>'
  mailbox_id     uuid references public.rpmail_mailboxes(id) on delete set null,
  gmail_id       text,
  thread_id      text,
  subject        text,
  snippet        text,
  has_att        boolean not null default false,
  pretrip_id     uuid references public.pretrip_inspections(id) on delete set null,
  review         text,                                   -- why the office should look (NULL = read cleanly)
  dismissed_at   timestamptz,                            -- set aside: not about a trailer / piece of equipment
  set_by         uuid references public.profiles(id) on delete set null,   -- the office fixed this row by hand; a re-read keeps it
  set_at         timestamptz,
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists equipment_moves_asset_idx on public.equipment_moves (asset_id, happened_at desc);
create index if not exists equipment_moves_company_idx on public.equipment_moves (company_id, happened_at desc);
create index if not exists equipment_moves_gmail_idx on public.equipment_moves (mailbox_id, gmail_id);
create index if not exists equipment_moves_review_idx on public.equipment_moves (company_id) where review is not null and dismissed_at is null;

-- Service role only (every read goes through the server, which applies the page's rules).
alter table public.equipment_moves enable row level security;

-- The pre-trip sheet asks where the trailer is going and whether it is going out or coming back, so a PTI finished in
-- the app moves the trailer by itself (and the Trailer Log email it sends carries Peggy's subject "T642-34516-O").
alter table public.pretrip_inspections add column if not exists site text;
alter table public.pretrip_inspections add column if not exists direction text check (direction in ('out', 'in'));
