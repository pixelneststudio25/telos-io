-- LOCAL throwaway Postgres only. Run after leagues_themes.sql. Stands in for Supabase storage.
\set ON_ERROR_STOP on
reset role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql as $$ select (string_to_array(n, '/'))[1:1] $$;
grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;
\ir ../migrations/20261231200000_profiles.sql
\ir ../migrations/20261231200000_profiles.sql
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000021';
select must(set_handle('@Ada_1') = 'ada_1', 'a handle is stored in lower case');
select refused($$select set_handle('other_name')$$, 'one change per 30 days');
insert into storage.objects values ('avatars', '10000000-0000-0000-0000-000000000021/avatar.jpg');
set test.uid = '10000000-0000-0000-0000-000000000022';
select refused($$select set_handle('ADA_1')$$, 'a taken handle is refused');
select refused($$select set_handle('admin')$$, 'reserved names are refused');
select refused($$insert into storage.objects values ('avatars', '10000000-0000-0000-0000-000000000021/avatar.jpg')$$, 'cannot upload as someone else');
select must((select count(*) = 1 from profiles) and (select count(*) = 1 from storage.objects), 'a league friend sees profile and picture');
set test.uid = '10000000-0000-0000-0000-000000000009';
select must((select count(*) = 0 from profiles) and (select count(*) = 0 from storage.objects), 'a stranger sees neither');
reset role; delete from auth.users where id = public.person(21);
set role authenticated; set test.uid = '10000000-0000-0000-0000-000000000022';
select refused($$select set_handle('ada_1')$$, 'a deleted account''s handle is not reissued');
