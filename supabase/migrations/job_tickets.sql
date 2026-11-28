-- Job tickets (Forms -> Job Ticket): the day's work on a job, filled out on the phone, signed by the tech and then
-- by a manager (on the tech's phone, or from the manager's own phone). One row per ticket. The PDF is drawn from
-- the row on demand, so nothing is stored in a bucket. Signatures are PNG data URLs, like the pre-trip sheet.
create table if not exists public.job_tickets (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id) on delete cascade,
  ticket_date         date not null default current_date,
  job_id              uuid references public.con_jobs(id) on delete set null,   -- set when picked from the job list
  job_label           text,                                                      -- job / site as written on the ticket
  customer            text,
  location            text,
  work_performed      text,
  crew                jsonb not null default '[]'::jsonb,                        -- [{"name":"Chevy Swartz","hours":8}]
  materials           text,
  notes               text,
  tech_name           text,
  tech_signature      text,
  tech_signed_at      timestamptz,
  manager_name        text,
  manager_title       text,
  manager_signature   text,
  manager_signed_at   timestamptz,
  manager_profile_id  uuid references public.profiles(id) on delete set null,    -- set when a manager signs signed in as themself
  status              text not null default 'draft' check (status in ('draft', 'submitted', 'signed')),
  submitted_at        timestamptz,
  emailed_to          text,
  emailed_at          timestamptz,
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists job_tickets_company_idx on public.job_tickets (company_id, ticket_date desc, created_at desc);
create index if not exists job_tickets_created_by_idx on public.job_tickets (created_by);
create index if not exists job_tickets_job_idx on public.job_tickets (job_id);

-- Service role only: every read and write goes through the server, which applies the Forms rules (techs see their
-- own tickets, managers and the construction office roles see all). No policies, so the browser cannot read it.
alter table public.job_tickets enable row level security;

-- A ticket can point at a service work order instead of (or as well as) a construction project.
alter table public.job_tickets
  add column if not exists work_order_id uuid references public.svc_work_orders(id) on delete set null,
  add column if not exists work_order_number text;
create index if not exists job_tickets_work_order_idx on public.job_tickets (work_order_id);
