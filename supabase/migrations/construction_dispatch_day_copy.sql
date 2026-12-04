-- Crew Dispatch: the Construction Department mailbox gets ONE email per dispatch day (Trae, 12/4/26), not one per crew card.
-- A row here = that day's email has gone. Service role only (RLS on, no policies).
create table if not exists con_dispatch_day_copies (
  company_id    uuid not null references companies(id) on delete cascade,
  dispatch_date date not null,
  sent_at       timestamptz not null default now(),
  primary key (company_id, dispatch_date)
);
alter table con_dispatch_day_copies enable row level security;

-- Days that were dispatched before this rule already had their copies.
insert into con_dispatch_day_copies (company_id, dispatch_date, sent_at)
select company_id, dispatch_date, min(dispatched_at) from con_dispatches where dispatched_at is not null group by 1, 2
on conflict do nothing;
