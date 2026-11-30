-- New role: construction_superintendent (Ernie Lewis). Trae, 2026-11-30.
-- Everything a construction manager has, except: no manager settings (the app already keeps those to owner / manager),
-- and quotes and invoices are read-only WITHOUT money (lib/role-access.ts NO_PRICING_ROLES / hidesPricing).
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role = any (array[
  'owner','manager','shop_manager','shop_employee','mechanic','service_tech','construction_tech','office_staff',
  'viewer','construction_manager','estimator','field_surveyor','construction_admin','parts_manager',
  'construction_superintendent']));

-- Construction RLS helpers mirror CON_READ_ROLES / CON_WRITE_ROLES in lib/construction.ts.
create or replace function public.con_can_read() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid()
    and role in ('owner','manager','construction_manager','construction_superintendent','construction_admin','estimator','viewer'))
$$;
create or replace function public.con_can_write() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid()
    and role in ('owner','manager','construction_manager','construction_superintendent','construction_admin','estimator'))
$$;

-- Roles that never see what we charge. The app reads these tables with the service role and strips the money before
-- a page is drawn; this stops the same login from reading the priced rows straight from the database API.
-- Mirrors NO_PRICING_ROLES in lib/role-access.ts.
create or replace function public.is_no_pricing_role() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('construction_superintendent'))
$$;
revoke execute on function public.is_no_pricing_role() from public, anon;
grant execute on function public.is_no_pricing_role() to authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['con_quotes','con_quote_line_items','con_invoices','con_invoice_line_items','con_quote_templates','billing_rate_cards',
    -- every other table that holds a sell price, markup or labor rate
    'con_job_labor','parts','part_price_history','service_ticket_parts','service_ticket_labor']
  loop
    execute format('drop policy if exists deny_no_pricing_roles on public.%I', t);
    execute format('create policy deny_no_pricing_roles on public.%I as restrictive for all to authenticated using (not public.is_no_pricing_role()) with check (not public.is_no_pricing_role())', t);
  end loop;
end $$;
