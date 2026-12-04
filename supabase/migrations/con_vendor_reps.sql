-- Sales reps for a vendor (Trae, 12/4/26): one vendor can have several reps, each covering a territory.
-- Shown on the concrete vendor lookup card and the vendor page. Already applied to production 12/4/26; additive only.
create table if not exists con_vendor_reps (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  vendor_id uuid not null references con_vendors(id) on delete cascade,
  name text not null,
  title text,
  territory text,      -- "Page and Shenandoah counties"
  phone text,
  email text,
  note text,           -- "Set up our account 4/2021"
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists con_vendor_reps_vendor_idx on con_vendor_reps (vendor_id);
create index if not exists con_vendor_reps_company_idx on con_vendor_reps (company_id);
alter table con_vendor_reps enable row level security;   -- server reads it with the admin client only
