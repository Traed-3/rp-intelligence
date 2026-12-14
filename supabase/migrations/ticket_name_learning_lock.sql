-- Security review follow-up (12/14/26). APPLIED 2026-12-14 via Supabase MCP.
--   * a per-person advisory lock, so two readers at once cannot both pass the 3-a-day cap
--   * learned entries the office deletes are marked removed (trigger below), so the same letters typed back in by hand count as
--     typed and are never dropped to make room
alter table public.company_lingo_learned add column if not exists removed_at timestamptz;

create or replace function public.company_lingo_learned_sync() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.contact_id is null then return new; end if;
  update company_lingo_learned l set removed_at = now()
   where l.company_id = new.company_id and l.contact_id = new.contact_id and l.removed_at is null
     and not exists (select 1 from unnest(string_to_array(coalesce(new.misreads, ''), ',')) x where upper(btrim(x)) = upper(l.token));
  return new;
end $$;
drop trigger if exists company_lingo_learned_sync on public.company_lingo;
create trigger company_lingo_learned_sync after update of misreads, contact_id on public.company_lingo
  for each row execute function public.company_lingo_learned_sync();
revoke all on function public.company_lingo_learned_sync() from public, anon, authenticated;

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
  -- one learner per person at a time, so the daily cap below cannot be raced
  perform pg_advisory_xact_lock(hashtextextended('lingo_learn:' || p_company::text || ':' || p_contact::text, 0));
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
  -- the reader sees 120 characters: make room by dropping the oldest entries that are still LEARNED (not removed by the office
  -- and typed back in); what a person typed always stays
  learned := array(select upper(token) from company_lingo_learned where company_id = p_company and contact_id = p_contact and removed_at is null);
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

  insert into company_lingo_learned (company_id, contact_id, token, doc_id) values (p_company, p_contact, tok, p_doc);
  update company_lingo set misreads = s, updated_at = now() where id = r_id;
  return tok;
end $$;

revoke all on function public.lingo_learn_misread(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.lingo_learn_misread(uuid, uuid, text, uuid) to service_role;
notify pgrst, 'reload schema';
