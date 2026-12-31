-- LOCAL throwaway Postgres only. Run after sync_rls.sql and account_safety.sql, in the same database.
\set ON_ERROR_STOP on
\ir ../migrations/20261230000000_leagues.sql

create function public.must(pass boolean, label text) returns void language plpgsql as $$
begin if pass is not true then raise exception 'FAILED: %', label; end if; raise notice 'ok: %', label; end $$;
-- Runs a statement that has to be refused.
create function public.refused(statement text, label text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then raise notice 'ok: %', label; return; end;
  raise exception 'FAILED: %', label;
end $$;
-- Rows a statement touched.
create function public.touched(statement text) returns int language plpgsql as $$
declare n int; begin execute statement; get diagnostics n = row_count; return n; end $$;
create function public.person(n int) returns uuid language sql immutable as $$ select ('10000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users select public.person(n) from generate_series(1, 12) n;
insert into public.leagues (id, owner_id, name, code, weeks, starts_on) values
  ('20000000-0000-0000-0000-000000000001', public.person(1), 'Friends', 'ABCDEFGH', 2, current_date - 11);
insert into public.league_members (league_id, user_id, display_name)
  select '20000000-0000-0000-0000-000000000001', public.person(n), 'P' || n from generate_series(1, 2) n;

-- A member
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000002';
select must((select count(*) = 1 from leagues) and (select count(*) = 2 from league_members), 'a member sees the league');
insert into league_weeks (league_id, round, completed, counted, active_days) values ('20000000-0000-0000-0000-000000000001', 2, 5, 40, 4);
select must(touched('update league_weeks set completed = 6') = 1, 'a member updates their own open round');
select must(touched('update league_members set streak = 3') = 1, 'a member changes only their own row');
select refused($$insert into league_weeks (league_id, round, completed, counted, active_days) values ('20000000-0000-0000-0000-000000000001', 1, 1, 10, 1)$$, 'a closed round cannot be written');
select refused($$insert into league_weeks (league_id, user_id, round, completed, counted, active_days) values ('20000000-0000-0000-0000-000000000001', public.person(1), 2, 1, 10, 1)$$, 'cannot write a friend''s score');
select refused($$update league_weeks set completed = 41$$, 'completed cannot exceed counted');
select refused($$update league_weeks set counted = 6$$, 'the 10-a-day minimum cannot be skipped');
select refused($$update league_members set joined_on = current_date - 30$$, 'the join date cannot be changed');
select refused($$update leagues set min_active = 3$$, 'rules cannot be changed directly');
select refused($$insert into leagues (name, code, weeks, starts_on) values ('x', 'BCDEFGHJ', 1, current_date)$$, 'leagues are not created directly');
select must(touched('delete from league_members where user_id = public.person(1)') = 0, 'a member cannot remove someone else');
insert into league_cheers (league_id, to_user, reaction) values ('20000000-0000-0000-0000-000000000001', public.person(1), 'fire');
select refused($$insert into league_cheers (league_id, to_user, reaction) values ('20000000-0000-0000-0000-000000000001', public.person(1), 'star')$$, 'one cheer per friend per day');

-- A non-member
set test.uid = '10000000-0000-0000-0000-000000000003';
select must((select count(*) = 0 from leagues) and (select count(*) = 0 from league_members)
  and (select count(*) = 0 from league_weeks) and (select count(*) = 0 from league_cheers), 'a non-member reads nothing');
select must(touched('update league_weeks set completed = 0') = 0 and touched('update league_members set streak = 9') = 0
  and touched('delete from league_members') = 0, 'a non-member changes nothing');
select refused($$insert into league_members (league_id, user_id, display_name) values ('20000000-0000-0000-0000-000000000001', public.person(3), 'me')$$, 'cannot join without the server');
select refused($$insert into league_weeks (league_id, round, completed, counted, active_days) values ('20000000-0000-0000-0000-000000000001', 2, 1, 10, 1)$$, 'a non-member cannot add a score');
select refused($$insert into league_cheers (league_id, to_user, reaction) values ('20000000-0000-0000-0000-000000000001', public.person(1), 'fire')$$, 'a non-member cannot cheer');

set role anon;
select refused('select 1 from public.leagues', 'signed-out visitors have no access');
reset role;

-- The limit, leaving, removal and account deletion
insert into public.league_members (league_id, user_id, display_name)
  select '20000000-0000-0000-0000-000000000001', public.person(n), 'P' || n from generate_series(3, 10) n;
select refused($$insert into public.league_members (league_id, user_id, display_name) values ('20000000-0000-0000-0000-000000000001', public.person(11), 'late')$$, 'an 11th member is refused');
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000001';
select must(touched('delete from league_members where user_id = public.person(2)') = 1, 'the creator can remove a member');
set test.uid = '10000000-0000-0000-0000-000000000003';
select must(touched('delete from league_members where user_id = public.person(3)') = 1, 'a member can leave');
reset role;
select must((select count(*) = 0 from public.league_weeks) and (select count(*) = 0 from public.league_cheers), 'removal takes their scores and cheers');
delete from auth.users where id = public.person(1);
select must((select owner_id is null from public.leagues) and (select count(*) = 7 from public.league_members), 'deleting the creator keeps the league for the others');
