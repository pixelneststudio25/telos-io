# Telos Pass 5 — Vercel test failure audit

**Source deployment:** commit `21f29b0`  
**Build date:** 4 December 2026  
**Result:** TypeScript passed; Vitest failed (152 passed, 9 failed across 3 files); Vite production bundling was not reached.

This document records all failures visible in the supplied 4,440-line Vercel log and the corresponding corrections in this working package.

## Complete failure list

| # | Test | Root cause | Correction |
|---:|---|---|---|
| 1 | `store.test.ts` — rejects assigning one habit to two Seasons | The assertion expected the phrase `only one Season`, but the assignment method used different wording for the same invariant. | Standardized the Store error message to include `A habit can belong to only one Season`. |
| 2 | `store.test.ts` — archives temporary habits after Season end | The fixture called update-only `updateSeason()` when the Store had no Season, so no Season was created and reconciliation had nothing to process. The assertion also expected 4 Dec for a Season ending 2 Dec. | Seed the Season with `createSeason()` and assert the required next-day date, 3 Dec (`D.thu`). |
| 3 | `store.test.ts` — caps a running timer at the inclusive Season boundary | Same fixture defect: `updateSeason()` was a no-op because the Season did not exist. | Create and attach the Season before starting the timer/reconciling. |
| 4 | `store.test.ts` — reverses automatic archive when Season is extended | Same fixture defect: the Season had never been inserted, so `updateSeasonAndReconcile()` correctly returned without changing anything. | Create the Season first, retaining the automatic-archive marker, then extend it. |
| 5 | `add-sheet.test.tsx` — custom Season picker | The test attempted to leave the first Add step without entering a required habit name; the UI correctly blocked progression. | Enter a valid habit name and await each animated step transition. |
| 6 | `add-sheet.test.tsx` — custom switches | Same missing-name validation setup, followed by synchronous queries during animated step changes. | Enter a valid name and await the controls/steps before interacting. |
| 7 | `habits-ui.test.tsx` — save journal entry | During the journal sheet's exit animation, the same text existed in both the saved paragraph and the textarea editor. A broad text query treated this expected transition as a duplicate. | Query the saved journal paragraph specifically. |
| 8 | `habits-ui.test.tsx` — create a user-defined Season | The test queried synchronously while the Habits/Seasons segment uses an intentional `AnimatePresence` wait/transition. | Await the Season creation control and the resulting Season detail content. |
| 9 | `habits-ui.test.tsx` — create a temporary habit from a Season | The test queried the Season card/detail controls synchronously during the same intentional segment/page transitions. | Await the Season card and detail action before clicking. |

## Important distinction

The log exposed **three lifecycle test-fixture errors**, not three confirmed production lifecycle defects. `Store.updateSeason()` is update-only; the tests incorrectly used it as a creation method. The correct setup is `createSeason()`. The correct archive date for a Season whose inclusive `endsAt` is 2 December is 3 December. The implementation's `addDays(endsAt, 1)` follows the Pass 5 blueprint.

The Add sheet correctly enforces a required habit name. The UI tests were not satisfying that precondition. The two Habits navigation tests raced intentional animated transitions. The journal query saw both the outgoing editor and saved content during the expected exit animation.

## Warnings in the log (not build blockers)

- npm `cache-dir` config deprecation warning.
- npm `esbuild` install-script approval warning.
- Node `localStorage` ExperimentalWarning.

Vitest—not any of these warnings—caused the command to exit non-zero. Because `npm run build` executes `tsc --noEmit && vitest run && vite build`, Vite did not run in this deployment.

## Verification still required

This package contains the corrections above, but the full suite could not be re-run in the authoring sandbox: npm dependency installation timed out while fetching the npm registry (`EAI_AGAIN`), and the available Node 22.16.0 runtime is below the lockfile engine requirement for jsdom 31.0.1. Therefore this package is **not being represented as fully tested**.

The project owner's deployment flow remains GitHub `main` → Vercel. On the next push:

1. Vercel must pass `tsc --noEmit`.
2. Vercel must pass all 161 Vitest tests (including the corrected regression tests).
3. Vercel must complete `vite build`.
4. GitHub Actions must pass the Playwright checks for the same commit.

A successful Vercel build alone does not complete the browser/accessibility acceptance matrix or mark Pass 5 delivered.
