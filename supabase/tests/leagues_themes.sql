-- LOCAL throwaway Postgres only. Run after leagues_join.sql, in the same database.
\set ON_ERROR_STOP on
reset role;
\ir ../migrations/20261231100000_league_themes.sql
\ir ../migrations/20261231100000_league_themes.sql
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000021';
create temp table two as select * from create_league('Pair', 1, 4, current_date, 'Ada', null, current_date, 3, 2);
set test.uid = '10000000-0000-0000-0000-000000000022';
select must((select theme = 3 and max_members = 2 and status = 'open' from league_preview((select code from two), current_date)), 'preview carries theme and limit');
select join_league((select code from two), 'Bo', null, current_date);
select refused($$select set_member_limit((select id from two), 5)$$, 'only the creator changes the limit');
set test.uid = '10000000-0000-0000-0000-000000000023';
select refused($$select join_league((select code from two), 'Cy', null, current_date)$$, 'the creator''s limit is enforced');
set test.uid = '10000000-0000-0000-0000-000000000021';
select refused($$select set_member_limit((select id from two), 31)$$, '30 is the most');
select set_member_limit((select id from two), 3);
set test.uid = '10000000-0000-0000-0000-000000000023';
select must(join_league((select code from two), 'Cy', null, current_date) is not null, 'a raised limit lets the next one in');
