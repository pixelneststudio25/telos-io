-- 14.3h. Run after 20261231500000_league_fixes.sql. Safe to run again.
alter table public.leagues add column if not exists rematch_of uuid references public.leagues(id) on delete set null;

create or replace function public.link_rematch(previous uuid, league uuid) returns void
language sql security definer set search_path = '' as $$
  update public.leagues l set rematch_of = previous
  where l.id = league and l.owner_id = auth.uid()
    and exists (select 1 from public.league_members m where m.league_id = previous and m.user_id = auth.uid());
$$;

-- Rematches of leagues I was in, that I haven't joined and still can.
create or replace function public.my_rematches(today date) returns table (code text, name text, by_name text)
language sql security definer set search_path = '' as $$
  select n.code, n.name, o.display_name
  from public.leagues n
  join public.league_members me on me.league_id = n.rematch_of and me.user_id = auth.uid()
  join public.league_members o on o.league_id = n.id and o.user_id = n.owner_id
  join public.league_members was on was.league_id = n.rematch_of and was.user_id = n.owner_id
  cross join lateral public.league_preview(n.code, today) p
  where p.status = 'open';
$$;

-- A replaced code (someone was removed) stops the rematch offer, so they aren't handed the new one.
create or replace function public.clear_rematch() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.code is distinct from old.code then new.rematch_of := null; end if;
  return new;
end $$;
drop trigger if exists leagues_clear_rematch on public.leagues;
create trigger leagues_clear_rematch before update on public.leagues for each row execute function public.clear_rematch();

revoke all on function public.link_rematch(uuid, uuid), public.my_rematches(date) from public, anon;
grant execute on function public.link_rematch(uuid, uuid), public.my_rematches(date) to authenticated;
