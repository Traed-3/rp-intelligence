-- Limits on what the ticket reader may learn (security review, 12/14/26). APPLIED 2026-12-14 via Supabase MCP.
-- The outside check (the crew member who emailed the ticket) rests on the email's From address, so learning is kept small and undoable:
--   * never another person's initials, former crew included
--   * at most 3 new entries per person in 24 hours (company_lingo_learned is the log, with the ticket that taught each one)
--   * to stay within the 120 characters the reader sees, only the oldest LEARNED entries are dropped; what a person typed always stays
create table if not exists public.company_lingo_learned (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  contact_id uuid not null references public.con_contacts(id) on delete cascade,
  token text not null,
  doc_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists company_lingo_learned_contact_idx on public.company_lingo_learned (company_id, contact_id, created_at desc);
alter table public.company_lingo_learned enable row level security;
revoke all on public.company_lingo_learned from anon, authenticated;

drop function if exists public.lingo_learn_misread(uuid, uuid, text);

create or replace function public.lingo_learn_misread(p_company uuid, p_contact uuid, p_token text, p_doc uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  c record;
  r_id uuid;
  r_misreads text;
  tok text := upper(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g'));
  term_text text;
  list text[];
  learned text[];
  s text;
  i int;
  dropped boolean;
begin
  if length(tok) < 2 or length(tok) > 6 then return null; end if;
  select id, name, initials, alt_initials, title into c
    from con_contacts where id = p_contact and company_id = p_company and initials is not null;
  if not found then return null; end if;
  if tok = upper(c.initials) or tok = any (select upper(a) from unnest(coalesce(c.alt_initials, '{}')) a) then return null; end if;
  -- anyone else's initials, former people included, are never learned as this person's misread
  if exists (select 1 from con_contacts o where o.company_id = p_company and o.id <> p_contact and o.initials is not null
             and (upper(o.initials) = tok or tok = any (select upper(a) from unnest(coalesce(o.alt_initials, '{}')) a))) then return null; end if;
  -- at most 3 new entries per person a day, so one run of bad mail cannot flood the list
  if (select count(*) from company_lingo_learned where company_id = p_company and contact_id = p_contact and created_at > now() - interval '24 hours') >= 3 then
    return null;
  end if;

  select id, misreads into r_id, r_misreads from company_lingo where company_id = p_company and contact_id = p_contact for update;
  if r_id is null then
    term_text := upper(c.initials) || coalesce(' / ' || nullif(array_to_string(c.alt_initials, ' / '), ''), '');
    select id, misreads into r_id, r_misreads from company_lingo
      where company_id = p_company and contact_id is null and lower(term) = lower(term_text) for update;
    if r_id is not null then
      update company_lingo set contact_id = p_contact where id = r_id;
    else
      insert into company_lingo (company_id, term, meaning, category, contact_id)
      values (p_company, term_text,
              btrim(regexp_replace(c.name, '"[^"]*"\s*', '', 'g')) || coalesce(' (' || c.title || ')', '') || ' - initials in the mechanic / helper box',
              'people', p_contact)
      on conflict do nothing
      returning id, misreads into r_id, r_misreads;
      if r_id is null then return null; end if;
    end if;
  end if;

  list := array(select btrim(x) from unnest(string_to_array(coalesce(r_misreads, ''), ',')) x where btrim(x) <> '');
  if exists (select 1 from unnest(list) x where upper(x) = tok) then return null; end if;
  list := list || tok;
  s := array_to_string(list, ', ');
  -- the reader sees 120 characters: make room by dropping the oldest LEARNED entries only; what a person typed always stays
  learned := array(select upper(token) from company_lingo_learned where company_id = p_company and contact_id = p_contact);
  while length(s) > 120 loop
    dropped := false;
    for i in 1 .. array_length(list, 1) - 1 loop
      if upper(list[i]) = any (learned) then
        list := list[1:i-1] || list[i+1:array_length(list, 1)];
        dropped := true;
        exit;
      end if;
    end loop;
    if not dropped then return null; end if;
    s := array_to_string(list, ', ');
  end loop;

  update company_lingo set misreads = s, updated_at = now() where id = r_id;
  insert into company_lingo_learned (company_id, contact_id, token, doc_id) values (p_company, p_contact, tok, p_doc);
  return tok;
end $$;

revoke all on function public.lingo_learn_misread(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.lingo_learn_misread(uuid, uuid, text, uuid) to service_role;
notify pgrst, 'reload schema';
