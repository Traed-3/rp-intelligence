-- Expenses dashboard (Trae, 12/16/26): spend per month for the year-over-year bars, summed in the database
-- so the page never pages through every receipt. Read only; service role only (the page uses the admin client).
create or replace function public.expense_month_totals(p_company uuid, p_since date)
returns table (ym text, total numeric, receipts bigint)
language sql stable
set search_path = public
as $$
  select to_char(expense_date, 'YYYY-MM') as ym, sum(amount) as total, count(*) as receipts
  from expenses
  where company_id = p_company and expense_date >= p_since
  group by 1
  order by 1
$$;

revoke all on function public.expense_month_totals(uuid, date) from public, anon, authenticated;
grant execute on function public.expense_month_totals(uuid, date) to service_role;
