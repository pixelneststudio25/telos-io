-- LOCAL throwaway Postgres only. Run after leagues_owner.sql, in the same database.
\set ON_ERROR_STOP on
reset role;
\ir ../migrations/20261231400000_league_results.sql
\ir ../migrations/20261231400000_league_results.sql
insert into auth.users select public.person(n) from generate_series(61, 64) n;
insert into public.leagues (id, owner_id, name, code, weeks, starts_on) values
  ('20000000-0000-0000-0000-000000000061', public.person(61), 'Done', 'RESULTSA', 2, current_date - 20);
insert into public.league_members (league_id, user_id, display_name)
  select '20000000-0000-0000-0000-000000000061', public.person(n), 'R' || n from generate_series(61, 64) n;
insert into public.league_weeks (league_id, user_id, round, completed, counted, active_days)
  select '20000000-0000-0000-0000-000000000061', public.person(n), r, c, 40, 4
  from (values (61,1,36),(61,2,36),(62,1,10),(62,2,30),(63,1,19),(63,2,19),(64,1,0),(64,2,0)) v(n, r, c);

set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000062';
select finalize_my_leagues();
select finalize_my_leagues();
select must((select count(*) = 4 from league_results where league_name = 'Done'), 'frozen once');
select must((select array_agg(place order by rank) filter (where place is not null) = '{1,2}' from league_results where league_name = 'Done'), 'four players: two places');
select must((select improved and iron and score = 50 from league_results where user_id = auth.uid() and league_name = 'Done'), 'most improved and iron streak');
select refused($$update league_results set score = 100$$, 'results cannot be edited');
delete from league_members where league_id = '20000000-0000-0000-0000-000000000061' and user_id = auth.uid();
select must((select count(*) = 1 from league_results where league_name = 'Done'), 'after leaving you keep only your own result');
reset role;
