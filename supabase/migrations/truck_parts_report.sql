-- Truck parts report (Trae, 12/11/26: "I want the truck parts report in rpintel - and if there are parts that cannot be
-- read or theres an issue I want a way for her to be able to see that and fix them by looking at ticket").
-- Fixes are made on the ticket itself (svc_work_order_documents), so the log, the call page and the report all agree.

-- Who fixed the parts list by hand. While parts_edited_at is set the ticket reader never overwrites `parts` on a re-read.
alter table public.svc_work_order_documents add column if not exists parts_edited_at timestamptz;
alter table public.svc_work_order_documents add column if not exists parts_edited_by uuid;
-- "Parts are right": the ticket's part lines leave the Needs fixing list even when a part is not in the parts list.
alter table public.svc_work_order_documents add column if not exists parts_checked_at timestamptz;
alter table public.svc_work_order_documents add column if not exists parts_checked_by uuid;
-- Whose parts these are, set by hand: 'p:<profile id>' or 't:<svc_technicians id>'. Null = worked out (mailbox, truck, name).
alter table public.svc_work_order_documents add column if not exists parts_person text;

-- One spelling of a part number for matching (same rule as normPN in lib/billing-inbox-sync.ts):
-- upper case, a 3-letter vendor prefix dropped (VDR-794380-208 = 794380208), only letters and digits.
create or replace function public.rps_norm_pn(p text) returns text
language sql immutable parallel safe as $$
  select regexp_replace(regexp_replace(upper(coalesce(p, '')), '^[A-Z]{3}-(?=[A-Z0-9])', ''), '[^A-Z0-9]', '', 'g')
$$;

create index if not exists parts_company_norm_pn_idx on public.parts (company_id, public.rps_norm_pn(part_number)) where active;

-- Every part line on every ticket (forwarded copies left out), with the parts-list match:
-- the part picked by hand (part_id on the line) first, else the same part number. Priced parts win a tie.
create or replace function public.ticket_part_lines(p_company uuid, p_doc uuid default null)
returns table (
  doc_id uuid, line_no int, qty numeric, description text, part_number text, source text, part_id uuid,
  cat_part_number text, cat_description text, sell_price numeric, unit_cost numeric
)
language sql stable as $$
  select d.id, e.ord::int,
         case when jsonb_typeof(e.p->'qty') = 'number' then (e.p->>'qty')::numeric end,
         e.p->>'description', nullif(btrim(e.p->>'part_number'), ''), e.p->>'source',
         coalesce(byid.id, bypn.id),
         coalesce(byid.part_number, bypn.part_number), coalesce(byid.description, bypn.description),
         coalesce(byid.sell_price, bypn.sell_price), coalesce(byid.unit_cost, bypn.unit_cost)
  from public.svc_work_order_documents d
  cross join lateral jsonb_array_elements(case when jsonb_typeof(d.parts) = 'array' then d.parts else '[]'::jsonb end)
    with ordinality as e(p, ord)
  left join lateral (
    select pt.id, pt.part_number, pt.description, pt.sell_price, pt.unit_cost from public.parts pt
    where (e.p->>'part_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and pt.id = (e.p->>'part_id')::uuid and pt.company_id = d.company_id
  ) byid on true
  left join lateral (
    select pt.id, pt.part_number, pt.description, pt.sell_price, pt.unit_cost from public.parts pt
    where byid.id is null and pt.company_id = d.company_id and pt.active
      and public.rps_norm_pn(e.p->>'part_number') <> ''
      and public.rps_norm_pn(pt.part_number) = public.rps_norm_pn(e.p->>'part_number')
    order by (pt.sell_price is null), pt.updated_at desc nulls last
    limit 1
  ) bypn on true
  where d.company_id = p_company and d.duplicate_of is null and (p_doc is null or d.id = p_doc)
  order by d.id, e.ord
$$;

revoke all on function public.ticket_part_lines(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ticket_part_lines(uuid, uuid) to service_role;
