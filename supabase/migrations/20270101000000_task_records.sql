-- 19.2. Lets each scheduled task sync as its own record. Safe to run again.
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('habit','log','note','habit_note','reflection','season','challenge','shield','settings','task'));
