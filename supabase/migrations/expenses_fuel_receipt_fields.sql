-- Fuel is turned in as a receipt (Wawa Fleet Fuel Card): mileage, gallons and oil level ride on the expense.
-- The old stand-alone Fuel page (fuel_entries) is retired; the table stays, empty.
alter table public.expenses
  add column if not exists is_fuel boolean not null default false,
  add column if not exists odometer integer,
  add column if not exists gallons numeric,
  add column if not exists oil_level smallint check (oil_level in (3,5,7,9));
-- Also added per company: payment method WFC "Wawa Fleet Fuel Card" and asset category "Fuel".
