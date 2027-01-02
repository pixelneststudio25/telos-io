# Telos UI rules

Read before building or changing any screen. `tests/ui-rules.test.ts` enforces rules 1 to 3.

1. No native pickers: no `<select>` and no native date or time inputs. Use `Picker`, `SegmentedControl`, `TimeSheet` or a sheet.
2. No browser dialogs: no `confirm()`, `alert()` or `prompt()`.
3. No "tap again to confirm". Anything that removes, ends, leaves or erases asks in `ConfirmSheet`, naming what will happen.
4. Every wait shows something: a spinner on the button pressed, a placeholder shaped like the content that is loading. Never a bare "…".
5. Never show an old or empty state between two screens. Load first, then switch.
6. The way back is visible without scrolling, and the phone's Back button does the same.
7. Coming back to a tab starts somewhere sensible, not deep inside an abandoned form.
8. Reuse the app's components before writing a new one.
9. Confirm a finished action, such as copying a link, with a toast. Never with a line of text that can sit off screen. Instructions a person must act on may stay inline.
10. Before delivering a screen, look at it at 360 px wide, in every state: loading, empty, full and error.
11. No rectangular focus boxes. See "Focus rings" in CLAUDE.md.
12. Every new feature ships with its help article in `src/app/help/articles.ts`.
