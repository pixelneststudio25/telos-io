-- 14.3f. Run after 20261231400000_league_results.sql. Safe to run again.
alter table public.league_weeks add column if not exists needed int check (needed between 0 and 7);
-- A deleted account no longer removes a frozen result.
alter table public.league_results drop constraint if exists league_results_user_id_fkey;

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
        coalesce(round(100.0 * sum(w.completed) / nullif(coalesce(sum(w.counted), 0) + (
          select coalesce(sum(10 * greatest(0, least(l.min_active,
              least(l.starts_on + 7 * n - 1, coalesce(l.ended_on, l.starts_on + 7 * n - 1)) - greatest(l.starts_on + 7 * (n - 1), m.joined_on) + 1))), 0)
          from generate_series(1, rounds) n
          where not exists (select 1 from public.league_weeks x where x.league_id = l.id and x.user_id = m.user_id and x.round = n)
        ), 0)), 0)::int as score,
        count(w.round) filter (where w.active_days >= coalesce(w.needed, l.min_active)) as met,
        round(100.0 * max(w.completed) filter (where w.round = rounds) / nullif(max(w.counted) filter (where w.round = rounds), 0))
          - round(100.0 * max(w.completed) filter (where w.round = 1) / nullif(max(w.counted) filter (where w.round = 1), 0)) as gain
      from public.league_members m
      left join public.league_weeks w on w.league_id = m.league_id and w.user_id = m.user_id and w.round <= rounds
      where m.league_id = l.id
      group by m.user_id, m.display_name, m.joined_on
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
