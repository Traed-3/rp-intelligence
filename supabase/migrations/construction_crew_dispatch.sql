-- ============================================================
-- Crew Dispatch (Trae, 12/04/26) — takes the place of the Smartsheet
-- "Construction Dispatcher 2.0": one row per crew per day (site, time to be
-- at the shop, lead, team, trucks, tools, instructions, goals). Pressing
-- Dispatch stamps dispatched_at and tells the crew.
-- People are stored as {name, email, profile_id} so a new hire who has no
-- login yet can still be put on a crew and emailed.
-- ============================================================

create table if not exists con_dispatches (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references companies(id) on delete cascade,
  dispatch_date    date not null,
  site_number      text not null default '',
  job_id           uuid references con_jobs(id) on delete set null,
  report_time      text,                                 -- "7:00" = time to be at the shop
  lead             jsonb,                                -- {name, email, profile_id}
  crew             jsonb not null default '[]'::jsonb,   -- [{name, email, profile_id}]
  equipment        text[] not null default '{}',
  tools            text[] not null default '{}',
  instructions     text,
  goals            text,
  foreman_reminder boolean not null default false,
  sort_order       integer not null default 0,
  dispatched_at    timestamptz,
  dispatched_by    uuid references profiles(id),
  created_by       uuid references profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()   -- set by the app, so "changed since it was sent" can be told
);
create index if not exists con_dispatches_day_idx on con_dispatches(company_id, dispatch_date);

-- Pick lists Peggy can add to: trucks/trailers/equipment, tools/parts/supplies, and people without a login.
create table if not exists con_dispatch_options (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  kind        text not null check (kind in ('equipment', 'tool', 'person')),
  label       text not null,
  detail      text,                                      -- person: email
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, kind, label)
);

alter table con_dispatches       enable row level security;
alter table con_dispatch_options enable row level security;

do $$
declare t text;
begin
  foreach t in array array['con_dispatches', 'con_dispatch_options'] loop
    execute format('drop policy if exists %I_read on %I', t, t);
    execute format('drop policy if exists %I_write on %I', t, t);
    execute format(
      'create policy %I_read on %I for select using (company_id = con_user_company_id() and con_can_read())', t, t);
    execute format(
      'create policy %I_write on %I for all using (company_id = con_user_company_id() and con_can_write()) with check (company_id = con_user_company_id() and con_can_write())', t, t);
  end loop;
end $$;

-- The lists as they stood in the Smartsheet on 12/04/26.
insert into con_dispatch_options (company_id, kind, label, sort_order)
select c.id, 'equipment', x.label, x.ord
from companies c, unnest(array[
  'LL12-DUMP','C3-CREW TRUCK','D4-DUMP','DT-DUMP Trailer','N14-FLAT','RR18-FLAT','E5-SPARE','P16-CLS','TT20-JBS','NN14-GB',
  'O15-TJD','Q17-MNB','X24-SPARE','R18-SPARE','Z26-SPARE','VAC TRAILER','MINI EXCAVATOR','SCISSOR LIFT','NONE',
  'Backpack Blower - Toro','Concrete Saw #1 - Hilti','Concrete Saw #2 - Hilti','Concrete Saw #3 - Hilti','Concrete Saw #4 - Stihl',
  'Concrete Saw Milwaukee w/back pack','Concrete Saw Walk Behind - ECO','Concrete Electric Mixer','Conduit Locator','Dispenser Trailer',
  'Electric Conduit Bender','Electrical Trailer','Job Trailer','Water TRAILER','Wooden Bobcat Trailer','Fence Trailer','Generator - Grey',
  'Intrinsically Safe Blower - Black','Intrinsically Safe Blower/Heater - Yellow','Intrinsically Safe Blower/Heater - NEW',
  'Milwaukee Jackhammer','P185 Air Compressor','Pressure Washer - Hot Water','Pressure Washer - 4200 PSI Dewalt',
  'Pressure Washer - 3000 PSI Dewalt','Pressure Washer - 2800 PSI Troy Built'
]) with ordinality as x(label, ord)
on conflict do nothing;

insert into con_dispatch_options (company_id, kind, label, sort_order)
select c.id, 'tool', x.label, x.ord
from companies c, unnest(array[
  'Canopy','Carpet','Caution Barrels and tire weights','Caution Cones','Chain Vice','Chain Wrench','Concrete Blankets',
  'Concrete Finishing Tools','Conduit Locator','Drop Tube puller','Drop Tube tool','Fence Panels','Flexworks Bag - Black and Yellow',
  'Fiberglass Taper/Scarfer Machine-Smith','Fiberglass Taper/Scarfer Machine-Ameron','Fiberglass Taper/Scarfer Hand Ratchet',
  'Ground Tools','Intrinsically Safe Blower','Intrinsically Safe Heater','Rebar','Rebar Chairs','Rebar Cutter','Rebar Ties',
  'Shear Valve Remover Tool','Swage machine','NOV Taper Machine','NOV Taper Trench Attachment','Tarps','Testing Rigs/Packout',
  'Water Hose','Water Trailer','Ladder'
]) with ordinality as x(label, ord)
on conflict do nothing;

-- People with no login yet (new hires) are added on the page ("New hire"), not here.
