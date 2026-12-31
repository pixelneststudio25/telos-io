-- Telos leagues (14.3d): frozen results and awards. Run after 20261231300000_league_owner.sql. Safe to run again.
-- A row is written once, by the server, and never changes.
create table if not exists public.league_results (
  league_id    uuid not null references public.leagues (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  league_name  text not null,
  theme        int  not null,
  display_name text not null,
  rank         int  not null,
  score        int  not null,
  completed    int  not null,
  players      int  not null,
  place        int,
  improved     boolean not null default false,
  iron         boolean not null default false,
  finalized_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
alter table public.league_results enable row level security;
drop policy if exists results_read on public.league_results;
create policy results_read on public.league_results for select to authenticated
  using (user_id = (select auth.uid()) or public.is_league_member(league_id));
revoke all on public.league_results from anon, authenticated;
grant select on public.league_results to authenticated;
grant all on public.league_results to service_role;

-- Freezes each of my leagues whose last day is past the write window (see league_round_open).
create or replace function public.finalize_my_leagues() returns void
language plpgsql security definer set search_path = '' as $$
declare l record; rounds int;
begin
  for l in select g.* from public.leagues g join public.league_members m on m.league_id = g.id
    where m.user_id = auth.uid()
      and current_date > least(g.starts_on + g.weeks * 7 - 1, coalesce(g.ended_on, g.starts_on + g.weeks * 7 - 1)) + 3
    for update of g
  loop
    continue when exists (select 1 from public.league_results r where r.league_id = l.id);
    -- A league ended early has only the weeks that started.
    rounds := case when l.ended_on is null then l.weeks else least(l.weeks, greatest(0, (l.ended_on - l.starts_on) / 7 + 1)) end;
    insert into public.league_results (league_id, user_id, league_name, theme, display_name, rank, score, completed, players, place, improved, iron)
    with totals as (
      select m.user_id, m.display_name,
        coalesce(sum(w.completed), 0)::int as completed,
        coalesce(round(100.0 * sum(w.completed) / nullif(sum(w.counted), 0)), 0)::int as score,
        count(w.round) filter (where w.active_days >= l.min_active) as met,
        round(100.0 * max(w.completed) filter (where w.round = rounds) / nullif(max(w.counted) filter (where w.round = rounds), 0))
          - round(100.0 * max(w.completed) filter (where w.round = 1) / nullif(max(w.counted) filter (where w.round = 1), 0)) as gain
      from public.league_members m
      left join public.league_weeks w on w.league_id = m.league_id and w.user_id = m.user_id and w.round <= rounds
      where m.league_id = l.id
      group by m.user_id, m.display_name
    ), ranked as (
      select t.*, rank() over (order by t.score desc, t.completed desc)::int as rank, count(*) over ()::int as players, max(t.gain) over () as best
      from totals t
    )
    select l.id, r.user_id, l.name, l.theme, r.display_name, r.rank, r.score, r.completed, r.players,
      case when r.score > 0 and r.rank <= (case when r.players >= 6 then 3 when r.players >= 4 then 2 when r.players >= 2 then 1 else 0 end) then r.rank end,
      coalesce(rounds >= 2 and r.players >= 2 and r.gain > 0 and r.gain = r.best, false),
      rounds > 0 and r.players >= 2 and r.met = rounds
    from ranked r;
  end loop;
end $$;
revoke all on function public.finalize_my_leagues() from public, anon;
grant execute on function public.finalize_my_leagues() to authenticated;
