# Telos onboarding pass (F7)

Goal: every screen fits 360×640 without scrolling, in one colour system, light and dark.

## 1. Space
- Mountain header 112px, with back arrow and gold goal line over it.
- Headings 28px, one helper line. Body text 14px or more, inputs 16px or more, touch targets 44px or more.
- One main button per screen. Skip / Start blank is small text at the top right.

## 2. Screens
1. Welcome: full mountain, Get started, Continue with Google, "I have a backup".
2. Areas: all seven as compact tiles in four rows.
3. Starters: one area at a time (tabs), four habits in 2×2.
4. Name: input directly under the heading; the header folds away while typing.
5. Intention: same as Name, with four ideas in a 2×2 grid.
6. You're set: chosen habits, each with a tappable time chip; Start Telos.
- The separate "When" step is removed. Habits start as Anytime.

## 3. Google sign-in (free fix)
- Our button goes to Google and returns to the app's own domain with an ID token, checked by state and nonce, then passed to Supabase.
- Owner setup: add https://telos.pixelnestdev.com/ under Authorised redirect URIs in Google Cloud.

## 4. Intro
- First-time users: no intro, Welcome appears directly.
- Returning users: a brief intro on the app background, not dark navy.
- Installed-app launch screen: recoloured to the app background.

## 5. Colour
- Navy (light in dark mode): main buttons, including Get started.
- Teal: selection only. Gold (one token): goal line and achievements.
- Backgrounds: the app's own.

## 6. Done when
- Tests and build pass.
- Screenshots of each screen at 360×640 show the main button and choices without scrolling.
- Phone check by owner: Google round trip, keyboard on Name and Intention, dark mode.
