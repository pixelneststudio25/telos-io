-- Telos push diagnostics. Run in the Supabase SQL editor, one block at a time.
-- Never paste the cron secret into chats or screenshots.

-- A. Extensions (expect both rows)
select extname from pg_extension where extname in ('pg_cron','pg_net');

-- B. Has a phone registered? (expect one row per device)
select left(endpoint,45) as endpoint, tz, updated_at, jsonb_array_length(prefs->'habits') as habits
from public.push_subscriptions order by updated_at desc;

-- C. Cron jobs (expect exactly one active push job; the command column contains the secret)
select jobid, jobname, schedule, active from cron.job;

-- D. Recent cron runs ("succeeded" only means the request was queued)
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;

-- E. What the function answered (200 = healthy; 401 JWT check; 403 secret; 404 not deployed; 500 secrets or database)
select status_code, content, error_msg, created from net._http_response order by created desc limit 10;

-- F. What the server thinks is due, per habit
select h->>'name' as habit, h->>'time' as remind_at, h->'days' as days,
       to_char(now() at time zone tz,'HH24:MI') as local_now,
       extract(dow from now() at time zone tz)::int as dow_now,
       prefs->'today'->>'date' as synced_day
from public.push_subscriptions, jsonb_array_elements(prefs->'habits') h;

-- G. Who can touch the table? (service_role must be listed)
select grantee, privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name='push_subscriptions';

-- H. Fix for HTTP 500 "db" after Supabase stopped auto-granting new tables (30 Oct 2026).
--    Only the server role needs access; do not grant to anon or authenticated.
grant select, insert, update, delete on table public.push_subscriptions to service_role;

-- I. Remove a leftover duplicate job after checking its command (example name)
-- select cron.unschedule('telos-push');
