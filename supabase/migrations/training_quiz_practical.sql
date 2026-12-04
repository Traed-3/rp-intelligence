-- Training quiz + hands-on evaluation (Trae, 12/04/26): a video can have a short quiz that has to be passed before
-- the person signs (lib/training-quiz.ts), and a hands-on evaluation that someone in the office fills in and signs
-- after watching the person run the machine. Both live on the same training_records row.
alter table public.training_records
  add column if not exists quiz_score          integer,
  add column if not exists quiz_total          integer,
  add column if not exists quiz_attempts       integer not null default 0,
  add column if not exists quiz_passed_at      timestamptz,
  add column if not exists practical_at        timestamptz,
  add column if not exists practical_by        uuid references public.profiles(id) on delete set null,
  add column if not exists practical_by_name   text,
  add column if not exists practical_signature text,      -- evaluator's signature, PNG data URL
  add column if not exists practical_machine   text,
  add column if not exists practical_notes     text,
  add column if not exists practical_items     jsonb;     -- the checklist lines the evaluator checked, word for word
