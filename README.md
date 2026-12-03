# Telos

Pass 1: foundations. Vite, React, TypeScript, Tailwind v4, Motion, Dexie (IndexedDB), Zod.

```
npm install
npm run dev        # foundations preview (tokens, type, icons, stack-in motion)
npm test           # 42 unit tests: schedule, checklist-by-weekday, streaks, migration, backup, db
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
