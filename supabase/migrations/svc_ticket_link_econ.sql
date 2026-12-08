-- Tickets with no work order on them: check econstruction for the job (Trae, 12/8/26).
--
-- The hourly linker only tied a ticket to a construction job when the work order number written on it matched the
-- job's exactly, so every ticket without a number (and every misread number) sat in the log as "Not tied to a call".
-- The crews email a typed update to econstruction for each day on a job, and those are already filed on the job
-- (con_daily_updates, source gmail_update). So a ticket is now also tied to a job when:
--   near_wo     - same site, and the number on the ticket is within two characters of the job's (a misread digit)
--   econ_update - same site, and an econstruction update for exactly one job on that day (a day either side allowed)
--   crew_site   - no number on the ticket, sent by a construction crew member, and exactly one job at that site
--                 it could be (came in during the four months before the ticket, or is still open)
-- `job_link_source` records which rule tied it ('wo' = the number matched, 'manual' = someone picked the job).

create extension if not exists fuzzystrmatch with schema extensions;

alter table public.svc_work_order_documents add column if not exists job_link_source text;

-- "SU 720" -> su-720, "Handy Mart #14" -> handy mart 14, "36081 2x2.25" -> 36081. ZIP codes are dropped first so an
-- address never reads as a store number.
create or replace function public.site_key(txt text) returns text language sql immutable as $$
  select lower(coalesce(
    'su-' || (regexp_match(s, '\mSU\s*-?\s*(\d{3,5})\M', 'i'))[1],
    (select m[1] || ' ' || m[2] from regexp_match(s, '\m(wawa|sheetz|global|royal farms|handy mart)\s*#?\s*0*(\d{2,5})\M', 'i') m),
    (regexp_match(s, '(?<!\d)(\d{5})(?!\d)'))[1]))
  from (select regexp_replace(coalesce(txt, ''), '\m(VA|MD|WV|PA|DC|DE|NC)\.?,?\s+\d{5}(-\d{4})?\M', ' ', 'gi') s) x
$$;

create or replace function public.svc_ticket_job_matches()
 returns table(doc_id uuid, job_id uuid, source text)
 language sql stable security definer set search_path to 'public', 'extensions'
as $$
  with t as materialized (
    select d.id, d.company_id, lower(d.sender_email) snd,
           (select x from (select regexp_replace(coalesce(d.ticket_wo_number, ''), '\D', '', 'g') x) y where length(x) between 5 and 10) wod,
           d.work_date wd, (d.received_at at time zone 'America/New_York')::date rd,
           coalesce(site_key(d.ticket_site), site_key(d.subject)) k
      from svc_work_order_documents d
     where d.con_job_id is null and d.work_order_id is null and d.duplicate_of is null),
  j as materialized (
    select distinct x.id, x.company_id, x.date_received, x.stage, x.wods, x.k from (
      select c.id, c.company_id, c.date_received, c.stage,
             array(select regexp_replace(mm[1], '\D', '', 'g') from regexp_matches(coalesce(c.work_order_number, ''), '((?:WOT|FWKD|INC)\s*-?\s*\d{5,9})', 'gi') mm) wods,
             unnest(array[site_key(p), site_key(coalesce(c.gas_brand, '') || ' ' || p)]) k
        from con_jobs c, regexp_split_to_table(c.site_number, '\s*/\s*') p) x
     where x.k is not null),
  crew as (
    select lower(source_refs->>'from_email') e from con_daily_updates
     where source = 'gmail_update' and work_date > current_date - 180 group by 1 having count(*) >= 3),
  u as materialized (
    select distinct u.job_id, u.work_date, j.k, j.company_id, j.wods from con_daily_updates u join j on j.id = u.job_id),
  near as (
    select t.id, min(j.id::text)::uuid job, count(distinct j.id) c
      from t join j on j.k = t.k and j.company_id = t.company_id
     where t.wod is not null and exists (select 1 from unnest(j.wods) w where levenshtein(w, t.wod) <= 2)
     group by 1),
  econ as (
    select t.id, min(u.job_id::text)::uuid job, count(distinct u.job_id) c
      from t join u on u.k = t.k and u.company_id = t.company_id
       and (u.work_date between t.wd - 1 and t.wd + 1 or u.work_date between t.rd - 1 and t.rd + 1)
     -- a ticket carrying a clearly different work order number is a different call, even on the same day
     where t.wod is null or cardinality(u.wods) = 0 or exists (select 1 from unnest(u.wods) w where levenshtein(w, t.wod) <= 2)
     group by 1),
  solo as (
    select t.id, min(j.id::text)::uuid job, count(distinct j.id) c
      from t join j on j.k = t.k and j.company_id = t.company_id
       -- every job the ticket could belong to: one that came in during the four months before it, or one still open
       and ((j.date_received is not null and coalesce(t.wd, t.rd) between j.date_received - 2 and j.date_received + 120)
         or (j.stage <> 'complete' and (j.date_received is null or j.date_received <= coalesce(t.wd, t.rd) + 2)))
     where t.wod is null and t.snd in (select e from crew)
     group by 1)
  select t.id, coalesce(n.job, e.job, s.job),
         case when n.job is not null then 'near_wo' when e.job is not null then 'econ_update' else 'crew_site' end
    from t
    left join near n on n.id = t.id and n.c = 1
    left join econ e on e.id = t.id and e.c = 1
    left join solo s on s.id = t.id and s.c = 1
   where coalesce(n.job, e.job, s.job) is not null
$$;
revoke all on function public.svc_ticket_job_matches() from public, anon, authenticated;

create or replace function public.svc_ticket_link_jobs()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare n int := 0; m int;
begin
  -- A ticket whose work order number is on a construction job belongs to that job.
  update svc_work_order_documents d set con_job_id = j.id, job_link_source = 'wo'
    from con_jobs j
   where d.con_job_id is null and j.company_id = d.company_id
     and upper(regexp_replace(d.ticket_wo_number, '[^A-Za-z0-9]', '', 'g')) ~ '^(WOT|FWKD|INC)\d{6,9}$'
     and position(upper(regexp_replace(d.ticket_wo_number, '[^A-Za-z0-9]', '', 'g')) in upper(coalesce(j.work_order_number, ''))) > 0;
  get diagnostics m = row_count; n := n + m;
  -- ...and to its service call, when the email subject did not carry the number.
  update svc_work_order_documents d set work_order_id = w.id
    from svc_work_orders w
   where d.work_order_id is null and w.company_id = d.company_id
     and d.ticket_wo_number ~* '^(WOT|FWKD|INC)\d{6,9}$'
     and (upper(w.portal_wo_number) = upper(d.ticket_wo_number) or upper(w.incident_number) = upper(d.ticket_wo_number));
  get diagnostics m = row_count; n := n + m;
  -- No work order on the ticket (or a misread one): check econstruction for the job.
  update svc_work_order_documents d set con_job_id = x.job_id, job_link_source = x.source
    from svc_ticket_job_matches() x
   where d.id = x.doc_id and d.con_job_id is null and d.work_order_id is null;
  get diagnostics m = row_count; n := n + m;
  -- copies follow their original
  update svc_work_order_documents c set work_order_id = coalesce(c.work_order_id, o.work_order_id), con_job_id = coalesce(c.con_job_id, o.con_job_id)
    from svc_work_order_documents o
   where c.duplicate_of = o.id and ((c.work_order_id is null and o.work_order_id is not null) or (c.con_job_id is null and o.con_job_id is not null));
  return n;
end $function$;
