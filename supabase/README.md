# Telos push: setup and fixes

## Account safety (F9 Part B)

In this order:

1. SQL Editor: run `migrations/20261226000000_account_safety.sql` (needs the sync migration first; safe to run again).
2. `supabase functions deploy push-sync --no-verify-jwt`
3. `supabase functions deploy delete-account --no-verify-jwt` (the function verifies the caller's token itself)
4. Set up the private backup repo (`ops/backup-repo/README.md`) and get both jobs green. Restoring: `docs/RESTORE.md`.
5. Deploy the app last: its privacy page says the backups exist.

Reminders reach a closed app through three pieces: two Edge Functions (`push-sync`, `push-send`), one table (`push_subscriptions`) and one cron job. Run everything in the Supabase dashboard.

## 1. Table (run `supabase/push.sql`)

Safe to run again. It creates the table, adds `last_run_at` (used so a late cron tick catches up without repeating), turns Row Level Security on with no policies, and grants the table to `service_role` only.

**Why the GRANT matters:** since 30 October 2026 Supabase no longer grants new `public` tables to the API roles automatically. Without it both functions fail with a database error (the cron answers HTTP 500, body `db`, code `42501`). Never grant this table to `anon` or `authenticated`.

## 2. Secrets (Edge Functions, Secrets)

| Name | Value |
|------|-------|
| `VAPID_PUBLIC_KEY` | Must equal `VITE_VAPID_PUBLIC_KEY` on Vercel, character for character |
| `VAPID_PRIVATE_KEY` | The matching private key |
| `VAPID_SUBJECT` | `mailto:you@example.com` or an `https://` address |
| `CRON_SECRET` | A long random string, also pasted into `cron.sql` |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically.

## 3. Deploy the functions

    supabase functions deploy push-sync --no-verify-jwt
    supabase functions deploy push-send --no-verify-jwt

`--no-verify-jwt` is needed on both: the app calls `push-sync` with the public key, and the cron calls `push-send` with the secret header.

## 4. Cron (run `supabase/cron.sql` once)

Enable `pg_cron` and `pg_net` first (Database, Extensions). Exactly **one** job should exist:

    select jobid, jobname, schedule, active from cron.job;

If you see a leftover (for example `telos-push`), look at its command, then remove it with `select cron.unschedule('name');`. Do not paste the command into chats: it contains the secret.

## 5. Vercel variables (rebuild after changing)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`. They are baked in at build time, so redeploy after any change.

## 6. Check it

Open Telos, You, Reminders, Troubleshooting, **Send test notification**. For the server side, run the blocks in `supabase/diagnostics.sql` and read the HTTP answers:

| Answer | Meaning |
|--------|---------|
| 200 `{"sent":…}` | Healthy |
| 401 | JWT check is on for that function; redeploy with `--no-verify-jwt` |
| 403 | `CRON_SECRET` differs between the secret and `cron.sql` |
| 404 | Function not deployed |
| 500 `{"error":"db","code":"42501"}` | Missing GRANT (step 1) |
| 500 `{"error":"config","missing":[…]}` | A secret is missing |
| 500 `{"error":"vapid"}` | `VAPID_SUBJECT` or the keys are malformed |

Function logs (Edge Functions, push-send, Logs) now say which host failed and with what status. Full push addresses are never logged.

## Limits worth knowing

- `push-sync` only accepts the real push services (FCM, Mozilla, Apple, Windows) and refuses new phones past 5000 rows.
- A run catches up at most 10 minutes of missed ticks.
- Free projects pause after a week of inactivity, which also stops the cron. Opening the app wakes it.
