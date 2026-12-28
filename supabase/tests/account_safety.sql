-- LOCAL throwaway Postgres only. Run after sync_rls.sql, in the same database.
\set ON_ERROR_STOP on
\ir ../migrations/20261226000000_account_safety.sql
\ir ../migrations/20261226000000_account_safety.sql
create function public.ok(pass boolean, label text) returns void language plpgsql as $$
begin if pass then raise notice 'ok: %', label; else raise exception 'FAILED: %', label; end if; end $$;
insert into auth.users values ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.records (user_id, kind, id, edited_at) values
  ('00000000-0000-0000-0000-00000000000c', 'habit', 'c1', now()), ('00000000-0000-0000-0000-00000000000d', 'habit', 'd1', now());
insert into public.sync_state (user_id, reset_at) values ('00000000-0000-0000-0000-00000000000c', null), ('00000000-0000-0000-0000-00000000000d', null);
insert into public.push_subscriptions (endpoint, p256dh, auth, user_id) values
  ('c', 'k', 'a', '00000000-0000-0000-0000-00000000000c'), ('d', 'k', 'a', '00000000-0000-0000-0000-00000000000d'), ('out', 'k', 'a', null);

select set_config('test.uid', '00000000-0000-0000-0000-00000000000d', false);
set role authenticated;
select public.ok((select count(*) = 0 from public.records where user_id = '00000000-0000-0000-0000-00000000000c'), 'cannot read another account');
do $$ begin delete from auth.users; raise exception 'FAILED: deleted an account directly';
exception when insufficient_privilege then raise notice 'ok: cannot delete accounts directly'; end $$;
do $$ begin perform 1 from public.push_subscriptions; raise exception 'FAILED: read reminders';
exception when insufficient_privilege then raise notice 'ok: cannot read reminders'; end $$;
do $$ begin perform 1 from public.account_deletions; raise exception 'FAILED: read deletion list';
exception when insufficient_privilege then raise notice 'ok: cannot read the deletion list'; end $$;
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
select public.ok((select count(*) = 0 from public.records where user_id = '00000000-0000-0000-0000-00000000000c')
  and (select count(*) = 0 from public.sync_state where user_id = '00000000-0000-0000-0000-00000000000c')
  and (select count(*) = 0 from public.push_subscriptions where endpoint = 'c'), 'deleted account leaves no records, sync state or reminders');
select public.ok((select count(*) = 1 from public.records where id = 'd1') and (select count(*) = 2 from public.push_subscriptions where endpoint in ('d','out')), 'other account and signed-out reminders untouched');
