-- Crew Board: the office sets or changes who is on a site for a day (Trae, 12/8/26: "how do I manually schedule
-- technicians on jobs or change them?"). The Master Schedule import deletes and re-writes its own rows, so a change made
-- here has to live in its own table. One row per site per day; it wins over the initials on the Master Schedule.
-- crew = '{}' means "nobody on it". Service role only (RLS on, no policies).
create table if not exists con_crew_assignments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  work_date   date not null,
  site_key    text not null,
  site_number text not null,
  job_id      uuid references con_jobs(id) on delete set null,
  crew        text[] not null default '{}',
  updated_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, work_date, site_key)
);
alter table con_crew_assignments enable row level security;
