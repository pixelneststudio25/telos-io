-- F9 Part B. Safe to run again.

-- Reminders: remember which account a phone's reminders belong to, so deleting the account removes them.
-- The table may already exist (push.sql); a new project gets it here.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  tz text not null default 'UTC',
  prefs jsonb not null default '{}'::jsonb,
  timer_ends_at timestamptz,
  timer_label text,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions add column if not exists user_id uuid references auth.users (id) on delete cascade;
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

-- The random IDs of deleted accounts, and nothing else, so restoring a backup cannot bring one back.
create table if not exists public.account_deletions (
  user_id    uuid primary key,
  deleted_at timestamptz not null default now()
);
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;
grant select, insert, update, delete on public.account_deletions to service_role;
