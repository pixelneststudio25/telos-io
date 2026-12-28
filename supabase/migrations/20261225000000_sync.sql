-- Telos sync (Pass 13, F1). One row per synced item; the app's own shape lives in `data`.
-- Rules enforced here, so no device can break them:
--   * a person sees and writes only their own rows
--   * the latest edit wins; a delete keeps no content
--   * after Fresh start, older history cannot come back

create sequence public.sync_seq;

create table public.sync_state (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  reset_at timestamptz
);

create table public.records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('habit','log','note','habit_note','reflection','season','challenge','shield','settings')),
  id         text not null check (length(id) between 1 and 200),
  data       jsonb not null default '{}' check (octet_length(data::text) <= 20000),
  edited_at  timestamptz not null,          -- when the person made the change, on their device
  deleted_at timestamptz,
  server_seq bigint not null default 0,     -- order of arrival: devices pull everything after the last one they saw
  primary key (user_id, kind, id)
);
create index records_pull on public.records (user_id, server_seq);

create function public.records_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare reset timestamptz;
begin
  -- One writer per person at a time, so server_seq order matches commit order and a pull never skips a row.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.edited_at := least(new.edited_at, now() + interval '5 minutes'); -- a fast clock must not win for ever
  if new.deleted_at is not null then new.data := '{}'; end if;
  if new.deleted_at is null and new.kind in ('log','shield','challenge') then
    select s.reset_at into reset from public.sync_state s where s.user_id = new.user_id;
    if new.edited_at <= reset then return null; end if;
  end if;
  if tg_op = 'UPDATE' and new.edited_at < old.edited_at then return null; end if;
  new.server_seq := nextval('public.sync_seq');
  return new;
end $$;

create trigger records_guard before insert or update on public.records
  for each row execute function public.records_guard();

-- Fresh start: clears history, keeps habits, reminders, settings, notes and reflections.
-- Badges and level live inside the settings record; the app clears those in the same step.
create function public.fresh_start() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); at timestamptz := now();
begin
  if me is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  insert into public.sync_state (user_id, reset_at) values (me, at)
    on conflict (user_id) do update set reset_at = excluded.reset_at;
  update public.records set deleted_at = at, edited_at = at
    where user_id = me and kind in ('log','shield','challenge') and deleted_at is null and edited_at <= at;
  return at;
end $$;

alter table public.records enable row level security;
alter table public.sync_state enable row level security;

create policy records_read   on public.records for select to authenticated using (user_id = (select auth.uid()));
create policy records_add    on public.records for insert to authenticated with check (user_id = (select auth.uid()));
create policy records_change on public.records for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy state_read     on public.sync_state for select to authenticated using (user_id = (select auth.uid()));

-- Explicit grants. No DELETE: items are marked deleted; rows go only when the account is deleted.
revoke all on public.records, public.sync_state from anon, authenticated;
grant select, insert, update on public.records to authenticated;
grant select on public.sync_state to authenticated;
grant all on public.records, public.sync_state to service_role;
revoke all on function public.fresh_start() from public, anon;
grant execute on function public.fresh_start() to authenticated;
