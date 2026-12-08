-- Telos push delivery. Run once in the Supabase dashboard: SQL Editor. Safe to run again.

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

-- Added in Pass 10a: the time of the last send run for this phone, so a late cron tick catches up without repeating.
alter table public.push_subscriptions add column if not exists last_run_at timestamptz;

-- Row Level Security on, with no policies: the public anon key can neither read nor write this table.
-- Only the Edge Functions can, because they use the service role.
alter table public.push_subscriptions enable row level security;

-- Since 30 October 2026 Supabase no longer grants new public tables to the API roles automatically.
-- The Edge Functions need this one, and only for the service role. Never grant to anon or authenticated.
grant select, insert, update, delete on table public.push_subscriptions to service_role;
