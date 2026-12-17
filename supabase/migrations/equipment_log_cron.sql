-- Trailer & Equipment Log: read new Trailer Log emails (etrailerlog@gmail.com, indexed by RPMail every 5 minutes) into
-- equipment_moves two minutes after each RPMail round. lib/equipment-log-sync.ts; route /api/billing/inbox-sync?pass=trailers.
select cron.unschedule('equipment-log-sync') where exists (select 1 from cron.job where jobname = 'equipment-log-sync');
select cron.schedule('equipment-log-sync', '2-59/5 * * * *', $$select public.billing_sync_call('pass=trailers&limit=600')$$);
