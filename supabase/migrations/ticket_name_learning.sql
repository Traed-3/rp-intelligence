-- The ticket reader learns how each person's initials get misread.
-- A Words & Lingo "people" row is tied to the person's contact card, and lingo_learn_misread() adds one
-- misread to that row's "misread as" list. The reader calls it only when the read is confirmed by who
-- emailed the ticket in (lib/ticket-names.ts); the office sees and can edit every entry in Words & Lingo.

alter table public.company_lingo add column if not exists contact_id uuid references public.con_contacts(id) on delete set null;
create unique index if not exists company_lingo_contact_idx on public.company_lingo (company_id, contact_id) where contact_id is not null;

create or replace function public.lingo_learn_misread(p_company uuid, p_contact uuid, p_token text)
returns text language plpgsql security definer set search_path = public as $$
declare
  c record;
  r_id uuid;
  r_misreads text;
  tok text := upper(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g'));
  term_text text;
  list text[];
  s text;
begin
  if length(tok) < 2 or length(tok) > 6 then return null; end if;
  select id, name, initials, alt_initials, title into c
    from con_contacts where id = p_contact and company_id = p_company and initials is not null;
  if not found then return null; end if;
  -- the person's own initials are not a misread
  if tok = upper(c.initials) or tok = any (select upper(a) from unnest(coalesce(c.alt_initials, '{}')) a) then return null; end if;
  -- someone else's initials are never learned as this person's misread
  if exists (select 1 from con_contacts o where o.company_id = p_company and o.id <> p_contact and o.is_active and o.initials is not null
             and (upper(o.initials) = tok or tok = any (select upper(a) from unnest(coalesce(o.alt_initials, '{}')) a))) then return null; end if;

  select id, misreads into r_id, r_misreads from company_lingo where company_id = p_company and contact_id = p_contact for update;
  if r_id is null then
    term_text := upper(c.initials) || coalesce(' / ' || nullif(array_to_string(c.alt_initials, ' / '), ''), '');
    -- a row already typed for these initials and not tied to anyone yet is adopted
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
  -- the reader sees 120 characters of the list: the oldest entries drop off first
  while length(s) > 120 and array_length(list, 1) > 1 loop
    list := list[2:array_length(list, 1)];
    s := array_to_string(list, ', ');
  end loop;
  update company_lingo set misreads = s, updated_at = now() where id = r_id;
  return tok;
end $$;

revoke all on function public.lingo_learn_misread(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.lingo_learn_misread(uuid, uuid, text) to service_role;
