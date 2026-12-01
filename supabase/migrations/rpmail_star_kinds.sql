-- RPMail: which of Gmail's stars or marks a starred message carries (Trae, 11/30/26: "in the gmail system there are
-- purple yellow and red stars along with exclamation points etc - I need rpmail to reflect each one of these used").
-- Gmail does not hand this out with a message; RPMail reads it with Gmail's search (has:purple-question …) and keeps it
-- here. Empty means a plain star (or none). Only the twelve names Gmail uses are allowed.
alter table public.rpmail_messages add column if not exists star_kind text;
alter table public.rpmail_messages drop constraint if exists rpmail_messages_star_kind_check;
alter table public.rpmail_messages add constraint rpmail_messages_star_kind_check check (star_kind is null or star_kind in (
  'yellow-star', 'orange-star', 'red-star', 'purple-star', 'blue-star', 'green-star',
  'red-bang', 'orange-guillemet', 'yellow-bang', 'green-check', 'blue-info', 'purple-question'));
