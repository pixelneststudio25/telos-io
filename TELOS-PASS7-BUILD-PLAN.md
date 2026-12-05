# Telos: Pass 7 build plan (You)

Basis: TELOS-PLAN.md v1.4 (section 6.7, section 9, section 4.6), the P6.6 notes and a read of the code. Pass 6 is verified on Vercel.
Status: batches agreed 5 December 2026. Five batches, P7.0 to P7.4.

## Decisions (accepted defaults)
1. Push delivery is in Pass 7 as the last batch, separable. It can move to Pass 10 without touching the rest.
2. One "Hide habit names in notifications" toggle. It changes notification text only. No app-wide private mode.
3. No sound row until Pass 9.
4. No Feedback row unless an email or form link is supplied.
5. Backup format bumps to v5. v1 to v4 still import.
6. Inherited: Import backup on the boot error screen (deferred from Pass 2). Recap notification (deferred from Pass 6).

## Working rules (to make every batch finish)
- Each batch ends in a shippable state, with its own tests and a short notes file. Nothing depends on a later batch to work.
- Shared pieces are built once, in P7.0: PushPage (pushed subscreen), SettingsGroup and SettingsRow, ConfirmSheet (in-sheet confirm, no native dialogs), SegmentedControl, ChoiceCard.
- New files over rewrites. Edits to existing files are small str_replace edits. No whole-file rewrites, no read-backs.
- Deliver a zip of changed files only.
- Cut line: each batch lists what slides to the next batch if it runs long. The core of the batch is never cut.
- Tests ship inside the batch that creates the code. No separate QA batch.

## P7.0 Foundations and hub
Core:
- Run the checks first and list any failures.
- Settings fields (all optional with defaults): reminders on/off, daily summary time (20:00), quiet hours, weekly recap day and time, timer alert, hide names, last backup date.
- Backup v5 zod schema carrying every setting, with a round-trip test that fails if any setting is dropped. v1 to v4 import tests.
- Store: restoreFromBackup (returns previous data for Undo), eraseAll (IndexedDB, localStorage keys, timer).
- Pure helpers: CSV builder, storage status.
- Shared components above.
- You hub: grouped inset lists, collapsing title, rows with live values, push-in navigation with parallax and swipe-back, focus to title. Erase row isolated at the bottom (wired in P7.2).
Cut line: swipe-back falls to P7.1.

## P7.1 Experience, Pause, About
Core:
- Appearance: live mini previews (light, dark, device), 300 ms page cross-fade.
- Reward style choice cards with a tiny goal-line demo.
- Week starts on. Haptics with a test tick. Add button side on a phone silhouette. All apply instantly.
- Pause screen: start, end (wheel), resume, plain statement of what it does (habit tracking only, Season dates stay, challenge clock freezes).
- Seasons entry point reusing the Habits screens.
- About: How Telos works, What's new, version (from package.json).
Cut line: What's new content trims to the latest entry.

## P7.2 Data and Erase
Core:
- Back up now (download telos-backup-YYYY-MM-DD.json, saves the date).
- Restore: file pick, validate, summary sheet, in-sheet confirm, Undo toast.
- Export CSV. Archived habits link. Storage status (goal-line fill, persist button, iPhone install note).
- Weekly back-up nudge on You.
- Import backup on the boot error screen.
- Erase all data: type DELETE, offers a backup first.
Cut line: the back-up nudge slides to P7.3.

## P7.3 Reminders (UI and local model)
Core:
- Status card (not asked, granted, denied with how-to).
- Per-habit list with toggle and time wheel (edits habit.reminder).
- Daily summary time, quiet hours (two wheels), timer alert, weekly recap day and time, hide names.
- Honest vibration copy: Android vibrates, iPhone uses the system sound.
- Pass 7 Playwright run: no horizontal scroll at 320, 375, 414, 768, 1280, light and dark, 48 px targets, reduced motion.
- TELOS-PLAN.md v1.5 change log.
Cut line: the Playwright run slides to P7.4.

## P7.4 Push delivery (separable)
Status of inputs (5 December 2026): Supabase project and anon key received. VAPID keys still to be generated (steps below).

Supabase project: `https://geqnzaiznxmuctlyjeag.supabase.co`
Anon key: the one you sent. It is public by design and safe in the client, because access is controlled by Row Level Security. It is not repeated here.

### Where each value goes
| Value | Where | Public? |
|---|---|---|
| Supabase URL | Vercel env var `VITE_SUPABASE_URL` | Yes |
| Anon key | Vercel env var `VITE_SUPABASE_ANON_KEY` | Yes |
| VAPID public key | Vercel env var `VITE_VAPID_PUBLIC_KEY` | Yes |
| VAPID private key | Supabase Edge Function secret `VAPID_PRIVATE_KEY` | **Never.** No `VITE_` prefix, never in code or git |
| VAPID subject | Supabase secret `VAPID_SUBJECT`, as `mailto:you@example.com` | No |
| service_role key | Not used by the app. Only inside the Edge Function runtime | **Never share** |

Vercel env vars: Project, Settings, Environment Variables, tick Production and Preview, then redeploy. Anything starting with `VITE_` is baked into the public bundle.

### How to get the VAPID pair
1. On any computer with Node installed, open a terminal and run: `npx web-push generate-vapid-keys`
2. It prints a **Public Key** (about 87 characters, starts with `B`) and a **Private Key** (about 43 characters). Add `--json` if you prefer JSON.
3. Save both in a password manager now. The private key cannot be recovered later: Supabase secrets are write-only once saved.
4. Public key: add it as `VITE_VAPID_PUBLIC_KEY` in Vercel.
5. Private key, public key and subject: in the Supabase dashboard, Edge Functions, Secrets, add `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`.

If the old Nexus pair is still in your password manager, you can reuse it. If you only find the public half, generate a new pair. Telos is a fresh start with no accounts, so a new pair costs nothing.

Before this batch starts I need: the three `VITE_` variables set in Vercel, and the email for `VAPID_SUBJECT`. I will supply the SQL for the subscriptions table and the Edge Function.

Core:
- Minimal service worker: push, notificationclick, "Mark done" action.
- Subscription saved to Supabase.
- Scheduled sender honoring timezone and quiet hours, stable tag so reminders replace, distinct vibration per kind, weekly recap notification.
- Foreground message makes the page play the in-app haptic.
Cut line: if the keys are not ready, this batch moves to Pass 10 and Pass 7 closes at P7.3.

## Not in Pass 7
Evening review, fresh-start prompts, install prompt and update banner (Pass 10), sound pack and badge ceremony (Pass 9), onboarding (Pass 8).
