-- LOCAL throwaway Postgres only. Run after leagues_rls.sql, in the same database.
\set ON_ERROR_STOP on
\ir ../migrations/20261231000000_league_join.sql
\ir ../migrations/20261231000000_league_join.sql
insert into auth.users select public.person(n) from generate_series(21, 23) n;
create temp table made (id uuid, code text); grant all on made to authenticated;

set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000021';
insert into made select * from create_league('Lock in', 1, 5, current_date, 'Ada', null, current_date);
select must((select count(*) = 1 from leagues where id = (select id from made) and min_active = 5), 'the creator makes a league and is in it');
select refused($$select create_league('x', 3, 4, current_date, 'Ada', null, current_date)$$, 'only 1, 2 or 4 weeks');
select refused($$select create_league('x', 1, 2, current_date, 'Ada', null, current_date)$$, 'at least 3 active days');
select refused($$select create_league('x', 1, 4, current_date + 30, 'Ada', null, current_date + 30)$$, 'a made-up today is refused');

set test.uid = '10000000-0000-0000-0000-000000000022';
select must((select status = 'open' and members = 1 from league_preview((select lower(code) from made), current_date)), 'preview by code, any case');
select must(join_league((select code from made), 'Bo', null, current_date) = (select id from made), 'join by code');
select must(join_league((select code from made), 'Bo', null, current_date) = (select id from made), 'joining twice is harmless');
select refused($$select join_league('ZZZZZZZZ', 'Bo', null, current_date)$$, 'a wrong code joins nothing');
select refused($$select new_league_code((select id from made))$$, 'only the creator replaces the code');
select refused($$select end_league((select id from made), current_date)$$, 'only the creator ends the league');

reset role; update public.leagues set starts_on = current_date - 4 where id = (select id from made);
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000023';
select refused($$select join_league((select code from made), 'Cy', null, current_date)$$, 'no joining past halfway');
reset role; update public.leagues set starts_on = current_date - 3 where id = (select id from made);
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000021';
select must(new_league_code((select id from made)) <> (select code from made), 'the creator gets a new code');
set test.uid = '10000000-0000-0000-0000-000000000023';
select refused($$select join_league((select code from made), 'Cy', null, current_date)$$, 'the old code stops working');
set role anon;
select refused($$select league_preview('ABCDEFGH', current_date)$$, 'signed-out visitors cannot look up invites');
