-- The facility contact's own phone (Trae, 12/10/26: "you were right on the phone number - its for the facilty contact"; and
-- "after John Muro there is a (Sunoco) after it - I want that removed"). APPLIED 2026-12-10 via Supabase MCP.
-- The hydro report's Phone (beside Facility Contact) is now the contact's phone; con_sites.phone stays as the store's number.
alter table public.con_sites add column if not exists facility_contact_phone text;
comment on column public.con_sites.facility_contact_phone is 'The facility contact''s own phone. Prints as Phone beside Facility Contact on hydro test reports (Trae, 2026-12-10: the phone is for the facility contact, not the store).';
comment on column public.con_sites.phone is 'The store''s own phone number (reference only; the hydro report prints the facility contact''s phone, con_sites.facility_contact_phone).';
update public.con_sites set facility_contact = 'John Muro', facility_contact_phone = coalesce(facility_contact_phone, '(484) 576-9449') where facility_contact = 'John Muro (Sunoco)';
update public.con_sites set facility_contact = 'David Arnette', facility_contact_phone = coalesce(facility_contact_phone, '(757) 506-9329') where facility_contact = 'David Arnette (7-Eleven)';
