-- Run AFTER the functions are deployed and the extensions pg_cron and pg_net are enabled
-- (Dashboard: Database, Extensions). Replace PASTE_CRON_SECRET_HERE with the same value you saved as the CRON_SECRET secret.

select cron.schedule(
  'telos-push-send',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://geqnzaiznxmuctlyjeag.supabase.co/functions/v1/push-send',
       headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'PASTE_CRON_SECRET_HERE'),
       body := '{}'::jsonb
     ) $$
);

-- To stop it: select cron.unschedule('telos-push-send');
