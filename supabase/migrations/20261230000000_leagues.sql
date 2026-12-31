-- Telos friend leagues (Pass 14.1). Safe to read, run ONCE, after the sync and account safety migrations.
-- Rules enforced here, so no device can break them:
--   * only members can see a league
--   * a member writes only their own scores, only for a round that is open
--   * 10 members at most
--   * leagues, and joining them, change only through server functions (Pass 14.2)

create table public.leagues (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid references auth.users (id) on delete set null,  -- the league outlives its creator
  name       text not null check (length(btrim(name)) between 1 and 40),
  code       text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  weeks      int  not null check (weeks between 1 and 12),        -- 1, 2 or 4 at the start; more only by extending
  min_active int  not null default 4 check (min_active between 3 and 7),
  starts_on  date not null,
  ended_on   date,
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id    uuid not null references public.leagues (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 40),
  avatar_url   text check (avatar_url ~ '^https://' and length(avatar_url) <= 500),
  joined_on    date not null default current_date,
  streak       int  not null default 0 check (streak between 0 and 100000),
  primary key (league_id, user_id)
);
create index league_members_user on public.league_members (user_id);

create table public.league_weeks (
  league_id   uuid not null,
  user_id     uuid not null default auth.uid(),
  round       int  not null check (round between 1 and 12),
  completed   int  not null check (completed >= 0),
  counted     int  not null check (counted between 0 and 1000),  -- includes the 10-a-day minimum
  active_days int  not null check (active_days between 0 and 7),
  updated_at  timestamptz not null default now(),
  primary key (league_id, user_id, round),
  foreign key (league_id, user_id) references public.league_members (league_id, user_id) on delete cascade,
  check (completed <= counted),
  check (counted >= active_days * 10)
);

create table public.league_cheers (
  league_id uuid not null,
  from_user uuid not null default auth.uid(),
  to_user   uuid not null,
  reaction  text not null check (reaction in ('clap','fire','strong','star')),
  day       date not null default current_date,
  primary key (league_id, from_user, to_user, day),               -- one cheer per friend per day
  foreign key (league_id, from_user) references public.league_members (league_id, user_id) on delete cascade,
  foreign key (league_id, to_user)   references public.league_members (league_id, user_id) on delete cascade,
  check (from_user <> to_user)
);

-- Membership checks run as the owner, so a policy on league_members does not call itself.
create function public.is_league_member(league uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_members m where m.league_id = league and m.user_id = auth.uid())
$$;

create function public.is_league_owner(league uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues l where l.id = league and l.owner_id = auth.uid())
$$;

-- A round can be written from its first day until 48 hours after its last.
-- One extra day at each end, because the server's date is UTC and members' dates are local.
create function public.league_round_open(league uuid, r int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues l where l.id = league
    and r between 1 and l.weeks
    and current_date >= l.starts_on + 7 * (r - 1) - 1
    and current_date <= l.starts_on + 7 * r - 1 + 3
    and (l.ended_on is null or (l.starts_on + 7 * (r - 1) <= l.ended_on and current_date <= l.ended_on + 3)))
$$;

create function public.league_size_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.leagues where id = new.league_id for update; -- two people joining at once
  if (select count(*) from public.league_members where league_id = new.league_id) >= 10 then
    raise exception 'league is full';
  end if;
  return new;
end $$;
create trigger league_size_guard before insert on public.league_members
  for each row execute function public.league_size_guard();

alter table public.leagues        enable row level security;
alter table public.league_members enable row level security;
alter table public.league_weeks   enable row level security;
alter table public.league_cheers  enable row level security;

create policy leagues_read on public.leagues for select to authenticated using (public.is_league_member(id));

create policy members_read on public.league_members for select to authenticated using (public.is_league_member(league_id));
create policy members_change on public.league_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Leave yourself, or be removed by the creator.
create policy members_leave on public.league_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_league_owner(league_id));

create policy weeks_read on public.league_weeks for select to authenticated using (public.is_league_member(league_id));
create policy weeks_add on public.league_weeks for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_league_member(league_id) and public.league_round_open(league_id, round));
create policy weeks_change on public.league_weeks for update to authenticated
  using (user_id = (select auth.uid()) and public.league_round_open(league_id, round))
  with check (user_id = (select auth.uid()) and public.is_league_member(league_id) and public.league_round_open(league_id, round));

create policy cheers_read on public.league_cheers for select to authenticated using (public.is_league_member(league_id));
create policy cheers_add on public.league_cheers for insert to authenticated
  with check (from_user = (select auth.uid()) and public.is_league_member(league_id) and day between current_date - 1 and current_date + 1);

-- Explicit grants: take everything away first, then give back only what is needed.
revoke all on public.leagues, public.league_members, public.league_weeks, public.league_cheers from anon, authenticated;
grant select on public.leagues to authenticated;
grant select, delete on public.league_members to authenticated;
grant update (display_name, avatar_url, streak) on public.league_members to authenticated; -- never joined_on
grant select, insert, update on public.league_weeks to authenticated;
grant select, insert on public.league_cheers to authenticated;
grant all on public.leagues, public.league_members, public.league_weeks, public.league_cheers to service_role;

revoke all on function public.is_league_member(uuid), public.is_league_owner(uuid), public.league_round_open(uuid, int), public.league_size_guard() from public, anon;
grant execute on function public.is_league_member(uuid), public.is_league_owner(uuid), public.league_round_open(uuid, int) to authenticated, service_role;
