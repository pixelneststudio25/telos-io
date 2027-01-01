-- 19.2b. Run after 20270101000000_task_records.sql. Safe to run again.
-- An app too old to know about tasks would report them as deleted. Only a deletion that says so counts.
create or replace function public.keep_tasks() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind = 'task' and new.deleted_at is not null and coalesce(new.data->>'deleted', '') <> 'true' then return null; end if;
  return new;
end $$;
drop trigger if exists a_keep_tasks on public.records;
create trigger a_keep_tasks before insert or update on public.records for each row execute function public.keep_tasks();
