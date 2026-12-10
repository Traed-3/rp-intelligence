-- Claude usage per call (Trae, 12/10/26: "is there anyway to tell what is costing the most on the API side from rp intel?").
-- One row per answer from Claude: which part of the app asked (feature), the model that answered, the tokens and the
-- estimated cost in dollars at list price (lib/ai-usage.ts). Written by the server only; read by Settings -> AI usage.
-- Service role only: RLS on, no policies.
create table if not exists public.ai_usage (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  company_id         uuid references public.companies(id) on delete set null,
  feature            text not null,
  model              text not null,
  input_tokens       integer not null default 0,
  output_tokens      integer not null default 0,
  cache_read_tokens  integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd           numeric(12, 6) not null default 0,
  user_id            uuid,
  ref                text
);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at desc);
create index if not exists ai_usage_feature_idx on public.ai_usage (feature, created_at desc);
alter table public.ai_usage enable row level security;

-- Totals by Eastern day, feature and model since a date, for one company (rows with no company count too:
-- the background readers do not always know it). Summed in the database so a busy month never hits the 1,000-row cap.
create or replace function public.ai_usage_rollup(p_company uuid, p_since timestamptz)
returns table (
  day date, feature text, model text, calls bigint,
  input_tokens bigint, output_tokens bigint, cache_read_tokens bigint, cache_write_tokens bigint, cost_usd numeric
)
language sql
stable
set search_path = public
as $$
  select (u.created_at at time zone 'America/New_York')::date as day, u.feature, u.model, count(*)::bigint,
         sum(u.input_tokens)::bigint, sum(u.output_tokens)::bigint, sum(u.cache_read_tokens)::bigint,
         sum(u.cache_write_tokens)::bigint, sum(u.cost_usd)
  from public.ai_usage u
  where u.created_at >= p_since and (u.company_id = p_company or u.company_id is null)
  group by 1, 2, 3
$$;
revoke all on function public.ai_usage_rollup(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.ai_usage_rollup(uuid, timestamptz) to service_role;
