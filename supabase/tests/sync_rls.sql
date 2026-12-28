-- LOCAL throwaway Postgres only (it creates stand-ins for Supabase's auth schema). Never run on the real project.
\set ON_ERROR_STOP on
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
\ir ../migrations/20261225000000_sync.sql
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

create function public.put(k text, i text, d jsonb, t timestamptz, del timestamptz default null) returns void language sql as $$
  insert into public.records (kind, id, data, edited_at, deleted_at) values (k, i, d, t, del)
  on conflict (user_id, kind, id) do update set data = excluded.data, edited_at = excluded.edited_at, deleted_at = excluded.deleted_at $$;
create function public.check_(ok boolean, what text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

set role authenticated; set test.uid = '00000000-0000-0000-0000-00000000000a';
select put('habit', 'h1', '{"name":"new"}', now() - interval '1 hour');
select put('habit', 'h1', '{"name":"old"}', now() - interval '2 hours');
select check_((select data->>'name' from records where id = 'h1') = 'new', 'older edit is ignored');
select put('habit', 'h2', '{"name":"x"}', now() - interval '2 hours');
select put('habit', 'h2', '{"name":"x"}', now() - interval '1 hour', now());
select put('habit', 'h2', '{"name":"late"}', now() - interval '90 minutes');
select check_((select deleted_at is not null and data = '{}' from records where id = 'h2'), 'delete beats an older edit and keeps no content');
select put('note', 'future', '{}', now() + interval '1 year');
select check_((select edited_at <= now() + interval '5 minutes' from records where id = 'future'), 'future clock is capped');

select put('log', 'h1|d', '{"done":true}', now() - interval '1 hour');
select fresh_start();
select check_((select deleted_at is not null from records where kind = 'log'), 'fresh start clears history');
select check_((select count(*) = 1 from records where id = 'h1' and deleted_at is null), 'fresh start keeps habits');
select put('log', 'h1|old', '{"done":true}', now() - interval '1 hour');
select check_(not exists (select 1 from records where id = 'h1|old'), 'another device cannot bring old history back');
select put('log', 'h1|d', '{"done":true}', clock_timestamp());
select check_((select deleted_at is null from records where id = 'h1|d'), 'new history after fresh start is saved');

set test.uid = '00000000-0000-0000-0000-00000000000b';
select check_((select count(*) = 0 from records), 'another person sees nothing');
update records set data = '{}';
do $$ begin
  insert into public.records (user_id, kind, id, edited_at) values ('00000000-0000-0000-0000-00000000000a', 'habit', 'evil', now());
  raise exception 'FAILED: wrote into another account';
exception when insufficient_privilege then raise notice 'ok: cannot write into another account'; end $$;
do $$ begin delete from public.records; raise exception 'FAILED: delete allowed';
exception when insufficient_privilege then raise notice 'ok: no hard delete'; end $$;
set role anon;
do $$ begin perform 1 from public.records; raise exception 'FAILED: anon read';
exception when insufficient_privilege then raise notice 'ok: signed-out visitors have no access'; end $$;
reset role;
select check_((select data->>'name' from records where id = 'h1') = 'new', 'their update changed nothing of yours');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select check_((select count(*) = 0 from records), 'deleting the account removes its data');
