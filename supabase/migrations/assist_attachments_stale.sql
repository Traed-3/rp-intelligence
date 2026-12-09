-- RP Assist attachments (lib/assistant/attachments.ts): files a person attached in the chat wait in the private
-- hr-compliance bucket under _assist/<company>/<person>/ until RP Assist files them into DQF & Certs. One that is never
-- filed is deleted: this lists the ones left longer than p_hours, for the daily DQF check (/api/compliance/check) to
-- remove through the storage API. Server only.
create or replace function public.assist_attachments_stale(p_hours int default 24) returns setof text
language sql stable security definer set search_path = '' as $$
  select name from storage.objects
  where bucket_id = 'hr-compliance' and name like '\_assist/%' and created_at < now() - make_interval(hours => greatest(p_hours, 1))
  limit 500
$$;
revoke all on function public.assist_attachments_stale(int) from public, anon, authenticated;
grant execute on function public.assist_attachments_stale(int) to service_role;
