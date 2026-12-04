# Telos

Pass 1 foundations, Pass 2 shell and motion layer, Pass 3 Today. Vite, React, TypeScript, Tailwind v4, Motion, Dexie (IndexedDB), Zod.

```
npm install
npm run dev        # the app shell (add ?skeleton to the URL to see the loading states)
npm test           # 107 tests: domain, store, migration, backup, db, nav, sheet, toast, hooks, Today UI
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
- `src/state/samples.ts` and the Add sheet's test tools are temporary (removed in Pass 4)
