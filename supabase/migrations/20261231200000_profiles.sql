-- Telos league profiles (14.3b): unique @handle and an optional picture. Safe to run again.
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  handle     text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  handle_set_at timestamptz not null default now(),
  photo_path text check (photo_path = user_id::text || '/avatar.jpg'),
  updated_at timestamptz not null default now()
);
-- Every handle ever held. It stays after a change or a deleted account, so nobody else can pose as that person.
create table if not exists public.handle_history (
  handle  text primary key,
  user_id uuid references auth.users (id) on delete set null
);

create or replace function public.shares_league(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select other = auth.uid() or exists (select 1 from public.league_members a join public.league_members b using (league_id)
    where a.user_id = auth.uid() and b.user_id = other)
$$;

create or replace function public.set_handle(wanted text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); h text := lower(ltrim(btrim(wanted), '@')); current record; holder uuid; held boolean;
begin
  if me is null then raise exception 'not signed in'; end if;
  if h is null or h !~ '^[a-z0-9_]{3,20}$' then raise exception 'bad handle'; end if;
  if h in ('admin','administrator','telos','support','help','official','moderator','staff','system','root','pixelnest') then raise exception 'handle taken'; end if;
  select p.handle, p.handle_set_at into current from public.profiles p where p.user_id = me;
  if current.handle = h then return h; end if;
  if current.handle is not null and current.handle_set_at > now() - interval '30 days' then raise exception 'too soon'; end if;
  insert into public.handle_history values (h, me) on conflict (handle) do nothing;
  select true, user_id into held, holder from public.handle_history where handle = h;
  if holder is distinct from me then raise exception 'handle taken'; end if;
  insert into public.profiles (user_id, handle) values (me, h)
    on conflict (user_id) do update set handle = h, handle_set_at = now(), updated_at = now();
  return h;
end $$;

alter table public.profiles enable row level security;
alter table public.handle_history enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (public.shares_league(user_id));
drop policy if exists profiles_photo on public.profiles;
create policy profiles_photo on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profiles, public.handle_history from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (photo_path, updated_at) on public.profiles to authenticated;
grant all on public.profiles, public.handle_history to service_role;
revoke all on function public.shares_league(uuid), public.set_handle(text) from public, anon;
grant execute on function public.shares_league(uuid), public.set_handle(text) to authenticated;

-- Private picture storage: you write only your own file; league friends can read it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', false, 524288, array['image/jpeg']) on conflict (id) do nothing;
drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.shares_league(((storage.foldername(name))[1])::uuid));
drop policy if exists avatars_add on storage.objects;
create policy avatars_add on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
drop policy if exists avatars_change on storage.objects;
create policy avatars_change on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
