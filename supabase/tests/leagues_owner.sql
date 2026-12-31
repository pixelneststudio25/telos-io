-- LOCAL throwaway Postgres only. Run after leagues_join.sql, in the same database.
\set ON_ERROR_STOP on
reset role;
\ir ../migrations/20261231100000_league_themes.sql
\ir ../migrations/20261231300000_league_owner.sql
\ir ../migrations/20261231300000_league_owner.sql
insert into auth.users select public.person(n) from generate_series(41, 42) n;
create temp table own (id uuid, code text); grant all on own to authenticated;

set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000041';
insert into own select * from create_league('One', 1, 4, current_date, 'Ada', null, current_date, 1, 10);
set test.uid = '10000000-0000-0000-0000-000000000042';
select must((select inviter = 'Ada' from league_preview((select code from own), current_date)), 'preview names the creator');
select must(join_league((select code from own), 'Bo', null, current_date) is not null, 'join');
select refused($$select rename_league((select id from own), 'Mine')$$, 'only the creator renames');
set test.uid = '10000000-0000-0000-0000-000000000041';
select rename_league((select id from own), '  Two ');
select must((select name = 'Two' from leagues where id = (select id from own)), 'renamed and trimmed');
select hand_over_league((select id from own), '10000000-0000-0000-0000-000000000042');
select refused($$select rename_league((select id from own), 'x')$$, 'the old creator loses the role');
set test.uid = '10000000-0000-0000-0000-000000000042';
delete from league_members where league_id = (select id from own) and user_id = auth.uid();
reset role;
select must((select owner_id = '10000000-0000-0000-0000-000000000041' from leagues where id = (select id from own)), 'the role passes on when the creator leaves');
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000041';
select count(*) from generate_series(1, 4) n, lateral create_league('L' || n, 1, 4, current_date, 'Ada', null, current_date, 1, 10);
select refused($$select create_league('Six', 1, 4, current_date, 'Ada', null, current_date, 1, 10)$$, 'at most 5 active leagues');
reset role;
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000042';
select must(join_league((select code from own), 'Bo', null, current_date) is not null, 'rejoin');
reset role;
delete from auth.users where id = '10000000-0000-0000-0000-000000000041';
select must((select owner_id = '10000000-0000-0000-0000-000000000042' from leagues where id = (select id from own)), 'deleting the creator account passes the role on');
