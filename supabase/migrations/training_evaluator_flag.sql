-- Foremen can sign hands-on evaluations (Trae, 12/04/26): there is no foreman role, so the office switches this on
-- per person on Training records. Office roles (lib/training.ts TRAINING_OFFICE_ROLES) can always sign one.
alter table public.profiles add column if not exists training_evaluator boolean not null default false;
