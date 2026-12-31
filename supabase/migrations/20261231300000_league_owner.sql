-- Telos leagues (14.3c catch-up): rename, hand over, creator succession, 5 active leagues, inviter name.
-- Run after 20261231200000_profiles.sql. Safe to run again.

create or replace function public.rename_league(league uuid, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_owner(league) then raise exception 'not the creator'; end if;
  update public.leagues set name = btrim(new_name) where id = league;
end $$;

create or replace function public.hand_over_league(league uuid, new_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_owner(league) then raise exception 'not the creator'; end if;
  if not exists (select 1 from public.league_members m where m.league_id = league and m.user_id = new_owner) then
    raise exception 'not a member';
  end if;
  update public.leagues set owner_id = new_owner where id = league;
end $$;

-- If the creator goes (leaves, or deletes their account), the longest-standing member takes over.
-- `owner_id is null` covers an account deletion that cleared the owner first.
create or replace function public.league_succession() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.leagues l set owner_id = (
      select m.user_id from public.league_members m join auth.users u on u.id = m.user_id
      where m.league_id = old.league_id and m.user_id <> old.user_id
      order by m.joined_on, m.user_id limit 1)
    where l.id = old.league_id and (l.owner_id = old.user_id or l.owner_id is null);
  return old;
end $$;
drop trigger if exists league_succession on public.league_members;
create trigger league_succession after delete on public.league_members
  for each row execute function public.league_succession();

-- Member limit, plus at most 5 leagues that have not finished for each person.
create or replace function public.league_size_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare top int;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select max_members into top from public.leagues where id = new.league_id for update;
  if (select count(*) from public.league_members where league_id = new.league_id) >= top then raise exception 'league is full'; end if;
  if (select count(*) from public.league_members m join public.leagues l on l.id = m.league_id
      where m.user_id = new.user_id and l.ended_on is null and current_date < l.starts_on + l.weeks * 7) >= 5 then
    raise exception 'too many leagues';
  end if;
  return new;
end $$;

drop function if exists public.league_preview(text, date);
create function public.league_preview(invite text, today date)
returns table (id uuid, name text, weeks int, min_active int, starts_on date, members int, status text, theme int, max_members int, inviter text)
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
      end, l.theme, l.max_members,
      (select m.display_name from public.league_members m where m.league_id = l.id and m.user_id = l.owner_id)
    from public.leagues l
    cross join lateral (select count(*)::int as total from public.league_members m where m.league_id = l.id) n
    where l.code = upper(btrim(invite));
end $$;

revoke all on function public.rename_league(uuid, text), public.hand_over_league(uuid, uuid), public.league_succession(), public.league_preview(text, date) from public, anon;
grant execute on function public.rename_league(uuid, text), public.hand_over_league(uuid, uuid), public.league_preview(text, date) to authenticated;
