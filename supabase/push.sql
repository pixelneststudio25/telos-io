-- Telos push delivery. Run once in the Supabase dashboard: SQL Editor.

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  tz text not null default 'UTC',
  prefs jsonb not null default '{}'::jsonb,
  timer_ends_at timestamptz,
  timer_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row Level Security on, with no policies: the public anon key can neither read nor write this table.
-- Only the Edge Functions can, because they use the service role.
alter table public.push_subscriptions enable row level security;
