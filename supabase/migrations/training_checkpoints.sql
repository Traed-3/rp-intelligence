-- In-video questions (Trae, 12/04/26): a training video can stop at the end of a section and ask a question that has
-- to be answered right before it plays on (lib/training-quiz.ts TRAINING_CHECKPOINTS). This counts how many of a
-- video's stops the person has passed, in order; the server will not count watching past the next one.
alter table public.training_records add column if not exists checkpoints_passed integer not null default 0;
