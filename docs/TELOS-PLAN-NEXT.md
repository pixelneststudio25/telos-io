# Telos: next plan (post-audit)

Status: **v0.11, 10 December 2026** (Pass 10a built; Pass 10b batches B1 to B3 built; Pass 10c batches C1 to C3 built; Pass 10d built, awaiting the device check). Decisions are tagged LOCKED (agreed) or PENDING (proposal only). Sections marked LOCKED are agreed. Sections marked PENDING are proposals, not decisions, and must not be built until Daniel confirms them.

Audit baseline: `tsc` clean, 681 tests pass, 65 test files. Playwright specs and the device checklist have not been run on a real device. Stack: Vite, React 19, TypeScript, Tailwind v4, Motion, Dexie (IndexedDB), Zod, Supabase (push only today), Vercel at `telos-io.vercel.app`.

---

## 1. Constraints (LOCKED)

- C1. No Supabase plan upgrade. Free plan limits apply: 500 MB database, 50,000 auth MAU, 500,000 Edge Function invocations a month, project pauses after a week of inactivity, no automatic backups. Re-verify these on the Supabase pricing page when each workstream starts.
- C2. No custom domain. The app stays at `telos-io.vercel.app`.
- C3. Android is the primary platform (the owner tests on Android; most users are Android). The app must work flawlessly on all devices. The iPhone trade-off is accepted: iPhone install and push stay guided and manual, with no one-tap install.
- C4. Local-first stays. IndexedDB on the device is the source of truth. The cloud is a synced copy.
- C5. Respect the Reward style setting (quiet / balanced / full). Nothing added here may ignore "quiet".
- C6. Initial JS stays lazy. New features load on demand. The 150 KB gzip target for first load (currently about 214 KB per the Pass 8 notes) is not made worse.

---

## 2. Workstreams with decisions LOCKED

### WS1. Number input fix (LOCKED)

Root cause: in `src/app/add/AddHabitSheet.tsx` (about lines 437 and 438), `onChange` runs `Number(value) || 1` and clamps on every keystroke, so clearing the field gives 0 and snaps to 1. A sweep of every `<input` in `src/` found exactly two number inputs: Count target (`goal`, 1 to 999) and Timer minutes (`minutes`, 1 to 1440).

Build:
- A shared `NumberField` component. It holds a string draft, so empty is allowed while typing. It clamps on blur and on save. If empty on save, it falls back to the last valid value. It selects all on focus, uses `inputMode="numeric"`, and shows a clear error state for out-of-range values.
- Minus and plus stepper buttons, at least 48 px, with press-and-hold repeat that accelerates. Also keyboard arrows and `aria-label`s.
- Preset chips: minutes (5, 10, 15, 25, 45, 60) and count (3, 5, 8, 10, 20).
- Use `NumberField` in both places. Add a lint-style test that fails if a raw `type="number"` appears elsewhere.

Acceptance: on Android Chrome, select the field, press backspace until empty, type 7, and the value is 7. Steppers respect min and max. Saving with an empty field keeps the previous value. Unit and UI tests cover all of it.

### WS2. Install capture bug (LOCKED)

Root cause: `startInstallCapture()` in `src/lib/install.ts` is called only by tests, never by the app. `beforeinstallprompt` is never captured, so Android never reaches `prompt` mode.

Build:
- Call `startInstallCapture()` at module level in `src/main.tsx`, before React renders (the event fires early and only once).
- Add a startup integration test that imports the real entry wiring, so a missing call fails CI.
- Add `screenshots` (narrow, 2 to 4 images) and a `description` to `public/manifest.webmanifest` for Chrome's richer install dialog on Android.
- Register `precachePlugin` from `scripts/precache.mjs` in `vite.config.ts`. It is currently not registered, so production `sw.js` has `files: []` and caches nothing (no offline start, update banner can never fire). Verify after `vite build` that `dist/sw.js` has a real version and file list.

Acceptance: on a fresh Android Chrome profile, the install event is captured and the `prompt` mode shows the Install card and the You row. After a build, `dist/sw.js` lists the precache files. Airplane-mode cold start opens the app.

### WS3. Install modal (LOCKED)

- Trigger: after the first habit completion, not right after onboarding. Never in the same session as the app tour's first run, and never stacked with another prompt (one interruption per session).
- Android: a pre-prompt sheet with a clear benefit line, then `promptInstall()`. A premium loader state while the native dialog is open and while the install completes. Success state on the `appinstalled` event ("Find Telos on your home screen"). If the person declines, back off (do not re-ask for 30 days, matching the existing dismiss logic) and keep the Install row on You.
- iPhone and other browsers without the event: an illustrated Share then Add to Home Screen guide. Short, one screen, dismissible.
- After a successful install, offer the notification permission ask (value-driven, once).
- Respect reduce-motion and the Reward style.
- Honest limit: the browser's own confirmation dialog cannot be skipped. The polish is around it.

Acceptance: Android path works end to end on a real phone. The modal never appears when already installed (`isStandalone()`). Tests cover trigger, backoff, installed state and iOS copy.

### WS4. Notifications: diagnose, then harden (LOCKED)

Step 1, diagnose (see the walkthrough given in chat, SQL tests included). Step 2, harden:
- Restrict `push-sync` endpoints to known push-service hosts (FCM, Mozilla, Apple, WNS). Add basic rate limiting and body size limits. Today any https URL is accepted and later POSTed to by `push-send`.
- `push-send`: log every non-success status with endpoint host and status code. Return counts including `failed`. Stop swallowing errors.
- Replace exact-minute matching in `due.ts` with a small window (for example the last 2 minutes) plus a per-subscription "last sent" marker, so a late cron tick does not lose a reminder and nothing double-sends.
- Add a diagnostics view in You, Reminders: permission state, whether delivery config is present, whether a subscription exists, last sync time and result, and a **Send test notification** button that round-trips through the real pipeline (new `push-test` function or an action on `push-sync`).
- Detect a VAPID key mismatch (compare the stored subscription's `applicationServerKey` with the current public key) and resubscribe automatically.
- Keep-alive for the free-plan pause (see WS6 and Pending P7).
- Document the exact deploy commands and secrets in a `supabase/README.md`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (must be `mailto:` or `https:`), `CRON_SECRET`; `push-send` deployed with `--no-verify-jwt`; `push-sync` deployed so that it accepts the anon or publishable key.

Acceptance: a test notification arrives on Android with the app closed. A habit reminder set 2 minutes ahead arrives. Tests cover the windowed logic and the host allowlist.

### WS5. App tour (LOCKED approach, content PENDING P3)

- Contextual coach marks, not a slideshow. Five or six spotlight steps on the real UI, each triggered the first time the person reaches that screen or action (Today, Add, complete, Progress, Challenges, You).
- Interactive: each step asks the person to do the action. Always skippable. Replayable from About. Resumable if the app closes.
- Works with the phone's Back button (existing backstack), focus management, screen readers and reduce-motion.
- Built in-house and lazy-loaded (no tour library).
- Sequencing: tour first, then the first win, then the install modal, then the notification ask.

Acceptance: a tap-count budget test (as in Pass 8). No step can trap a keyboard or screen-reader user. Device checklist added.

### WS6. Google sign-in and full multi-device sync (LOCKED decision, design details PENDING)

Locked:
- Supabase Auth with Google. Use Google's own button or One Tap with `signInWithIdToken` (nonce on), rather than the redirect flow, to avoid showing the `supabase.co` address on the consent screen and to avoid redirect problems in an installed PWA. Verify this behaviour on a real device before committing.
- Scope is **full multi-device sync**, not backup only.
- Google OAuth consent screen set to production with basic scopes only (openid, email, profile). Add the privacy policy and terms links.
- The "your habits stay on your phone" copy (index.html, manifest, onboarding, About) is updated honestly once data can leave the device.
- Account deletion that removes cloud data. Export stays.
- LOCKED: **Google profile picture.** After sign-in, the picture replaces the You icon on the bottom tab (that icon only) and also shows in the You screen header. Spec: read `picture` or `avatar_url` from the Supabase user; fetch once, shrink to about 96 px and store it on the device so the tab works offline and does not call Google on every load; fall back to the normal icon (or initials) if the image is missing or fails; show the picture in a circle with an accent ring when the tab is active; keep the tab's accessible name as "You"; revert to the icon on sign-out.  LOCKED: the photo always shows (no off switch). If a Content-Security-Policy is set, allow `img-src` for `lh3.googleusercontent.com`. In leagues the picture is shown to league members only, with an opt-out to initials.

Proposed design (PENDING P5, P6):
- Per-record sync with `updated_at`, soft-delete tombstones (`deletedAt`, already on `HabitNote`), and a Dexie outbox for offline changes.
- Conflict rule: last write wins per record. Logs are keyed by `[habitId+date]`.
- Row Level Security on every table: `user_id = auth.uid()`.
- Link push subscriptions to the user so reminders follow the account.
- First sign-in on a device with existing local data: merge, never silently overwrite. Show a clear choice if both sides have data.
- Free-plan safeguards: keep-alive so the project does not pause; periodic off-platform export because there are no automatic backups.

### WS7. Verification gate (LOCKED)

Nothing counts as done until: `tsc`, unit tests and `vite build` pass; the relevant Playwright specs run; and the real-device checklist for that workstream is ticked on Android Chrome. Add checklist files per workstream.

---

## 3. New scope: proposed, PENDING

### WS8. Reflections with free-text answers (PENDING P1)

Source: tester feedback that reflection answers can only be ticked, not typed. **Finding:** this codebase has no reflection-question feature with tickable answers. Existing free-text surfaces are the day note (2000 chars), per-habit Journal notes, and a challenge intention. The tester may have used a different app or an older build.

Proposal: a new Reflections feature where every prompt allows typing. Quick-pick chips are optional starters that fill or seed the text, never the only answer. Prompts at day end, week end (with the recap) and challenge or season close. Text limit about 500 characters per answer, voice dictation via the keyboard. A new `Reflection` record (`id`, `date`, `promptId`, `chips[]`, `text`, `createdAt`, `updatedAt`, `deletedAt`), shown in the Journal, included in backup (v7), CSV export and sync. Built before WS6 sync so sync does not need a second schema pass.

### WS9. Habit templates ("Plans") (LOCKED: built last, in its own chat; design PENDING P2)

- A Plan is a bundle of 4 to 8 habits with sensible times of day, weekdays and optional reminders, fully editable before and after adding.
- Entry points: onboarding (alongside Areas and Starters), the Add sheet ("Browse plans") and an empty Today.
- A plan preview screen lets the person untick habits and change times before anything is created. A recommended "start with 3" option avoids overload.
- Optionally apply a plan as a Season with an end date (exam season, for example).
- Proposed catalog, student types: exam prep, STEM or engineering, medical or nursing, arts and humanities, final-year project or thesis, self-taught developer, early-bird, night-owl. Other personas: working professional, freelancer or remote worker, fitness starter, faith-centred routine, new parent, small-business owner.
- Static typed data, lazy-loaded, reusing the existing habit-creation path and starter types.

### WS10. Inspirational quotes (bank LOCKED and approved; placement and rotation PENDING P4)

- LOCKED: the approved bank is `content/quotes/telos-quotes-final.json` (113 quotes: 76 original, 29 classic, 8 proverbs; 16 classic items flagged in `QUOTES-REVIEW.md` for a wording spot-check before launch). It loads as a lazy chunk (a few KB gzip).
- Placement: one quiet line on Today under the greeting, set in the serif face, sharing the slot with the existing "intention one day in three" rule.
- Rotation: deterministic by date (no stored state, works offline), changing daily. Optional "another one" tap. No timed swapping while the screen is open.
- Optional: context-aware picks (gentle after a missed day, celebratory after a perfect day, morning vs evening), a quote in the daily summary notification, and a share card (`shareCard.ts` already exists).
- Content rule: every attributed quote must be verifiable and short, from public-domain or well-sourced authors. Misattributed quotes are common, so unverifiable ones are dropped. The bank is topped up with original Telos-written lines that need no attribution.
- Quiet reward style shows the quote without any animation.

### WS11. Friend leagues (PENDING P8)

Depends on WS6. Not built before sync is stable.

- Private leagues only: 2 to 10 friends, joined by an invite link or code (shared easily through WhatsApp). No public discovery, so there is nothing to moderate.
- Flexible league length chosen by the creator before it starts: 1 week, 2 weeks, 1 month, 2 months or 3 months (PENDING P8). Scoring runs in weekly rounds inside the league, with a cumulative total. Length cannot be shortened after the start (fairness); the creator may end early, and may extend only with all members able to see it.
- LOCKED: late joiners are **prorated**. A person who joins mid-league is scored only on days after they join, as a percentage of their own plan, and may join until the join deadline (end of round one for short leagues, halfway for long ones; exact rule PENDING P8).
- Invite: a link plus a short code, shared through the phone's share sheet (WhatsApp and others). The link opens the app or site, asks for Google sign-in, then joins. The creator can remove members and rotate the link.
- Scoring is based on consistency against your own scheduled habits, not raw counts, so adding more habits cannot game it and a beginner with 3 habits can beat someone with 10. Paused days and Shields stay neutral.
- What leaves the device: display name, avatar from Google, weekly score and current streak. Never habit names or notes unless the person opts in per habit.
- Social features: one-tap cheers (fixed reactions, no free text), a shared "league streak" bonus when everyone clears a threshold, personal-best highlights.
- Opt-in, hideable, and hidden entirely in the quiet reward style.
- Supabase tables: `leagues`, `league_members`, `league_weeks`, protected by RLS on membership. Refresh on open rather than realtime, to stay inside free-plan limits. Cheers reuse the push pipeline.
- Cheating note: scores come from the device, so the league relies on friend trust. The server only sanity-checks bounds.

### WS12. Today carousel: daily and weekly summary cards (PENDING P10)

Today state (verified in `TodayScreen.tsx`, `Cards.tsx`, `useCarouselAutoplay.ts`): at most **4 cards** exist today: Today (always first), Season (if one is active), Challenge (if one is running) and one Insight per day. Autoplay starts 2.4 s after mount, holds each card 6.3 s, loops once and stops. Any touch stops it for the session. Reduced motion disables it.

Proposal:
- Today stays pinned first. Add a priority-ranked pool, show at most **5 cards total** (hard cap 6), with the rest reachable from a "Highlights" screen in Progress.
- New derived cards (nothing stored, like badges): **Yesterday** (done vs scheduled, strongest habit), **Week recap** (shown early in the week for the week just ended: best habit, most consistent habit, one that "needs a nudge"), **Habit spotlight** (strongest or most-completed habit), **Next badge** (progress to `derivedBadges().next`), **Evening reflection prompt** (links to WS8), **Quote** (WS10, optional as a card), later a **League** card (WS11).
- Time-aware order: mornings lead with Yesterday; Mondays lead with Week recap; evenings surface the reflection prompt and streak-at-risk.
- Tone: say "needs a nudge", never "weakest". Hide weekly facts until there is at least a week of data (matches the existing honest first-week state).
- A tap on a card opens a detail sheet with the full list (which habits were done or missed).
- Autoplay covers only the first 3 cards, once per day, so the motion never runs long. Quiet reward style and reduced motion: no autoplay.

### WS13. Onboarding refurbish (LOCKED scope, built together with WS6 sign-in and sync)

- Redesign from the Welcome screen: a hero image or background treatment for a world-class first impression, improved steps, and a sign-in or restore step (Google) once WS6 exists.
- Fix the visible focus ring on the "Welcome to Telos" heading (seen on desktop Chrome; programmatic focus on the heading should not draw an outline).
- Keep the existing tap-count budget test and the Back-button behaviour.

### WS14. Quote bank pipeline (PENDING P4)

- The bank is produced in a separate chat from a prompt (given in chat) and delivered as `quotes.json` plus a `QUOTES-REVIEW.md` list of anything needing verification.
- Fields: `id`, `text`, `author` (null for originals), `source`, `kind` (classic, proverb, original), `confidence`, `tone` tags, `moment` (morning, evening, any), `faith` flag.
- Built by us into a lazy `src/domain/quotes.ts` with a validation script (schema, length, duplicates) that runs in CI.

### WS15. Bulk actions on habits (LOCKED, P12 approved)

Today (verified in code): the Habits tab has filters (All, Today, Streaking, Paused), search, a rows or cards view, an Edit order mode with arrows, and an Archived list with Restore. Archive and Pause exist only one habit at a time (in the habit detail). There is no permanent delete: `store.ts` has `archiveHabit`, `restoreHabit` and `setHabitPauses`, but nothing that removes a habit.

Proposal:
- **Select mode:** long-press a row (about 500 ms, with a short haptic) starts it and selects that row. A visible "Select" button in the header does the same, because long-press cannot be discovered by everyone and is not available to keyboard or screen-reader users. Tapping rows toggles them. The header shows "N selected" with Select all and Cancel. The phone's Back button exits it. It cannot run together with Edit order.
- **Action bar** above the bottom nav: **Pause** (reuse the existing pause choices), **Resume** (when the selection includes paused habits), **Archive**, and **Move to Season**.
- **Delete:** not in the main bar. Permanent delete lives only in the Archived list, behind a confirmation that says history, journal notes and streaks go with it. Delete is implemented as a tombstone (`deletedAt`), not a hard delete, so sync can carry it to other devices.
- **Undo:** every bulk action shows an Undo toast that restores the previous state in one step.
- **Store:** new batched methods (`archiveHabits`, `setHabitsPauses`) that run in a single Dexie transaction and one commit, and call `reconcileChallenges` once. Habits with a running timer are finalized the same way `archiveHabit` does today.
- **Warnings:** if a selected habit belongs to a running challenge or an active Season, say so before archiving.
- Screen-reader announcements for counts, 48 px targets, reduced-motion friendly.

### WS16. Navigation placement for leagues (LOCKED, P11 approved)

The bottom nav today is four tabs: Today, Habits, Progress, You. Challenges already live inside Progress. Proposal: no fifth tab at launch. Leagues become a segment inside Progress, with a League card in the Today carousel and an entry in You. Reasons: a fifth tab crowds the bar, leagues need sign-in so a tab would be empty for signed-out people, and a new social feature needs usage before it earns a tab. If leagues prove popular, promote them to their own tab later.

---

## 4. Passes and batches (outline for approval; Pass 10a is approved to start)

**Pass 10a: Fixes and diagnostics (BUILT, awaiting device check; see DEVICE-CHECKLIST-P10A.md)**
- A1. `NumberField` (draft text, steppers, presets) in Count target and Timer minutes, plus a test that blocks raw `type="number"` elsewhere.
- A2. Install capture: call `startInstallCapture()` in `main.tsx`, startup integration test, `screenshots` and `description` in the manifest, register `precachePlugin` in `vite.config.ts` and confirm `dist/sw.js` lists files.
- A3. Notifications hardening: monochrome `badge-96.png` wired into `sw.js`, `push-send` error logging and failure counts, windowed due logic with a last-sent marker, push-host allowlist and rate limit in `push-sync`, remove the duplicate cron job after inspecting it, `supabase/README.md` with deploy commands, secrets and the GRANT rule.
- A4. Diagnostics view and **Send test notification** in Reminders, plus automatic resubscribe on a VAPID key mismatch.
- A5. Gate: `tsc`, tests and `vite build` pass, and the Android checklist is ticked.

**Pass 10b: Install modal**
- B1. Trigger after the first habit completion, 30-day backoff, one interruption per session. **BUILT.** LOCKED details: fires on the first completion of each session (any rise in today's done count, after 1.5 s, cancelled by Undo); Android/Chrome only until B3; never while a challenge closeout, Add habit or setup replay is open; "Not now" in any form starts the shared 30-day pause. The session limit lives in `src/lib/sessionPrompt.ts` for the tour and the notification ask to reuse.
- B2. Android flow: pre-prompt, premium loader, `appinstalled` success state. **BUILT.** Stages: offer, loader while the browser's dialog is open, loader while it installs, success ("Find Telos on your home screen") on `appinstalled`. If no report arrives in 15 s it says "Telos is on its way" rather than claiming success. Declining starts the 30-day pause; closing mid-install is not a refusal. The loader holds still with reduced motion; Quiet reward style gets no gold sweep.
- B3. iPhone illustrated guide and non-Chrome fallback; notification ask after install. **BUILT.** LOCKED details: the iPhone/iPad guide uses the same trigger and 30-day pause as Android ("Got it" starts the pause); Safari gets illustrated steps, other iPhone browsers and in-app browsers get "open in Safari" with Copy link; iPad is detected (Mac user-agent plus touch). Reminders ask: once per device (`telos.notifyAsked`, cleared by Erase); on Android it is the second step of the success sheet; on iPhone and desktop it is its own sheet on the first completion in the installed app; "Turn on reminders" asks the browser and only switches Reminders on if allowed; Not now means never asked again by this flow. One interruption per session covers all of it.
- B4. Tests and device checklist.

**Pass 10c: Habit bulk actions** (WS15)
- C1. Batched store methods with Undo. **BUILT:** `archiveHabits`, `setHabitsPauses`, `pauseHabits`, `resumeHabits`, `assignHabitsToSeason` in `src/state/store.ts`; each runs in one transaction and one commit, returns `{ changed, skipped, undo }`, and Undo restores exactly what it changed (later edits are left alone). LOCKED for 10c: delete has a confirmation and no Undo; tombstones live in a separate `tombstones` table (Dexie v4), not a flag on `Habit`; Move to Season skips habits already in another Season and says how many; selection hides the filters and search; the Archived list's select mode offers Delete only (Restore stays per row).
- C2. Select mode on the Habits tab. **BUILT.** Select button and a 500 ms long-press (cancelled by a finger move of more than 8 px; the click after a long press is swallowed); round tick marks; header shows "N selected" with Done; Select all / Clear apply to the rows on screen, selection is pruned to what is visible; filters, search and the archived list are hidden while selecting; Back, Done, the Seasons segment and an action all end select mode; action bar above the nav (Pause, Resume, Move, Archive) lifts the toast so Undo stays visible; an Archive that touches a running challenge or Season asks first. Archived-list Delete arrives in C3.
- C3. Delete from the Archived list. **BUILT.** `tombstones` table (Dexie v4, additive; nothing reads it until Pass 13); `store.deleteArchivedHabits` removes the habit, its logs, shields and habit notes and takes it out of its Season's list in one transaction, and refuses habits that are not archived; no Undo, the confirmation sheet gives exact counts (logged days, notes) and says only an exported backup can bring things back. LOCKED: finished challenges are left untouched and keep their result (their detail screen notes deleted habits); the backup check now requires existing habits only for an *open* challenge, so a backup taken after a delete can still be restored; Restore drops the tombstones of habits that return, Erase clears them all. Archived list: a visible Select button and long-press start a separate select mode (Delete only, active habits hidden, Restore stays per row).
- C4. Tests, accessibility pass, and the rest of `DEVICE-CHECKLIST-P10C.md`.

**Pass 9: Celebrations** (existing plan; owner confirms placement).

**Pass 10d: App tour** (WS5). **BUILT, awaiting device check; see `DEVICE-CHECKLIST-P10D.md`.**
- D1. Engine: `src/lib/tour.ts` (steps, saved progress in `telos.tour`, next-step rule) and a lazy `src/app/tour/Tour.tsx` (spotlight, card, live-region announcement). D2. The five steps (P3 resolved, below) and the anchors. D3. Replay from About and Erase wiring. D4. Tests and checklist.
- LOCKED, P3: five marks. **1 Today, "Tap the circle"** (done when a habit is completed, however); **2 Today, "Add anything else"** (done when the Add sheet opens; held back 2.2 s after the first completion so it never covers the Undo toast); **3 Habits, "Change several at once"** (Select button); **4 Progress, "Try a challenge"** (Challenges button); **5 You, "Set your reminders"** (Reminders row). Marks 3 to 5 appear on the person's own first visit to that tab. Every mark has Skip step and Skip tour. Escape hides a mark until the next visit to that screen.
- LOCKED: only a first-run setup or Replay tour starts it; people who already use Telos see nothing. No saved state means no tour. The old first-Today hint is gone (it was step one's job).
- LOCKED: the first mark takes the session (the install offer waits for the next visit); a Replay does not need a free session; later marks never claim it but never show over a sheet, and while any mark is on screen the install and reminders offers wait.
- DECISION CHANGED from the proposal: the phone's Back button is **not** intercepted. Layers in `backstack.ts` pop the newest history entry, so releasing a mark's layer after a tab change would remove the wrong entry. Back keeps doing what it always did, the mark simply goes when the screen changes and returns on the next visit; progress is saved either way.
- The dim layer never blocks a touch and the tour never moves focus.
- Verified: `tsc` clean, 867 tests pass (81 files, including the tour state, overlay and in-app integration suites), `vite build` passes. The tour overlay and its words are a lazy chunk (about 2.9 KB gzip); the first load grew by about 0.5 KB gzip (206.49 to 206.96 KB), still far over the 150 KB target. Pass 11 owns getting it down.

**Pass 12: Local content (no account needed)**
- E1. Today carousel summary cards, cap 5 (WS12). E2. Quotes wired in: lazy chunk, validation script, Today placement, daily rotation (WS10). E3. Reflections with free-text answers, sync-ready (WS8).

**Pass 13: Accounts, sync and onboarding refurbish** (WS6, WS13)
- F1. Supabase migrations with RLS and explicit GRANTs. F2. Google sign-in and the profile picture on the You tab and You screen. F3. Sync engine (outbox, tombstones, last write wins). F4. First sign-in merge flow. F5. Onboarding refurbish from the Welcome screen. F6. Account deletion, export, keep-alive and off-platform backup.

**Pass 14: Leagues** (WS11, placement per WS16)
- G1. Schema and RLS. G2. Create and join: invite link and code, prorated joining. G3. Weekly rounds, scoring and standings. G4. Cheers and push. G5. League card in the carousel.

**Pass 11: Performance and bundle** (existing). Placement before launch to be agreed (P9).

**Pass 15: Habit templates (Plans)** (WS9). Last, in its own chat.

## 5. Pending decisions

| # | Decision | My proposed default |
|---|----------|---------------------|
| P1 | Reflections: confirm what the tester used; prompt set; chips plus free text | Build as WS8 after the tester's screenshot confirms the gap |
| P2 | Plans: which personas ship first; apply as a Season or not | 6 student plans plus 4 other personas at launch |
| P3 | Tour: number of steps and exact copy | 5 steps, copy drafted together |
| P4 | Quotes: size, content sources, daily rotation and context-aware picks | 365 plus original lines, daily, no timed swap |
| P5 | Sync conflict policy and merge on first sign-in | Last write wins per record, never silent overwrite |
| P6 | Optional end-to-end encryption of synced data | Not at first; decide before sync build |
| P7 | Free-plan pause mitigation and off-platform backups | Keep-alive ping plus a scheduled export |
| P8 | League scoring formula, size, round length, rank visibility | Consistency-based, 10 members, weekly, show your own rank plus top 3 |
| P9 | Launch gate | RESOLVED: people already use the app, so there is no gate; ship pass by pass. Placement of Pass 9 and Pass 11 still to agree |
| P10 | Carousel: LOCKED cap 5 (hard cap 6), autoplay first 3 cards once per day. Open: exact new cards | Yesterday, Week recap, Next badge, Reflection prompt |
| P11 | Leagues placement | Segment inside Progress, no fifth tab at launch |
| P12 | Bulk actions design | Long-press plus Select button, action bar, delete only from Archived |
| P13 | Google photo switch | RESOLVED: no switch, the photo always shows |

---

## 6. Appendix: notification triage summary

Run the SQL tests from the chat walkthrough in the Supabase SQL editor, in order: extensions, subscription rows, cron job, cron runs, HTTP responses, then a manual function call. Reading the results:

- No subscription row: the problem is on the phone side (env vars baked into the build, permission, subscribe, or the `push-sync` JWT check).
- Row present, HTTP 403 from `push-send`: `CRON_SECRET` mismatch.
- HTTP 401: JWT verification is on for the function.
- HTTP 404: function not deployed or wrong URL.
- HTTP 500: a missing or invalid secret (VAPID keys, `VAPID_SUBJECT`) or a database error.
- HTTP 200 with `sent: 0`: nothing is due. Compare the habit time and weekday with the local time computed in SQL.
- HTTP 200 with `sent > 0` but nothing arrives: VAPID key mismatch with the stored subscription, or Android notification settings and battery restrictions.

### Triage result, 8 December 2026 (from the owner's SQL screenshots)

- `push_subscriptions` has **0 rows**.
- Two cron jobs exist and both run every minute: `telos-push` (jobid 2) and `telos-push-send` (jobid 3). The repo only defines `telos-push-send`. `telos-push` is unexplained and must be inspected, and removed if it is a leftover duplicate.
- Cron runs succeed. Every `net._http_response` row is **HTTP 500 with the body `db`**. That plain-text body comes from `push-send` when its database query fails.
- Leading cause: Supabase stopped auto-granting privileges on new `public` tables to existing projects from 30 October 2026. `push_subscriptions` was created after that, so `service_role` has no privileges on it. That fits both symptoms (push-send cannot read it; push-sync cannot insert, so the table stays empty).
- Fix to try: `grant select, insert, update, delete on table public.push_subscriptions to service_role;` (nothing to `anon` or `authenticated`), then re-run the HTTP response query.
- **Future rule:** every new table (sync and leagues included) ships with `enable row level security`, explicit policies and explicit `GRANT`s to `authenticated` and `service_role` in the same migration.

### Pass 10a: what was built, and what was deferred

Built: NumberField (both inputs); install capture wired in `main.tsx`; precache plugin registered (build stamps 23 files); monochrome badge wired in `sw.js`; `push-send` logs failures, reports `failed`, uses a catch-up window with `last_run_at`; `push-sync` allowlists real push hosts, caps body size and table size, and supports a `test` action; Troubleshooting section with Send test notification; automatic resubscribe on a VAPID key mismatch; `supabase/README.md`.

Deferred: manifest `screenshots` (needs real phone screenshots from the owner); removing the second cron job (the owner inspects `cron.job` and unschedules it); rate limiting beyond body and table caps.
