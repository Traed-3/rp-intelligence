-- Office staff get the Construction module, read and write (Trae, 12/11/26: "I want office staff to have access to
-- construction as well"). Same lists as CON_READ_ROLES / CON_WRITE_ROLES in lib/construction.ts.
create or replace function public.con_can_read() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid()
    and role in ('owner','manager','construction_manager','construction_superintendent','construction_admin','estimator','office_staff','viewer'))
$$;
create or replace function public.con_can_write() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid()
    and role in ('owner','manager','construction_manager','construction_superintendent','construction_admin','estimator','office_staff'))
$$;
