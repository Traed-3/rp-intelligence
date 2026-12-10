-- The store's own phone number (Trae, 12/10/26: the hydro test PDF was not printing the site's phone).
-- APPLIED 2026-12-10 via Supabase MCP. Loaded the same day for 426 of 815 sites from the 7-Eleven store directory,
-- Trae's site contact cards and the store directory (con_directory_sites); only where the site had none.
alter table public.con_sites add column if not exists phone text;
comment on column public.con_sites.phone is 'The store''s own phone number. Prints as the facility contact phone on hydro test reports. Loaded 2026-12-10 from the store directories and Trae''s site contact cards.';
