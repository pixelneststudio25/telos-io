# Telos

Pass 1 foundations, Pass 2 shell and motion layer, Pass 3 Today. Vite, React, TypeScript, Tailwind v4, Motion, Dexie (IndexedDB), Zod.

```
npm install
npm run dev        # the app shell (add ?skeleton to the URL to see the loading states)
npm test           # Vitest unit and component suite
npm run build      # typecheck + production build
npm run e2e        # Playwright layout checks (needs: npx playwright install chromium)
```

## Layout
- `src/domain` pure logic: types, dates, schedule (per-weekday checklist items, weekly targets), streaks
- `src/state` IndexedDB layer, legacy `telos.v1` migration, lossless versioned backup and restore
- `src/motion` motion tokens from the plan (durations, springs, stack-in, sideways steps, reduced motion)
- `src/icons` one icon family (24 px grid, 1.75 stroke)
- `src/styles/app.css` design tokens, light and dark

## Notes
- The legacy migration reads `telos.v1` once and leaves it in place as a safety copy.
- Restore validates the whole file first and changes nothing when it fails ("That file isn't a Telos backup").
- Call `requestPersistence()` on first launch so Safari does not evict site data.

## Pass 2 map
- `src/app/AppShell.tsx` boot, splash, tabs, Add button, sheet, toasts, offline pill
- `src/components/` Nav (sliding indicator), Fab (hides on scroll), Sheet (spring, drag to dismiss, focus trap), Toast, ScreenTitle (large collapsing title), Skeleton, EmptyState, Splash, Logo
- `src/hooks/` scroll direction, collapsing title, loading timing rules (150 ms / 1 s / 5 s), online status
- Motion engine loads lazily (LazyMotion), so it is outside the first JavaScript chunk
- `SPLASH_MIN_MS` in AppShell is the one designed delay (a brand beat on cold start); set it to 0 to remove

## Pass 3 map (Today)
- `src/domain/today.ts` day view, Now/Later/Done grouping, next-up order, access rules (7-day backfill), shields, timer math
- `src/state/store.ts` live store: every action updates memory first, saves to IndexedDB behind it; timer is a start timestamp
- `src/app/today/` TodayScreen, DayList, HabitRow (four types), LiveStrip, Cards (carousel), MonthSheet
- `src/components/` DigitRoll, GoalLine, CheckCircle, SwipeRow, Collapsible, DayCompleteSweep
- `src/state/samples.ts` provides deterministic fixtures for the test suite. The temporary **Test data** control remains visible only during `npm run dev` until Pass 4 is verified; it loads the 4- or 7-habit fixture or clears habits.


## Pass 4 map (Add and edit)
- `src/app/add/AddHabitSheet.tsx` is the five-step Add flow and the edit summary with direct step navigation.
- The live row preview stays pinned above the sheet, with the keyboard-step exception from the plan. Save is available immediately with sensible defaults.
- The curated icon picker contains 80 outline icons. The editor also includes a color palette, Season assignment, allowed misses, intention, cue and streak setting.
- Count, countdown timer, stopwatch and checklist settings are editable. Weekly targets and a scroll-wheel reminder time picker are included.
- Checklist items support per-weekday schedules, preview days, “Same as Monday”, drag/keyboard reorder, and schedule history so edits do not rewrite past days.
- Timer stopwatch sessions count up and are completed manually; countdown sessions still finish silently at the target.
- Add/edit is lazy-loaded so it does not increase the first screen's initial JavaScript chunk.
- The temporary sample-data tool remains development-only while Pass 4 is awaiting verification.

Pass 4 implementation is staged. Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` locally to complete verification; this packaging environment could not install the locked dependencies, so no successful full typecheck, test or production build is claimed here.
