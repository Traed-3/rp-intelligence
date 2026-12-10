-- Who to contact about a site, printed as Facility Contact on the hydro test report.
-- APPLIED 2026-12-10 via Supabase MCP. Trae, 12/10/26: "I have the contact for ALL sunocos" = John Muro, Sunoco's
-- 780 Maintenance Supervisor for MD, DC and VA (cell (484) 576-9449, john.muro@sunoco.com). Filled for the Sunoco sites in
-- those three states (SU-5201 is Glen Burnie, MD; its state reads "US"). Not the "Sunoco jobber" site (a dealer).
alter table public.con_sites add column if not exists facility_contact text;
comment on column public.con_sites.facility_contact is 'Who to contact about the site (customer side). Prints as Facility Contact on hydro test reports. Sunoco sites in MD / DC / VA = John Muro, Sunoco 780 Maintenance Supervisor (Trae, 2026-12-10).';
update public.con_sites set facility_contact = 'John Muro (Sunoco)'
where facility_contact is null
  and (store_brand = 'Sunoco' or (store_brand is null and site_number ilike 'SU-%'))
  and (state in ('MD', 'VA', 'DC') or (site_number = 'SU-5201' and zip = '21061'));
-- Trae, 12/10/26: "all 7-11's are going to be david arnette" (PG Region Gas & Environmental Compliance Manager,
-- (m) 757-506-9329, david.arnette@7-11.com). 7-Eleven / Speedway-branded sites, plus unbranded store numbers whose job says 7-Eleven.
-- Every other customer stays blank until Trae has a contact; the techs may leave the box blank.
with seven as (
  select s.id from public.con_sites s where s.store_brand ilike '7-Eleven%'
  union
  select s.id from public.con_sites s where s.store_brand is null and s.site_number ~ '^\d{5}$'
    and exists (select 1 from public.con_jobs j where j.site_id = s.id and j.gas_brand ilike '7%eleven%')
)
update public.con_sites set facility_contact = 'David Arnette (7-Eleven)' where id in (select id from seven) and facility_contact is null;
