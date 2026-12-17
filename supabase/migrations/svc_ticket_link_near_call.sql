-- A work order number written down wrong on a ticket (Trae, 12/8/26: "see if the work order was written down wrong
-- especially within that day or the previous day"). Same site, a call dispatched from three days before the ticket to
-- the day after, and a number within two digits of the one on the ticket. Only when exactly one call fits.
-- svc_ticket_link_jobs() runs this after the job rules and marks the ticket job_link_source = 'near_call'.
-- ('econ_mail' on a ticket = tied by hand from a search of econstruction mail.)
create or replace function public.svc_ticket_call_near_matches()
 returns table(doc_id uuid, call_id uuid)
 language sql stable security definer set search_path to 'public', 'extensions'
as $$
  with t as materialized (
    select d.id, d.company_id, regexp_replace(d.ticket_wo_number, '\D', '', 'g') wod,
           coalesce(d.work_date, (d.received_at at time zone 'America/New_York')::date) dt,
           coalesce(site_key(d.ticket_site), site_key(d.subject)) k
      from svc_work_order_documents d
     where d.work_order_id is null and d.con_job_id is null and d.duplicate_of is null
       and length(regexp_replace(coalesce(d.ticket_wo_number, ''), '\D', '', 'g')) between 5 and 10),
  w as materialized (
    select w.id, w.company_id, site_key(w.site_number) k, regexp_replace(w.portal_wo_number, '\D', '', 'g') wod,
           (w.dispatched_at at time zone 'America/New_York')::date dd
      from svc_work_orders w where w.portal_wo_number is not null and w.dispatched_at is not null)
  select t.id, min(w.id::text)::uuid
    from t join w on w.company_id = t.company_id and w.k = t.k
     and w.dd between t.dt - 3 and t.dt + 1 and levenshtein(w.wod, t.wod) <= 2
   group by t.id having count(distinct w.id) = 1
$$;
revoke all on function public.svc_ticket_call_near_matches() from public, anon, authenticated;

-- In svc_ticket_link_jobs(), after the svc_ticket_job_matches() step:
--   update svc_work_order_documents d set work_order_id = x.call_id, job_link_source = 'near_call'
--     from svc_ticket_call_near_matches() x
--    where d.id = x.doc_id and d.con_job_id is null and d.work_order_id is null;
