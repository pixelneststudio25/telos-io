-- Telos leagues (14.3a): theme and member limit. Run after 20261231000000_league_join.sql. Safe to run again.
alter table public.leagues add column if not exists theme int not null default 1 check (theme between 1 and 5);
alter table public.leagues add column if not exists max_members int not null default 10 check (max_members between 2 and 30);

create or replace function public.league_size_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare top int;
begin
  select max_members into top from public.leagues where id = new.league_id for update;
  if (select count(*) from public.league_members where league_id = new.league_id) >= top then raise exception 'league is full'; end if;
  return new;
end $$;

drop function if exists public.create_league(text, int, int, date, text, text, date);
create or replace function public.create_league(name text, weeks int, min_active int, starts_on date, display_name text, avatar_url text, today date, theme int, max_members int)
returns table (id uuid, code text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare me uuid := auth.uid(); league uuid; invite text := public.league_code();
begin
  if me is null then raise exception 'not signed in'; end if;
  if today is null or abs(today - current_date) > 1 then raise exception 'wrong date'; end if;
  if weeks is null or weeks not in (1, 2, 4) then raise exception 'bad length'; end if;
  if starts_on is null or starts_on < today or starts_on > today + 14 then raise exception 'bad start date'; end if;
  insert into public.leagues (owner_id, name, code, weeks, min_active, starts_on, theme, max_members)
    values (me, btrim(name), invite, weeks, min_active, starts_on, theme, max_members) returning leagues.id into league;
  insert into public.league_members (league_id, user_id, display_name, avatar_url, joined_on)
    values (league, me, btrim(display_name), avatar_url, starts_on);
  return query select league, invite;
end $$;

drop function if exists public.league_preview(text, date);
create function public.league_preview(invite text, today date)
returns table (id uuid, name text, weeks int, min_active int, starts_on date, members int, status text, theme int, max_members int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if today is null or abs(today - current_date) > 1 then raise exception 'wrong date'; end if;
  return query
    select l.id, l.name, l.weeks, l.min_active, l.starts_on, n.total,
      case
        when exists (select 1 from public.league_members m where m.league_id = l.id and m.user_id = auth.uid()) then 'member'
        when l.ended_on is not null or today >= l.starts_on + l.weeks * 7 then 'ended'
        when (today - l.starts_on) * 2 >= l.weeks * 7 then 'closed'
        when n.total >= l.max_members then 'full'
        else 'open'
      end, l.theme, l.max_members
    from public.leagues l
    cross join lateral (select count(*)::int as total from public.league_members m where m.league_id = l.id) n
    where l.code = upper(btrim(invite));
end $$;

create or replace function public.set_member_limit(league uuid, top int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_owner(league) then raise exception 'not the creator'; end if;
  if top < (select count(*) from public.league_members m where m.league_id = league) then raise exception 'below member count'; end if;
  update public.leagues set max_members = top where id = league;
end $$;

revoke all on function public.create_league(text, int, int, date, text, text, date, int, int), public.league_preview(text, date), public.set_member_limit(uuid, int) from public, anon;
grant execute on function public.create_league(text, int, int, date, text, text, date, int, int), public.league_preview(text, date), public.set_member_limit(uuid, int) to authenticated;
