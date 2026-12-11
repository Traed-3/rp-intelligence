-- Training certificate catch-up (app/api/training/certificates): every hour at :20, email the certificate of any
-- training completed in the last 14 days whose email did not go when it was finished. Same Vault token as the clock guard.
create or replace function public.training_certificates_call() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_get(
    url := 'https://rpintelligence.app/api/training/certificates',
    headers := jsonb_build_object('Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'rps_sync_token')),
    timeout_milliseconds := 60000)
$$;
revoke all on function public.training_certificates_call() from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'training-certificates';
select cron.schedule('training-certificates', '20 * * * *', $$select public.training_certificates_call()$$);
