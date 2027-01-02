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
- Checks: `npm run typecheck`, `npx vitest run` (1,232 tests; run `--shard=1/2` then `2/2`), `npx vite build`.

## Release steps
1. Copy files in, push to GitHub, wait for Vercel.
2. APK: GitHub, Actions, Android APK, Run workflow (it doesn't run on push). Uninstall, then install.
3. SQL in supabase/migrations is run by hand in Supabase, in file order. delete-account deploys with --no-verify-jwt.

## Done
Leagues; Android share and App Links; onboarding rebuild; tasks and reminders; Today slideshow and glance tiles; Help hub with fix-it answers and Show me; short first tour plus one tip per tab; habit templates with My templates (merged per set across devices); intention in the quote line (first of the day where quotes stand still).

## Awaiting the owner's phone test
Reminders and tasks; Leagues with two real accounts; Help, tour and templates; light-mode Progress tabs; Templates card; My templates saved on two devices.

## Remaining, in order
1. Onboarding leftovers: templates offered during setup, later prompt for the intention, returning Google users skip setup, interrupted setup resumes, test with 5 new people (under 90 seconds). Plan first.
2. Quote share card: check what exists, then finish.
3. Cheer notifications on Android (needs a Firebase project; walk the owner through it).
4. Performance, including image weight and the Gionee M12.
5. Replace AI images with Unsplash photos, one per template.
6. Google developer verification (the owner's QR code page said "Android devices only" on an Android phone; try opening the link in Chrome with Desktop site off).

## Known gaps
Templates are not in the + menu. Help has 46 questions (target 60) and not every answer is checked against its screen. Base camp does not list each tour tip. The tour has far less test coverage than the old one.
