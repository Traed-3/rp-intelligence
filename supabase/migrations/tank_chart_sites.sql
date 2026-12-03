-- Which sites use which tank chart (Forms -> Tank Charts), added 2026-12-03.
--
-- Many to many: one chart can serve many sites, and a site has one chart per tank. A link is made by hand on the
-- chart's page, or by itself when a Droptube Installation is saved with a chart chosen (source 'droptube').
-- `site_key` is con_site_key(site_number), the one spelling of a site ("SU -1800" = "SU-1800" = SU1800), so a link
-- is found however the number was typed. Rules live in lib/tank-chart-sites.ts.
create table if not exists public.tank_chart_sites (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id) on delete cascade,
  tank_chart_id       uuid not null references public.tank_charts(id) on delete cascade,
  site_number         text not null,                                   -- as picked / typed: "34006", "SU-13400"
  site_key            text generated always as (public.con_site_key(site_number)) stored,
  tank_label          text,                                            -- "Tank 2 PUL"; blank = the site in general
  source              text not null default 'manual' check (source in ('manual', 'droptube', 'upload')),
  droptube_install_id uuid references public.droptube_installs(id) on delete set null,
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now()
);
-- One link per chart + site + tank.
create unique index if not exists tank_chart_sites_one_idx on public.tank_chart_sites (tank_chart_id, site_key, lower(coalesce(tank_label, '')));
create index if not exists tank_chart_sites_site_idx on public.tank_chart_sites (company_id, site_key);
create index if not exists tank_chart_sites_install_idx on public.tank_chart_sites (droptube_install_id) where droptube_install_id is not null;

-- Service role only, like the other Forms tables.
alter table public.tank_chart_sites enable row level security;

-- Charts already used on a droptube installation are linked to that installation's site.
insert into public.tank_chart_sites (company_id, tank_chart_id, site_number, tank_label, source, droptube_install_id, created_by)
select d.company_id, d.tank_chart_id, btrim(d.site_number), nullif(btrim(d.tank_label), ''), 'droptube', d.id, d.created_by
from public.droptube_installs d
where d.tank_chart_id is not null and public.con_site_key(d.site_number) is not null
on conflict do nothing;
