-- The state's UST facility ID (VA DEQ tank facility ID / MDE / WVDEP) and county for a site, so the hydro test form fills
-- them in (lib/facility-id.ts). APPLIED 2026-12-10 via Supabase MCP. ~700 VA / MD / WV sites were filled that day from
-- VA DEQ's daily "Registered Petroleum Tank Facilities" layer and EPA's UST Finder, matched by street address.
alter table public.con_sites add column if not exists state_facility_id text;
alter table public.con_sites add column if not exists county text;
comment on column public.con_sites.state_facility_id is 'State UST facility ID: VA DEQ tank facility ID, MDE facility ID or WVDEP facility ID (no state prefix).';
