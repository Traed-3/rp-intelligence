-- Crew Dispatch: CC the alert to office staff and managers picked on the card (Trae, 12/8/26).
-- [{name, email, profile_id}], same shape as lead / crew.
alter table con_dispatches add column if not exists cc jsonb not null default '[]'::jsonb;
