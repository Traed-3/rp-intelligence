-- Links found in old paperwork (Dropbox folders, saved emails, econstruction Sent mail), added 2026-12-03.
-- source 'import' = recorded from a document, not by a person or a droptube; `note` says where it was found.
alter table public.tank_chart_sites drop constraint if exists tank_chart_sites_source_check;
alter table public.tank_chart_sites add constraint tank_chart_sites_source_check check (source in ('manual', 'droptube', 'upload', 'import'));
alter table public.tank_chart_sites add column if not exists note text;
