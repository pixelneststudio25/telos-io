# Telos — Pass 5 Build Blueprint

**Pass:** 5 — Habits and Seasons  
**Plan basis:** `TELOS-PLAN.md`, locked v1.3/v1.3.1 decisions, plus a direct audit of `telos-pass4-ui-refinement.zip`  
**Prepared:** 4 December 2026  
**Status:** Implementation in progress. P5.1 foundations and the initial P5.2–P5.4 Habits/Seasons experience are implemented in the working source. The user's prior deployment (`f0f9171`) verified the P5.1 TypeScript correction; this new feature revision still requires Vercel typecheck, test, production-build and browser acceptance verification.
**Decision update:** 4 December 2026 — Global Pause mode pauses habit tracking only. Season dates continue to advance and Season end dates do not move.

---

## 0. Mission

Build the real **Habits** experience and the complete first version of **Seasons** on top of the existing Telos Vite + React + TypeScript + Motion + IndexedDB application.

Pass 5 must make the Habits tab useful every day: a person can find a habit, understand its schedule and streak, open its details, edit it, reorder it, archive it, restore it, and review its history. They can also create and manage user-defined Seasons, attach existing habits, create temporary habits for a Season, and see the Season reflected on Today.

The experience must feel like one coherent Telos product. Do not rebuild Today or the Add sheet, introduce a second design system, or make the Habits tab a generic settings list.

**Pass 5 is not complete because the screens render. It is complete only when the data lifecycle, migration, backup compatibility, interaction states, accessibility and responsive browser checks are verified.**

## 1. Source audit: what the current package actually contains

The following is based on the contents of the latest supplied `telos-pass4-ui-refinement.zip`, not an assumption based on the old Pass 7 application.

### Already present and to be reused

- Four-tab navigation: Today, Habits, Progress and You.
- `Screen`, `ScreenTitle`, `Sheet`, `SwipeRow`, `EmptyState`, the floating Add button and the existing motion tokens.
- Four habit types: `done`, `count`, `timer` and `checklist`.
- Habit fields for schedule, weekly target, reminder, icon, hue, creation date, archive date, end date, allowed misses, streak preference, season link, intention, cue and order.
- Checklist items with created/archived dates and schedule history.
- Streak and weekly-target calculations in `domain/streak.ts` and scheduling/completion logic in `domain/schedule.ts` and `domain/today.ts`.
- IndexedDB tables for habits, logs, day notes, seasons and shields.
- A `Season` type and a season link on a habit. The Add sheet can select an existing Season and keeps `Season.habitIds` and `Habit.seasonId` in sync in its current save path.
- A Season card in the Today carousel for an in-range Season.
- The custom Season picker, custom switches and the five-step Add/edit sheet.

### Missing or incomplete in the current package

| Area | Current source state | Pass 5 requirement |
|---|---|---|
| Habits tab | Placeholder only; it displays a count or an empty state | Real list, Habits/Seasons segmented control, search, row actions and archive access |
| Habit detail | No detail screen or detail route | Detail overview, schedule, reminder, streak, completion, heatmap and journal |
| Reorder | No Store reorder operation or Habits-list reorder UI | Persisted drag reorder with accessible alternatives |
| Archive/restore | `archivedAt` is understood by scheduling, but no user-facing Store actions or restore UI exist | Archive and restore without deleting history |
| Seasons | Data type/table and Today card exist; no create/list/detail management UI | Create, edit, view and close Seasons |
| Season lifecycle | No temporary-habit marker or end-of-Season reconciliation | Auto-archive temporary habits, exactly once and date-correctly |
| Habit journal | `Note` is `{ date, text }`, representing a day-level note; it is not habit-specific | Add a separate, habit-linked journal while preserving day notes |
| Store consistency | Store has `updateSeason`, but no atomic Season/habit assignment or full lifecycle actions | Centralized atomic operations and invariants |
| Rewards | Current `Data` and types contain no badge/reward collection | Do not invent a second badge system; expose the Season-complete event for Pass 9 |

### Important existing constraints

1. `Habit.seasonId` is singular, while `Season.habitIds` is a list. The current model therefore expresses one Season assignment per habit. Pass 5 will enforce and explain that constraint rather than silently allow contradictory links.
2. `Habit.endsAt` already affects scheduling. It is not, by itself, proof that a habit is temporary or should be archived. A separate explicit field is needed for end-of-Season archiving.
3. The current global Pause mode is stored under `settings.pause` and affects habit scheduling. The current code does not have a per-Season pause state.
4. The current package's Pass 4 deployment has not yet been confirmed green in this conversation. A clean baseline build is the first technical gate before Pass 5 is merged.

## 2. Product and design guardrails

These remain governed by the locked Telos plan:

- **Light mode leads.** Dark mode is derived and must be equally complete.
- Figtree carries UI text; Newsreader is reserved for hero moments.
- The goal line, restrained blue-teal accent, ink primary actions and earned-only gold remain the visual signature.
- Card radius 24 px, sheet radius 32 px, control radius 16 px, and the existing spacing scale remain consistent.
- No generic dashboards, unnecessary borders, default browser selects, emoji icon pickers or three-dot menus on every row.
- Touch targets are at least 48 px.
- Motion follows the approved map: subscreens push from the right; sheets rise; disclosure expands vertically; reorder uses FLIP/layout motion; reduced motion replaces travel with a short fade.
- Animate transform/opacity where possible. Do not animate layout properties manually or introduce a new animation dependency.
- Keep the current four-tab navigation. Seasons live inside the Habits tab; do not add a fifth tab.
- Local-first remains absolute: no accounts, sign-in, sync or server requirement.

## 3. Pass 5 scope

### Included

1. Habits tab composition and active-habit list.
2. Habits / Seasons segmented control.
3. Conditional search when there are more than seven active habits.
4. Habit rows with name, readable schedule, habit type, icon/color and streak.
5. Row swipe actions: Edit and Archive; keyboard-accessible action controls.
6. Long-press drag reorder with accessible move-up/move-down controls.
7. Archived habits view and Restore.
8. Habit detail subscreen and 12-week history heatmap.
9. Habit-specific journal entries.
10. Season templates, creation, edit, list and detail views.
11. Attach existing habits to a Season and create temporary Season habits.
12. Season date lifecycle, close-out and idempotent temporary-habit archiving.
13. Today Season-card integration and data/store consistency.
14. Database migration, backup format compatibility, automated tests and browser verification.

### Explicitly out of scope

- Progress tab redesign, insights, weekly recap, challenges and progress heatmap: Pass 6.
- You/settings hub, backup UI, CSV export, storage screen and global Pause UI redesign: Pass 7.
- Final onboarding: Pass 8.
- Badge catalogue, XP, level, reward-style effects, sound pack and final haptics: Pass 9.
- Install prompt, shortcuts, update banner, desktop rail and command palette: Pass 10.
- Full launch audit: Pass 11.
- Cloud accounts or sync: not in scope at all.

Pass 5 may add the minimum data event needed for Season completion, but must not build a parallel badge or rewards framework.

## 4. Information architecture and screen behavior

### 4.1 Habits tab shell

The Habits tab should follow the existing large-title pattern:

1. Large collapsing title: **Habits**.
2. Segmented control: **Habits | Seasons**.
3. The selected segment's content.
4. Floating Add remains visible on this tab and opens the existing Add sheet.

The segmented control is a peer switch, not a new navigation tab. Its thumb/indicator slides; content changes with a restrained fade/rise. The control must expose proper tab/selected semantics to assistive technology.

### 4.2 Active Habits list

- Show active habits in the user's saved manual order. Do not re-sort this screen by reminder time; Today already has its own next-up ordering.
- Each row contains:
  - The habit's chosen outline icon in its soft tinted rounded-square tile.
  - Habit name as the primary line.
  - A short, human-readable schedule (for example, `Every day`, `Mon · Wed · Fri`, or `4 times a week`).
  - A compact type label/glyph for Done, Count, Timer or Checklist.
  - Current streak when streak tracking is enabled; weekly-target habits display the weekly streak unit. Do not show a fake zero streak as a badge.
  - A quiet chevron to indicate that the row opens details.
- Keep the row visually calm. Do not add a three-dot action button.
- The row itself opens the detail view. Editing remains a distinct action.
- Empty state uses the existing Telos illustrated empty-state language and the action **Create a habit**.

### 4.3 Search

- Search appears only when there are **more than seven active habits**, as specified.
- Search matches habit names case-insensitively after trimming whitespace. It must not mutate order or saved data.
- Search results preserve manual order and still support opening details and row actions.
- A no-match state should say `No habits found` and offer a clear action to clear the search; it must not pretend the account has no habits.
- Search input remains usable with the software keyboard open and must not cause horizontal overflow.

### 4.4 Habit row actions and reordering

- Swipe right reveals **Edit**; swipe left reveals **Archive**. Use the existing `SwipeRow` interaction model and consistent action widths. Never use native context menus.
- Action buttons must be actual buttons and reachable with keyboard and screen readers.
- Long-press on the row's dedicated drag handle lifts the row subtly (scale about 1.02 and deeper shadow); neighbors move into place. Restrict drag initiation to the handle so ordinary scrolling and row navigation do not become unreliable.
- On devices or assistive modes where dragging is unavailable, show accessible `Move up` / `Move down` actions in the row's accessible action set. These use the same reorder method.
- Reorder only active habits. Archived habits retain their own historical order and do not unexpectedly jump into the active sequence when restored.
- Persist order immediately through the Store. Normalize active order to contiguous values after reorder, archive or restore.
- Do not reorder while a search query is active; explain this unobtrusively, or hide the drag handle until search is cleared. This avoids changing an order based on a filtered subset.

### 4.5 Archive and restore

- Archive replaces permanent delete. No habit, log or journal entry is hard-deleted in this pass.
- Archiving stamps `archivedAt` with the user's local date key. It stops the habit from appearing in Today from that date forward while keeping all earlier logs/history intact.
- If the habit has a running timer, stop/fold the elapsed session safely before archiving and clear the persisted timer reference.
- If the habit belongs to a Season, keep the Season relationship as historical membership. The archived habit remains visible in Season detail with an `Archived` state, but it no longer participates in active habit tracking. Unassigning from a Season is a separate explicit action.
- Provide a clear undo toast after archive. Undo restores the previous `archivedAt` and the prior Season relationship if still valid.
- An **Archived** destination is available from the Habits screen (for example, a small text link beneath the active list). It shows archived habits separately with **Restore** actions.
- Restoring clears `archivedAt`, preserves `createdAt`, logs, checklist history and journal entries, and appends the habit to the end of the active manual order.
- If a Season has already ended, restoring a habit that was automatically archived at that Season's end must not silently reactivate its expired temporary behavior. Offer a clear choice to restore it as an ordinary habit or assign it to a new active/upcoming Season. The old Season remains linked for historical detail unless the user explicitly unassigns it.

### 4.6 Habit detail subscreen

Open from a row with the approved right-to-left navigation push and swipe-back behavior. Structure:

1. Back control and centered/collapsing title.
2. Rich but restrained hero: tinted habit icon tile, name, type and a short schedule description. Avoid a generic full-screen gradient for ordinary habits; reserve rich hero treatments for special Season/Challenge screens as the master plan specifies.
3. A compact action row: **Edit**, **Archive** (or Restore if archived), and a contextual action only if useful. No destructive Delete action.
4. Key facts in clean grouped surfaces:
   - Schedule and weekly target, if applicable.
   - Time of day and reminder.
   - Current streak and best streak only if the domain has a trustworthy calculation available; do not invent one from incomplete logs.
   - Completion rate since creation, with its denominator explained in the UI.
   - Season assignment and whether the habit is temporary for that Season.
   - Intention and `After I…` cue when supplied.
5. A **12-week mini heatmap** with clear weekday orientation and accessible text descriptions. It must use the same schedule/completion truth as Today, not a separate approximate formula.
6. A habit-specific **Journal** section, newest first, with date, note text, add/edit and delete/archive behavior defined below.

Detail screens must work for archived habits too; historical information stays visible, and only actions that change future behavior are disabled or changed to Restore.

### 4.7 Completion-rate and heatmap rules

Use domain helpers; keep calculations out of JSX.

- **Daily habits:** denominator = scheduled dates from `createdAt` through today, inclusive, excluding dates outside the habit's valid range and dates suspended by global Pause mode. Numerator = completed scheduled dates.
- Skips and shields are neutral for streak continuity but are still visible as distinct heatmap states. They are not falsely shown as completed.
- **Weekly-target habits:** measure eligible completed weeks against weeks in which the habit was eligible. Do not compare a weekly target to a daily denominator. Exclude a partial week before the habit existed; do not let the current incomplete week create a misleading failure.
- For habits with very little history, show an honest early state rather than a large percentage with a misleading denominator.
- Heatmap states distinguish completed, scheduled-but-open/missed, skipped, shielded/paused and unscheduled. Future dates are not rendered as past performance.
- 12 weeks means 84 local calendar dates, using `DateKey` helpers to avoid UTC/daylight-saving drift.

### 4.8 Habit-specific journal

The existing `Note` model is day-level (`date`, `text`) and must remain unchanged for compatibility. Add a separate `HabitNote` model rather than changing the meaning of existing notes.

Each HabitNote contains:

- Stable `id`.
- `habitId`.
- Local `date` key.
- `text`.
- `createdAt` timestamp and `updatedAt` timestamp (ISO strings or epoch milliseconds, chosen consistently across the app).

Behavior:

- Add a note from habit detail; edit an existing note; delete only after an in-app confirmation.
- Sort newest date first, then newest update.
- Preserve journal entries when a habit is archived, restored or moved between Seasons.
- Keep notes when a habit is archived; do not cascade-delete on archive.
- Show a thoughtful empty state, not a blank box.
- Validate non-empty content after trimming. Preserve intentional line breaks.
- Notes are local-only and included in lossless backup/restore.

### 4.9 Seasons segment

The Seasons segment shows user-defined Season cards grouped by lifecycle:

- **Active now** — the current local date is within the inclusive `startsAt`/`endsAt` range.
- **Coming up** — `startsAt` is after today.
- **Past Seasons** — `endsAt` is before today.

Within a group, sort by start date, newest first for active/past and soonest first for upcoming. Use a compact editorial card with Season name, date range, day progress, intention when present, and the number of attached habits. Avoid showing a meaningless progress percentage before a Season starts.

A Season-empty state offers **Create a Season** and explains that a Season is a user-defined period for a focused set of habits.

### 4.10 Create and edit a Season

Use a bottom sheet consistent with the existing Telos sheet. It must support both new and edit modes and preserve inputs when stepping backward or opening a picker.

Fields:

1. **Name** — required, trimmed, sensible length limit; no auto-generated religious or cultural names.
2. **Template** — `7-day reset`, `30-day sprint`, `Exam period`, `Custom`. Templates only prefill name/duration; they do not imply a calendar or cultural event.
3. **Starts** — local date, default today for a new Season.
4. **Ends** or **Length** — inclusive local date range. Validate that the end is not before the start. A 7-day template is start + 6 days; a 30-day template is start + 29 days.
5. **Intention** — optional, short and personal.
6. **Habits** — attach existing active habits; show whether each is already assigned to another Season. Provide a clear `Create a temporary habit` path that opens the current Add sheet with this Season preselected.

The form must be keyboard-safe, use custom Telos date/list controls where a native control would break the visual language, and use an in-sheet confirmation for discard. Saving is local and immediate.

### 4.11 Temporary habits in a Season

A Season may contain existing habits that continue afterward and temporary habits that should archive automatically when the Season finishes.

- Add an explicit `Archive at Season end` / `Keep after Season` choice for habits created from a Season. The default for an ordinary habit created from the global Add button remains **Keep after Season**.
- Store this choice explicitly; do not infer it from `endsAt`.
- A temporary habit is active through the Season's `endsAt` date. Its `archivedAt` is set to the day after the inclusive Season end date.
- The end-of-Season operation must be idempotent: running it on every app boot or resume must not duplicate work, rewrite dates or archive an ordinary attached habit.
- If a Season's end date is edited later, reconcile its temporary habits safely. If the end is extended before the old end passes, remove only the automatic archive stamp created by that Season and restore the habit through the new end. If the end is shortened into the past, apply the correct `endsAt + 1` archive date. Preserve any manual archive date; never overwrite a manual user action.
- If an active timer belongs to a temporary habit at Season end, stop it at the correct end boundary, persist accumulated time only through the Season's final day, and clear the running timer.

### 4.12 Season detail and close-out

Season detail should include:

- Back control, Season name and inclusive date range.
- A distinctive but restrained hero with `Day N of M` for active Seasons, `Starts in N days` for upcoming Seasons, and a completed state for past Seasons.
- Intention.
- Attached habits, showing active/archived and temporary/ongoing status.
- Add existing habit, create temporary habit, edit Season and end/delete actions as applicable.
- Progress based on the Season's own date window and attached habits, using truthful scheduled/completed counts.
- For a completed Season, a close-out sheet that summarizes the Season and temporary-habit archival. It should be queued once and dismissed/acknowledged persistently.

**Rewards integration:** the latest audited package contains no badge collection or rewards model, despite the older plan text saying the Season-complete badge already exists. Pass 5 must record a durable `seasonCompleted`/close-out event or state that Pass 9 can consume. Do not claim a badge was awarded until the Pass 9 reward system exists. The close-out sheet itself is Pass 5.

### 4.13 Today integration

- Keep the existing Today Season card and its visual placement.
- Its `Day N of M` count must agree exactly with the inclusive local date range shown in Season detail.
- If multiple Seasons are active, preserve the existing Today selection rule (the most recently started active Season) for this pass, while the Habits/Seasons segment lists all of them. Do not create conflicting Today cards in this pass.
- A Season that has ended must not remain on Today as active.
- When a Season is upcoming, it belongs in the Seasons list and does not appear as an active Today Season card.

## 5. Domain, Store and persistence plan

### 5.1 Type changes

Add only the fields needed to make the behavior explicit and recoverable:

- `Habit.archiveAtSeasonEnd?: boolean` — explicit temporary-habit behavior. Missing/undefined means `false` for all existing habits.
- `Habit.seasonAutoArchive?: { seasonId: string; date: DateKey }` — records the exact automatic archive stamp created by a Season, so a later date extension can undo only that automatic action and never erase a manual archive.
- `Season.closeoutSeenAt?: DateKey` — persists that the user has acknowledged the close-out presentation.
- `HabitNote` — as defined in section 4.8.
- `Data.habitNotes: HabitNote[]` — default empty array.

Do not add redundant Season status fields if active/upcoming/past can be derived reliably from `startsAt`, `endsAt` and today's local key.

### 5.2 Database migration

- Bump Dexie from database version 1 to version 2.
- Add a `habitNotes` table with indexes for `id`, `habitId`, `date` and `[habitId+date]` as required by the read/write paths.
- Preserve the existing `notes` table and all existing rows exactly as they are.
- Existing habits default to `archiveAtSeasonEnd: false`; existing Seasons have no close-out acknowledgement until they actually end.
- Migration must be idempotent and must not clear/rewrite logs, shields, notes, checklist history or timer data.
- Update `loadAll`, `replaceAll`, `emptyData`, the Store and database tests for `habitNotes`.

### 5.3 Backup compatibility

- Bump the exported backup envelope to version 3 when `habitNotes` and new fields are shipped.
- Continue accepting existing v1 legacy data and v2 backups. Missing `habitNotes` becomes `[]`; missing new optional fields retain safe defaults.
- Validate v3 data before changing the database. A bad file must make no partial changes.
- Export every habit note, Season field, habit flag, log and existing data field. Restore must round-trip losslessly.
- Add tests proving v2 imports correctly and v3 export/import preserves HabitNotes and temporary Season settings.

### 5.4 Store API and atomicity

Create explicit Store methods rather than writing cross-table logic from components. Expected operations:

- `createSeason`, `updateSeason`, `removeUpcomingSeason` (or a clearly named delete operation), and a single transaction for Season/habit membership changes.
- `assignHabitToSeason` / `unassignHabitFromSeason` that update `Habit.seasonId` and `Season.habitIds` together.
- `archiveHabit` and `restoreHabit` preserving logs, checklist history, notes and journal.
- `reorderHabits` that normalizes and persists active order.
- `addHabitNote`, `updateHabitNote`, `deleteHabitNote`.
- `reconcileSeasonLifecycle(today)` that performs automatic end-of-Season behavior idempotently.

In-memory state must update optimistically and emit one coherent snapshot per logical operation. IndexedDB writes involving both habits and seasons must use one Dexie transaction. On failure, preserve existing Store error handling and surface a recoverable error toast; do not leave only one side of a Season relationship saved.

### 5.5 Relationship invariants

At all times:

- If a habit has `seasonId`, that Season exists and includes the habit id in `habitIds`.
- If a Season includes a habit id, that habit exists and points back to that Season.
- Archiving a habit does not erase Season membership; the Season detail keeps the archived habit as part of its history. Explicit unassignment updates both sides atomically.
- A habit belongs to at most one Season in the current model.
- Removing a Season must not delete habits or logs. Detach them after clear confirmation. Past Season history must not be silently erased.
- Archiving a habit removes it from live tracking but preserves Season membership, the Season's historical record and the habit's past data.
- Reordering never changes ids or history.

## 6. Motion and interaction choreography

Use the existing `motion/react` package and motion tokens.

| Moment | Required behavior |
|---|---|
| Habits/Seasons segment | Indicator slides; content fades/rises lightly, about 250–300 ms |
| Habits list entry | First few rows rise/stack with the approved modest stagger; no excessive cascading |
| Open habit detail | Push from right with 20% parallax on the prior screen; swipe-back follows the gesture |
| Archive | Row collapses/fades out; undo toast rises from bottom; no destructive celebration |
| Restore | Row rises into the end of the active list and settles |
| Reorder | Lift handle/row, neighbors slide with layout animation; release settles on a soft spring |
| Season sheet | Rises from bottom with scrim and background depth cue |
| Season detail | Hero fades in; content cards rise and stack below |
| Season close-out | Sheet rises; content is calm and reflective. Gold is used only if an actual reward is earned |
| Reduced motion | Replace travel with the approved 150 ms fades; preserve state feedback and focus |

Every gesture must be interruptible and must not block taps or keyboard actions. Avoid animating height directly with CSS; use the existing motion layout/disclosure pattern.

## 7. Implementation sequence

Do the work in this order so the data model is safe before the UI depends on it.

### P5.0 — Baseline and branch safety

1. Start from the latest `telos-pass4-ui-refinement.zip` source, not the Pass 3 ZIP or an earlier Pass 4 working archive.
2. Confirm the deployed Git commit includes the custom Season picker, corrected switches and reported TypeScript fixes.
3. Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` before changing code.
4. If any baseline check fails, fix that first and keep the fix isolated. Record the green commit as the Pass 5 base.

**Gate:** current Pass 4 baseline is green. No Pass 5 feature code is merged on top of an unknown compile failure.

### P5.1 — Domain and persistence foundations

1. Add HabitNote and explicit temporary-Season fields.
2. Add Dexie v2 migration and update database load/replace behavior.
3. Upgrade backup to v3 while retaining v1/v2 import paths.
4. Implement Store operations and relationship invariants with transactions.
5. Implement and unit-test Season date/lifecycle reconciliation before exposing the UI.

**Gate:** migration, Store, archive/restore, relationship and backup round-trip tests pass.

### P5.2 — Habits list

1. Replace the placeholder `HabitsScreen` and its current count-only prop with Store-backed data.
2. Build the Habits/Seasons segment shell and active list.
3. Add readable schedule/type/streak presentation.
4. Add conditional search at more than seven active habits.
5. Add row-to-detail navigation, swipe Edit/Archive and accessible move controls.
6. Add drag reorder and persisted ordering.
7. Add Archived list and Restore.

**Gate:** list, search, archive, undo, restore and reorder work with real IndexedDB data at all target widths.

### P5.3 — Habit detail and journal

1. Add the right-pushing detail route and swipe-back.
2. Add summary, editable facts, schedule/reminder, streak and truthful completion rate.
3. Add the 12-week heatmap using shared domain helpers.
4. Add HabitNote create/edit/delete and empty state.
5. Verify archived details remain readable and history is not rewritten by edits.

**Gate:** every detail metric is covered by unit tests and every action works without losing existing logs.

### P5.4 — Seasons management

1. Build active/upcoming/past Season list groups.
2. Build create/edit Season sheet and generic templates.
3. Build attached-habit selection with one-Season-per-habit conflict handling.
4. Connect `Create a temporary habit` to the existing Add sheet with the Season preselected and end-archive behavior explicit.
5. Build Season detail and progress summary.
6. Add close-out queue and idempotent end-date auto-archive.
7. Reconcile Today Season card with the same date calculation.

**Gate:** a full Season can be created, populated, viewed, edited, completed and reopened after app restart with correct state.

### P5.5 — Accessibility, visual polish and QA

1. Keyboard-only run for segmented control, search, rows, swipe actions, drag alternatives, detail, forms and close-out.
2. Screen-reader labels and status announcements for archive/restore, reorder, search empty state and Season close-out.
3. Reduced-motion review of every new transition.
4. Light/dark contrast and visual review.
5. Browser layout and Playwright regression checks.
6. Re-run the full test/typecheck/build suite and record any remaining manual-device tests honestly.

**Gate:** Pass 5 acceptance criteria in section 8 are satisfied or clearly listed as device-only follow-ups; no unverified item is marked done.

## 8. Acceptance criteria / definition of done

### Functional

- [ ] Habits tab lists every active habit exactly once in persisted manual order.
- [ ] Schedule, type and streak labels agree with the domain data for all four habit types and weekly-target habits.
- [ ] Search only appears above seven active habits, preserves order, and has a proper no-match state.
- [ ] Opening a row shows its detail page; Edit opens the existing Add/edit sheet in edit mode.
- [ ] Archive preserves all logs, checklist item history and journal entries; undo restores the habit correctly.
- [ ] Restore returns archived habits to the end of the active list without recreating old logs.
- [ ] Reorder persists after reload and does not alter history.
- [ ] Detail completion rate and heatmap correctly distinguish scheduled, completed, missed, skipped, shielded/paused and unscheduled dates.
- [ ] Habit-specific journal entries survive archive, restore, backup and restore.
- [ ] Users can create, edit and view generic-template or custom Seasons.
- [ ] Existing habits can be attached; temporary habits are explicitly marked and automatically archived only after the inclusive Season end date.
- [ ] Season/habit links remain bidirectionally consistent after edit, move, archive, restore and Season removal.
- [ ] Season close-out appears once, survives reload and does not falsely claim a badge unlock.
- [ ] Today Season card and Season detail show the same current day/total count.

### Data safety

- [ ] IndexedDB v1 migrates to v2 without data loss.
- [ ] v1 legacy and v2 backup imports remain supported.
- [ ] v3 backup export/import is lossless, including HabitNotes and temporary Season settings.
- [ ] Bad backup input cannot partially replace data.
- [ ] Season lifecycle reconciliation is idempotent across repeated boot/resume calls.

### Responsive and interaction

- [ ] No horizontal overflow at 320, 375, 414, 768 and 1280 px.
- [ ] Screenshots reviewed in light and dark mode at 320, 375, 414, 768 and 1280 px.
- [ ] Search and forms remain usable with the on-screen keyboard open.
- [ ] Touch row swipes do not conflict with page scrolling; long-press reorder starts only from the handle.
- [ ] All controls have at least 48 px touch targets where applicable.
- [ ] No native select or browser-default confirmation dialog is introduced.
- [ ] Reduced-motion mode uses fades instead of travel.
- [ ] Keyboard-only navigation and automated accessibility scan pass for all new screens.
- [ ] No console errors in browser test runs.

### Engineering

- [ ] `npm ci` succeeds from the lockfile.
- [ ] `npm run typecheck` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] `npm run e2e` passes for the new flows and existing Today regressions.
- [ ] The initial JavaScript bundle remains within the existing approximately 150 KB gzipped budget; lazy-load detail/Season screens if needed.
- [ ] No dropped-frame claim is made without an actual performance trace. Real Android/iPhone gesture and performance checks are tracked separately if they cannot be run in the browser environment.

## 9. Test plan

### Domain and Store unit tests

- Schedule label generation for every day configuration, weekly target and `anytime`.
- Daily and weekly streak displays; streak tracking disabled; no false zero badge.
- Completion-rate denominator on creation date, after archive, after `endsAt`, during global pause, and around week boundaries.
- Heatmap states for done, miss, skip, shield, paused, unscheduled and future dates.
- Archive/restore retains logs, HabitNotes, checklist schedules and item history.
- Reorder normalization, reload persistence and archived-order behavior.
- Season date inclusivity, 7/30-day templates, upcoming/active/past grouping and day count.
- One-Season-per-habit conflict handling and bidirectional relation invariants.
- Temporary habit is active through `endsAt` and receives `archivedAt = endsAt + 1 day`.
- Lifecycle reconciliation can run repeatedly without changing the result.
- Extending/shortening a Season respects automatic versus manual archive dates using the `seasonAutoArchive` marker.
- Timer cleanup at archive/Season end.
- Season removal detaches but never deletes habits or logs.
- HabitNote add/edit/delete and backup round-trip.
- v1/v2 backup compatibility and v3 import validation.

### Component tests

- Habits empty, populated, >7 search, search no-match and archived states.
- Row opening, Edit, Archive, Undo, Restore, move buttons and drag reorder.
- Detail metrics and journal states.
- Season empty state, each lifecycle group, create/edit validation, template dates, habit selection and conflict warning.
- Temporary-habit Add-sheet prefill and end behavior.
- Close-out shown once and Today card consistency.

### Playwright / browser tests

- Create at least one habit of each type; verify list metadata and detail view.
- Search, edit, archive, undo, restore and reorder; reload and verify persistence.
- Create a 7-day and 30-day Season, attach existing habit, create temporary habit, move dates and verify lifecycle.
- Simulate crossing the Season end date and verify auto-archive once.
- Verify Today card day count and Season detail day count match.
- Run existing Today completion/timer/checklist/swipe tests to catch regressions.
- Run viewport matrix 320/375/414/768/1280 and light/dark screenshots.

## 10. Remaining risks and decisions

The Pause/Season interaction is now confirmed. The remaining items below are implementation constraints, not open user questions; the rest follows the locked master plan.

### A. Pause mode and the Season calendar — CONFIRMED

**User decision (4 December 2026): Pause mode pauses habit tracking, but Season dates continue running normally.**

Implementation rules:
- Global Pause suspends habit tracking and streak progression according to the existing Pause rules.
- The Season's calendar continues to advance during a global Pause.
- A Season's `startsAt` and `endsAt` are never shifted or extended because of global Pause.
- Temporary habits still follow the Season's original inclusive end date and are automatically archived after that date, even when global Pause was active.
- Season progress/date labels remain calendar-based. Habit completion metrics must separately exclude the dates on which habit tracking was suspended, so a paused day is not misreported as a user miss.
- Add domain tests proving that a paused interval does not alter Season date calculations or temporary-habit archive dates, while paused days are excluded from habit-tracking denominators and streak progression.

### B. Season-complete badge

The older master plan says the badge already exists, but the latest audited source package contains no badge collection or reward data. Pass 5 will implement the Season close-out and a durable completion event/state. Actual badge awarding belongs in Pass 9 when the rewards system is built, unless you explicitly want the rewards foundation brought forward.

### C. One Season assignment per habit

The current model has a singular `Habit.seasonId`. This plan keeps that model and prevents a habit from being assigned to overlapping Seasons simultaneously. A habit can be assigned to a later Season after it is detached from the earlier one. Supporting simultaneous membership in multiple Seasons would require a larger relationship-model change and is not assumed.

## 11. Delivery package

Pass 5 delivery should include:

1. Updated project ZIP with the full source tree and lockfile.
2. Updated master `TELOS-PLAN.md` with a dated Pass 5 changelog entry and truthful checklist status.
3. This Pass 5 blueprint updated with what was actually shipped and any deferred items.
4. Test/build output summary, including the exact checks run and any manual device checks not completed.
5. Browser screenshots for the required viewport/theme matrix where the browser harness is available.

Do not mark Pass 5 delivered while typecheck, tests or production build are failing. Do not claim real-phone touch, haptics or dropped-frame performance was verified without a real device/trace.

---

## 12. Decision log

| Date | Area | Confirmed decision | Implementation consequence |
|---|---|---|---|
| 4 December 2026 | Global Pause + Seasons | Pause Mode pauses habit tracking, while Season dates continue normally. | Do not shift Season start/end dates or extend a Season after a pause. Keep paused days out of habit-tracking performance calculations; temporary Season habits still archive after the original inclusive end date. |

---

## 13. Working rule

Use this blueprint as the implementation checklist. Make the smallest safe changes that satisfy it, keep the current Today and Add flows working, and update the plan whenever scope changes. If the source contradicts a line in this document, inspect the source and resolve the difference explicitly; do not guess or silently overwrite user data.


## P5.1 implementation log — 4 December 2026

**Implemented in the working package:**
- Added `HabitNote` and `Data.habitNotes`; retained the existing day-level `Note` model unchanged.
- Added explicit temporary-habit fields (`archiveAtSeasonEnd`, `seasonAutoArchive`) and Season close-out acknowledgement (`closeoutSeenAt`).
- Added Dexie schema version 2 and the indexed `habitNotes` table. Existing habits, logs, day notes, Seasons, shields and settings are not rewritten by the schema upgrade.
- Updated `loadAll` and `replaceAll` to include HabitNotes.
- Upgraded backup export to v3; retained v2 and legacy v1 import paths with empty HabitNotes defaults for older backups.
- Added Store operations for Season creation, atomic membership assignment/unassignment, upcoming-Season removal, archive/restore, active-habit reorder, HabitNote CRUD and idempotent Season-end reconciliation.
- Added startup reconciliation. Global Pause does not shift Season dates or temporary-habit archive dates.
- Added regression tests for the database upgrade, backup compatibility/round-trip, Store relationships, archive/restore, reorder, journal CRUD and Season lifecycle behavior.

**Verification:** 59 TypeScript/TSX files were syntax-transpiled with zero syntax diagnostics. `npm ci` timed out in the sandbox; the available Node runtime is 22.16.0 while the locked jsdom dependency requires Node 22.22.2 or newer. The full `tsc --noEmit`, Vitest suite and Vite build have therefore not been run locally. Vercel must verify the staged package before P5.1 is marked complete.

**Known remaining P5.1 verification work:** The user supplied Vercel log for commit `f0f9171` confirms `tsc --noEmit` and the Vite production build passed and deployment completed. That earlier build did not run the Vitest suite. The current P5.2–P5.4 revision adds Vitest to the normal build command; its typecheck/tests/build still require their own Vercel result. Verify an actual v1 IndexedDB database upgrades to v2 in-browser, verify v2 backup import and v3 export/import, and inspect Season-end timer boundary behavior with browser clock tests.


## P5.2–P5.4 implementation log — 4 December 2026

**Implemented in the working source (Vercel verification pending):**
- Replaced the Habits placeholder with a Store-backed Habits / Seasons segmented screen.
- Added active habit rows in persisted order, human-readable schedule/type metadata, streak labels without fake zero badges, conditional search above seven active habits, no-match state and Archived destination.
- Added right-swipe Edit and left-swipe Archive actions using the existing `SwipeRow`; archive preserves history and offers Undo.
- Added handle-only drag reorder with persisted active order and keyboard-accessible Move up / Move down controls. Search disables reorder.
- Added archived habit details and Restore; expired temporary habits restore as ongoing rather than immediately re-archiving.
- Active habit order is normalized after archive and restore while archived habits retain their historical relative order.
- Added habit detail with schedule/reminder/type, streak and completion metrics, an 84-day heatmap, intention/cue/Season context, and habit-specific journal create/edit/delete.
- Added daily and weekly-target metric helpers. Daily denominators exclude global Pause dates; weekly-target history excludes partial first/final weeks and fully paused weeks, scales targets to remaining eligible days for partial Pause, and treats dates after a met weekly target as neutral rest.
- Added Active now / Coming up / Past Season groups, custom/7-day/30-day/Exam period form templates, inclusive date validation, intention, active-habit selection and one-Season conflict handling.
- Added Season detail/progress, explicit temporary-habit creation through the existing Add sheet, confirmation for upcoming Season removal and early Season end, and one-time close-out acknowledgement (without claiming a badge/reward).
- Added explicit confirmed unassignment from a habit's Season. Relationship updates remain transactional and preserve history.
- Added an explicit restore choice for expired temporary habits: restore as an ongoing habit or move to a different active/upcoming Season; the move updates both sides transactionally.
- Added regression coverage for multiple habit membership in a single Season and restore-to-new-Season consistency.
- Added Add-sheet regression coverage for future Season preselection/start-date behavior and preserving Season membership while editing an existing linked habit.
- Added regression coverage for metric/Pause boundaries, detail/journal/archive flows, Season creation/assignment, temporary-habit handoff and explicit unassignment.
- Added accessible ARIA tab/tabpanel semantics and arrow/Home/End keyboard navigation; new interactive targets use at least 48 px sizing.
- Expanded Playwright responsive coverage to visit the Habits and Seasons segments at 320/375/414/768/1280 px in light and dark schemes.
- Kept Today Season-card selection/date calculation unchanged; its active-Season selection already chooses the most recently started active Season.

**Verification performed in this working environment:**
- TypeScript/TSX syntax transpilation: 67 source/test/config files checked with zero syntax diagnostics.
- Relative import scan: all relative imports resolve, including the app stylesheet.
- Full `tsc --noEmit`, Vitest suite, production Vite build and Playwright/browser viewport matrix have not been completed in this environment. `npm run build` now executes `tsc --noEmit && vitest run && vite build`, making Vercel run the unit/component suite as part of its normal build gate. Dependency installation did not finish before the execution timeout; the available Node v22.16.0 is also below the locked jsdom/undici engine minimums. The user's Vercel environment must verify the new revision.
- No real-device gesture, haptic or dropped-frame performance claim is made.

**Remaining before Pass 6:**
- Push this revision and resolve any Vercel typecheck/test/build errors.
- Verify the full Vitest suite, including P5.1 backup/migration and new P5.2–P5.4 tests.
- Run the browser flows and 320/375/414/768/1280 viewport + light/dark checks; verify keyboard/screen-reader and reduced-motion behavior.
- Verify a real v1 IndexedDB upgrade and v2 backup import/v3 export-import in-browser; verify timer boundary behavior at Season end.
- Only then mark Pass 5 delivered and begin Pass 6.
