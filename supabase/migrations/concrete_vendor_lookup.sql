-- Concrete Vendor Lookup (Trae, 12/4/26): type a site number, an address or a city and see the concrete
-- vendors for that area. Needs to know where each vendor is and where we have used them before.
-- Already applied to production on 12/4/26; additive only.

alter table con_vendors
  add column if not exists subtype text,          -- Ready mix / Volumetric (mixed on site) / Concrete sub (place & finish) …
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists zip text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists service_area text;

-- One row per time a vendor was used (or quoted) on a job, backfilled from old receipts and job folders.
create table if not exists con_vendor_usage (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  vendor_id uuid not null references con_vendors(id) on delete cascade,
  site_number text,
  site_address text,
  lat double precision,
  lng double precision,
  used_on date,
  summary text,
  amount numeric,
  unit_price numeric,
  unit text,
  source text,
  created_at timestamptz not null default now()
);
create index if not exists con_vendor_usage_vendor_idx on con_vendor_usage (vendor_id);
create index if not exists con_vendor_usage_company_idx on con_vendor_usage (company_id);
alter table con_vendor_usage enable row level security;   -- server reads it with the admin client only

-- Where each site is, filled in the first time the site is looked up so the next lookup is instant.
alter table con_sites add column if not exists lat double precision, add column if not exists lng double precision;
