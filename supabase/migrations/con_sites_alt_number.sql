-- A site can go by a second number (Trae, 12/8/26: "as long as the alias is listed and searchable you can change it").
-- Example: the Exxon at 6971 Baltimore Annapolis Blvd is store 39197 in the 7-Eleven directory and 11009 on the Master Schedule.
alter table public.con_sites add column if not exists alt_number text;
comment on column public.con_sites.alt_number is 'Other number(s) this site goes by (old store number, the number a customer or the Master Schedule uses). Shown and searchable in Site Lookup; jobs filed under it count toward this site.';
