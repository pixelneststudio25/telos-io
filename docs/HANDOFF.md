# Telos handoff, 2 January 2027

## Start the new chat with this
> You're continuing work on Telos, my habit tracker. I've attached the latest repo zip. Read docs/HANDOFF.md, CLAUDE.md, docs/UI-RULES.md and docs/TELOS-PASS-19-SPEC.md before anything else. Trust the code over these notes. Tell me what you understand the next step to be, ask any questions, then wait for my approval before building.

## The app
https://telos.pixelnestdev.com. React, TypeScript, Vite, Tailwind, Supabase, Vercel, Android through Capacitor (package com.pixelnestdev.telos). Owner's email: daniel@pixelnestdev.com.

## How to work with the owner
- Use plain, direct language. Give a recommendation with each question.
- Rate strictly and say what's wrong. Standards are high: premium, elegant, motion, the app's own imagery.
- Plan first; the owner approves before a build. Show a preview of major visual work.
- Deliver a zip of changed files only, say whether there's SQL to run, and give short phone test steps.
- Say plainly what wasn't verified.

## Rules
- CLAUDE.md (focus rings) and docs/UI-RULES.md are binding. No native pickers or browser dialogs; destructive actions use a confirmation sheet; check 360 px, every state, light and dark, reduced motion, phone Back.
- Every new feature ships with its help article (add this to UI-RULES when the Help hub is built).
- Only use images whose licence allows use in an app. Never remove a watermark.
- Checks: `npm run typecheck`, `npx vitest run` (1,268 tests; run `--shard=1/2` then `2/2`), `npx vite build`.

## Release steps
1. Copy files in, push to GitHub, wait for Vercel.
2. APK: GitHub, Actions, Android APK, Run workflow (it doesn't run on push). Uninstall, then install.
3. SQL in supabase/migrations is run by hand in Supabase, in file order. delete-account deploys with --no-verify-jwt.

## Done
Leagues (Part 14); Android share and App Links (links confirmed opening the app); onboarding rebuild with images; Progress tab row; task records and sync (SQL run); task screens and redesign; Android task reminders; Today slideshow, Upcoming pulse, new + menu, input clipping fix. League score errors fixed by running 20261231500000_league_fixes.sql.

## Awaiting the owner's phone test
- Reminders: Urgent repeats, Snooze, Done, app closed, after restart.
- Redesign: swipes, calendar swipe, natural typing, + menu, all-done moment, two-device sync.
- Slideshow legibility and crop in light and dark. Screens have not been viewed in a browser by the assistant (UI rule 10).
- Leagues with two real accounts: scores, cheers, picture, end early, results, rematch.

## Today navigation (approved and built 2 January, phone test pending)
Tasks and League tiles under the carousel (Glance.tsx). The large league card and the "Next up" line are gone.

## Remaining, in batches
1. **Help hub with search button (19.1 + 19.3), next.**
   - Search button (48 px) on Today before the profile picture; greeting takes the rest (min-w-0), first name only, ellipsis; "N to go" on a second line. Test a 30-character name at 320 px.
   - Full screen "How can we help?": offline search with everyday synonyms ("alarm" finds reminders), no AI chatbot; topic tiles with icons (Today, Habits, Progress, Leagues, You, Reminders, Tasks, Backup and sync, Android app); short numbered guides with a small illustration and "Take me there"; common questions ("Why is my league score low?"); replay tour; what's new; no-results state; one-time hint on the button; privacy and account deletion guide.
   - "Report a problem" emails daniel@pixelnestdev.com with app version and device type only.
   - Content as typed data in src/app/help/, loaded when Help opens; test unique ids and valid targets; hide guides for features the person can't see. Write each guide from the real screen.
2. **App tour rework:** Next and Back on every step, "Try it" optional, Next changes tabs, never changes data, add Leagues, end on Search, "3 of 8", replay from Help, offer once to existing users.
3. **Onboarding leftovers:** later prompt for the daily intention; check Google returning users skip setup and interrupted setup resumes; test with 5 new people (under 90 seconds).
4. **Images:** slideshow uses 10 pictures by time of day, 30 s each. The nine Unsplash files are 500 px wide; ask the owner for larger downloads if they look soft.
5. **Habit templates (Pass 15).**
6. **Quote moments and share card (17.4).**
7. **Performance (Pass 11):** include image weight.
8. Later: cheer notifications; iPhone and web reminder limits explained in Help. Check docs/TELOS-PLAN-V3.md and TELOS-PLAN-NEXT.md for anything still open.
