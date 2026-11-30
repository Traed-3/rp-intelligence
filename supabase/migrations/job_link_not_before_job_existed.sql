-- Receipts were landing on jobs that did not exist yet.
--
-- SU-700-26A (received 11/19/26) was showing a spill bucket bought 2/5/26 and caulk and diesel from 3/31/26: with
-- no SU-700 job from the spring in the app, con_pick_job_for_doc fell through to "the newest job at that site".
-- Those belonged to WOT0063070 and WOT0073106, finished and invoiced months earlier.
--
-- Now a job received more than 45 days after the paper's date is never picked. With no job left to pick, the
-- paper stays unassigned for a person to place instead of padding the wrong job's costs.

create or replace function con_pick_job_for_doc(p_company uuid, p_subject text, p_po text, p_day date, p_self uuid default null)
returns uuid
language plpgsql stable
set search_path = public
as $$
declare
  subj_keys text[] := con_doc_site_keys(p_subject);
  po_keys   text[] := con_doc_site_keys(p_po, true);
  keys text[];
  k text;
  job uuid;
  po_text text := coalesce(p_subject, '') || ' ' || coalesce(p_po, '');
  po text;
begin
  keys := subj_keys || po_keys;
  foreach k in array keys loop
    select j.id into job
    from con_jobs j
    left join lateral (
      select max(h.changed_at)::date as done_on from con_job_stage_history h where h.job_id = j.id and h.to_stage = 'complete'
    ) c on true
    where j.company_id = p_company and con_site_key(j.site_number) = k
      -- Paper can not be for a job that did not exist yet: skip a job that came in more than 45 days after the
      -- paper's date. Jobs copied in before July 2026 carry the day they were copied, not the day they came in,
      -- so they are left alone.
      and not (j.date_received is not null and j.date_received > p_day + 45 and j.created_at >= date '2026-07-01')
    order by
      -- the job's own PO number is on the paper
      (j.po_number is not null and length(btrim(j.po_number)) >= 4 and po_text ~ ('\m' || regexp_replace(btrim(j.po_number), '\D', '', 'g') || '\M')) desc,
      -- a job from the paper's own year: 33453-26 for a 2026 receipt, never 33453-16
      (coalesce(extract(year from j.date_received)::int,
                2000 + substring(j.job_number from '-(\d\d)[A-Z]*$')::int,
                extract(year from j.created_at)::int) = extract(year from p_day)::int) desc,
      -- it was open on the paper's date
      ((j.date_received is null or j.date_received <= p_day + 2)
        and (j.stage <> 'complete' or c.done_on is null or c.done_on >= p_day - 14)) desc,
      -- received before the paper's date at all
      (j.date_received is not null and j.date_received <= p_day + 2) desc,
      -- real work ahead of a quote request
      (j.stage not in ('quoting', 'on_hold')) desc,
      j.date_received desc nulls last,
      c.done_on desc nulls first,
      j.created_at desc
    limit 1;
    if job is not null then return job; end if;
  end loop;

  -- No site on it: follow the PO number.
  for po in select distinct (regexp_matches(po_text, '\m(2\d{4})\M', 'g'))[1] loop
    select j.id into job from con_jobs j
     where j.company_id = p_company and regexp_replace(coalesce(j.po_number, ''), '\D', '', 'g') = po
     order by j.date_received desc nulls last limit 1;
    if job is not null then return job; end if;

    select d.con_job_id into job
      from billing_inbox_documents d
     where d.company_id = p_company and d.con_job_id is not null
       and (p_self is null or d.id <> p_self)
       and (d.extracted->>'po_or_job') ~ ('\m' || po || '\M')
       and cardinality(con_doc_site_keys(d.subject)) > 0
     group by d.con_job_id
     order by count(*) desc
     limit 1;
    if job is not null then return job; end if;
  end loop;

  return null;
end
$$;

revoke all on function con_pick_job_for_doc(uuid, text, text, date, uuid) from public, anon, authenticated;
