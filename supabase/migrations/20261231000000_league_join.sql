-- Telos leagues (Pass 14.2): create, preview, join, new invite code, end early.
-- Run after 20261230000000_leagues.sql. Safe to run again.
-- `today` is the caller's local date. It is accepted only within a day of the server's.

create or replace function public.league_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := sha256(convert_to(gen_random_uuid()::text, 'utf8'));
  out text := '';
begin
  for i in 0..7 loop out := out || substr(letters, get_byte(bytes, i) % 32 + 1, 1); end loop;
  return out;
end $$;

create or replace function public.create_league(name text, weeks int, min_active int, starts_on date, display_name text, avatar_url text, today date)
returns table (id uuid, code text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare me uuid := auth.uid(); league uuid; invite text := public.league_code();
begin
  if me is null then raise exception 'not signed in'; end if;
  if today is null or abs(today - current_date) > 1 then raise exception 'wrong date'; end if;
  if weeks is null or weeks not in (1, 2, 4) then raise exception 'bad length'; end if;
  if starts_on is null or starts_on < today or starts_on > today + 14 then raise exception 'bad start date'; end if;
  insert into public.leagues (owner_id, name, code, weeks, min_active, starts_on)
    values (me, btrim(name), invite, weeks, min_active, starts_on) returning leagues.id into league;
  insert into public.league_members (league_id, user_id, display_name, avatar_url, joined_on)
    values (league, me, btrim(display_name), avatar_url, starts_on);
  return query select league, invite;
end $$;

-- What an invited person sees before joining: no member names, no scores.
create or replace function public.league_preview(invite text, today date)
returns table (id uuid, name text, weeks int, min_active int, starts_on date, members int, status text)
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
        when (today - l.starts_on) * 2 >= l.weeks * 7 then 'closed'   -- past halfway
        when n.total >= 10 then 'full'
        else 'open'
      end
    from public.leagues l
    cross join lateral (select count(*)::int as total from public.league_members m where m.league_id = l.id) n
    where l.code = upper(btrim(invite));
end $$;

create or replace function public.join_league(invite text, display_name text, avatar_url text, today date) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare me uuid := auth.uid(); invited record;
begin
  select * into invited from public.league_preview(invite, today);
  if not found then raise exception 'no such league'; end if;
  if invited.status = 'member' then return invited.id; end if;
  if invited.status <> 'open' then raise exception 'league is %', invited.status; end if;
  insert into public.league_members (league_id, user_id, display_name, avatar_url, joined_on)
    values (invited.id, me, btrim(display_name), avatar_url, greatest(today, invited.starts_on));
  return invited.id;
end $$;

create or replace function public.new_league_code(league uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare invite text := public.league_code();
begin
  if not public.is_league_owner(league) then raise exception 'not the creator'; end if;
  update public.leagues set code = invite where id = league;
  return invite;
end $$;

create or replace function public.end_league(league uuid, today date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_owner(league) then raise exception 'not the creator'; end if;
  if today is null or abs(today - current_date) > 1 then raise exception 'wrong date'; end if;
  update public.leagues set ended_on = today where id = league and ended_on is null;
end $$;

revoke all on function public.league_code(), public.create_league(text, int, int, date, text, text, date), public.league_preview(text, date),
  public.join_league(text, text, text, date), public.new_league_code(uuid), public.end_league(uuid, date) from public, anon, authenticated;
grant execute on function public.create_league(text, int, int, date, text, text, date), public.league_preview(text, date),
  public.join_league(text, text, text, date), public.new_league_code(uuid), public.end_league(uuid, date) to authenticated;
