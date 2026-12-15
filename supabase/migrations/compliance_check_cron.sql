-- DQF & certification daily check (app/api/compliance/check) on Supabase pg_cron instead of a GitHub Actions schedule.
-- GitHub ran the old '0 11 * * *' schedule 8–21 hours late (and skipped days), so the check landed on the wrong ET day:
-- in Dec 2026 the Monday run fired Sunday 21:23 ET and the next one Tuesday 03:25 ET, and the weekly digest never went.
--
-- pg_cron runs in UTC (cron.timezone = GMT). It fires at 11, 12, 16 and 17 UTC; the function only calls the app when
-- it is 7am or noon in America/New_York, so exactly one 7am run and one noon run happen each day, summer or winter.
-- The noon run is a retry: every notice and digest is logged in hr_notice_log, so it only sends what 7am could not.
-- Same Vault token as the other background jobs (`rps_sync_token`, checked by public.sync_token_ok in the route).
create or replace function public.compliance_check_call() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_get(
    url := 'https://rpintelligence.app/api/compliance/check',
    headers := jsonb_build_object('Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'rps_sync_token')),
    timeout_milliseconds := 120000)
  where extract(hour from (now() at time zone 'America/New_York')) in (7, 12)
$$;
revoke all on function public.compliance_check_call() from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'compliance-check';
select cron.schedule('compliance-check', '0 11,12,16,17 * * *', $$select public.compliance_check_call()$$);
