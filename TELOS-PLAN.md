# Telos: plan to take it from generic to world-class

Status: **LOCKED v1.3 (4 December 2026).** Every taste decision is made. Changes after this point need your explicit approval and are logged at the bottom.
Basis: your spec (sections 1 to 22), a read of every source file in `telos-pass7.zip`, six Raenest screenshots, and your answers in chat.
Honesty note: I read the code. I have not opened the app in a browser, so visual claims about the current build are inferred from CSS and markup.

---

## 1. Decisions locked

| Topic | Decision |
|---|---|
| Accounts | None. Ship local-first. Revisit after the redesign ships. |
| Domain | Stay on telos-io.vercel.app. |
| Taste anchor | **Raenest.** Structure, white space, card shapes, typography, animation. We are free to invent our own elements where needed. |
| Mood | **Lighter and airier.** Light mode leads, dark mode is derived from it. |
| Hard rule | **Nothing generic.** Every screen must contain at least one element you could not find in a template. |
| Signature | **The goal line.** Prototype beside a ring in Pass 0 so you judge by feel. |
| Today layout | **Now stack.** Completed rows **sink to a Done group** with a FLIP animation. |
| Navigation | Docked bar, **4 tabs** (Today, Habits, Progress, You). **Add is a floating button on the right.** Side is a setting. |
| Add-habit sheet | **Step-by-step (one question per screen),** rises from the bottom, big airy inputs, icon and color chosen inside it, **no live preview.** |
| Habit types | Done or not, count, **timer, checklist.** |
| Seasons | **In, flexible and user-defined.** No preset religious or cultural calendars. |
| Features | Weekly-target habits, challenges (7, 30, 66 days), plain-language insights, plus every extra in Section 7.2. |
| Add-sheet live preview | **Yes.** A small row shaped like the habit's Today row, pinned at the top, fills in per step, hides while the keyboard is open on step 1, and flies to Today on Save. |
| Pass 0 format | Hosted single-file prototype you open on your phone. |
| Motion map | Approved (Section 4.6). |
| Primary buttons | **Ink** (premium, calm). Accent is for progress, selection and links. |
| Illustrations | **Geometric line illustrations** drawn from the goal line and the T, as SVG. |
| Habit icons | A curated set of about 80 custom outline icons. No emoji picker. |
| Detail heroes | Rich color or gradient hero on Season, Challenge and milestone screens. |
| Splash | Deep ink, the T, gold goal line sweep, then reveal the light app. |
| Motion rule | Vertical motion means arriving or layering. Sideways motion means sequence, peers, or going deeper. See Section 4.6. |
| Notifications | Default phone sound is fine. Make them **vibrate and alert enough** (distinct Android vibration patterns, action buttons). Custom sounds live in-app only. |
| Typography | Sans leads, Newsreader only for hero moments. |
| Styling | Tailwind with design tokens as CSS variables. |
| Today top | Raenest-style greeting row with initial avatar. |
| Timer end | Silent finish by default, optional push alert. |
| Palette | Airy light, ink, blue-teal accent, gold only when earned. |
| Stack | **Vite + React + TypeScript + a motion library,** static PWA on Vercel, IndexedDB, local-first. |
| Logo | **Version A, Flush:** the Newsreader T (display optical size, weight 500) with a gold goal line exactly as wide as the T, no box. Drawn as one vector. Every icon is generated from it (`npm run icons`). |
| Typeface | **Figtree** for UI text. Newsreader only for hero moments. |
| Priority | Motion and transitions first, then layout, then features. |

## 2. Audit of pass 7 (what is really built)

### 2a. Checklist status, verified against code

| Pass | Reality |
|---|---|
| 1 Foundations | Partial. Tokens, self-hosted fonts, escaping, `createdAt` exist. **No test harness exists** (no tests in the zip). No migration for habits that lack `createdAt`. Icon set is not the final custom set. |
| 2 Shell | Partial. Nav and safe areas exist. **No tab transitions. No desktop rail.** Layout is capped at 560 px. |
| 3 Today | Partial. Week navigation, summary card, count stepper with decrement, past/future states exist. **No swipe actions, no skeletons, no Skip, no day-complete motion beyond a check pop.** |
| 4 Add/edit sheet | Partial. Progressive disclosure and validation exist. **There is no Edit action anywhere** (the sheet supports it, nothing opens it). **No allowed misses, no duplicate warning (string exists, never used), no name counter, no focus trap, no real wheel picker** (a list of buttons in 5-minute steps). |
| 5 Habits | Partial. List and Archive/Restore exist. **No detail view, no drag reorder, no search, no intention/cue, no journal view.** |
| 6 Progress | Mostly built: range control, honest first-week state, tiles, heatmap with labels, per-habit bars, badges, level. **No weekly recap card, no popover (it uses a toast).** |
| 7 You | One long scrolling page of `h2` sections. **Not a hub, no subscreens, no Appearance previews, no Quiet hours, About is a stub.** |
| 8 Onboarding | Built: welcome, areas, starters, name, reminder nudge. Needs polish and light/dark verification. |
| 9 Accounts | Declared hidden. **Not hidden** (see 2b). |
| 10 Rewards | Milestone sheet, badges, XP/level, share card built. No haptics, no sound, no weekly recap. |
| 11 New features | Pause built. Weekly-target, challenges, insights, CSV: not built. |
| 12 PWA polish | Icons exist. **No shortcuts, no install prompt, no offline pill, no update banner.** |
| 13 Launch quality | Not started. |

### 2b. Defects the spec does not list (found in code)

1. **Sign-in still fires.** `main.js` opens the "Keep your habits safe" sheet 1.5 s after the first reminder nudge, and You still has an Account section. This contradicts your local-first decision and the spec's own rule that nothing asks for an account.
2. **Restore is lossy.** `clean()` in `you.js` keeps only habits (without `end`), logs, name and week start. Notes, shields, badges, pause, reward style and theme are dropped. A backup restored on a new phone loses data. For a local-first app, backup is the only safety net. This is a P0.
3. **Data can silently vanish on iPhone.** Everything lives in `localStorage`. Safari evicts site data for sites not installed to the Home Screen after about 7 days without use. There is no `navigator.storage.persist()`, no IndexedDB, no schema versioning (`v:1` never changes), and no backup reminder.
4. **No habit can be edited.** Users can add, archive and annotate. They cannot rename or reschedule. Basic.
5. **Every action re-renders the entire screen** (`innerHTML` on `#main`, `#hd`, `#nav`). This is the root cause of the "generic, no motion" feeling: elements are destroyed and recreated, so nothing can animate between states. It also drops keyboard focus after each tap, which fails screen-reader and keyboard users. The check "pop" is held together with a timer flag (`jd`).
6. **Native `confirm()` is used three times** (discard habit, restore backup, delete account). Browser-default dialogs break the premium feel the spec bans.
7. **App icons are probably wrong.** `icon-512.png` and `maskable-512.png` are byte-identical, so the maskable icon has no safe-zone padding and will be cropped on Android.
8. **Reduced-motion rule is a blunt kill switch** (`animation:none!important`). The spec says replace movement with fades.
9. **Sheet has no animation at all.** It toggles `display:none/flex`. No rise, no scrim fade, no drag-to-dismiss, no scroll lock, no focus trap, Escape only.
10. **Backfill is limited to 7 days** with a toast the spec never mentions.
11. **Copy drift.** Onboarding says "Used for your greeting" where the spec says "It stays on your device." About says "Telos 0.6" in a pass-7 build.
12. **Dead code.** The Today title uses a ternary with two identical branches.

### 2c. Contradictions inside the spec (must be resolved before build)

| Conflict | Where |
|---|---|
| Nav "sits in the layout, not floating" vs floating glass pill with shadow | §3 vs §16 |
| Add button is "navy, not gold" vs "raised cream circle" | §3 vs §16 |
| Header keeps a streak chip vs the redesign's collapsing large titles | §3 vs §16 |
| "Private mode is not in scope" vs "Hide habit names in notifications" row in You | §21 vs §18 |
| You has Sign out, Account, Account status, Sync | §18 vs local-first decision |
| Spec drops timer and checklist habits | Earlier chats said you wanted done/not done, count, **timer, checklist**. The spec only has the first two. That is exactly the "spec items dropped silently" failure §20 warns about. |
| Card radius 20 in tokens, 24 in code. Spacing scale 4/8/12/16/24/32, code uses 10, 14, 18 | §2 vs CSS |

---

## 3. Strict critique vs world-class apps

Benchmarks I am measuring against: Things 3, Apple Fitness and Health, Streaks, Linear, Arc, Opal. These win on three things: **physical motion, one memorable signature, and restraint.** Telos currently has none of the three.

### P0: structural (everything else depends on these)

1. **Rendering architecture.** Cannot animate what you destroy. Needs keyed, persistent DOM (Section 8).
2. **No motion system at all.** Only a check pop, a dropdown fade, and a ring stroke. Every tab switch, sheet, completion, and number change is an instant swap. This is the single biggest reason it reads as a template.
3. **Data safety.** Lossy restore, `localStorage` only, no persistence request.
4. **No edit path, no Skip.** Product is incomplete at the core loop.
5. **No test harness**, so "done" cannot be verified. Passes 1 to 7 were marked done without proof.

### P1: identity and layout

6. **No signature.** Navy, cream, gold, serif numerals, a ring. That is the default "luxury habit app" recipe; the ring alone is copied from Apple Fitness. Nothing here is recognizably Telos. The one ownable idea you have is the **goal line** under the T (telos means end goal). It is used in the logo and nowhere in the product (Section 5.5).
7. **Persistent header is dead weight.** A 56 px bar holding a logo that does nothing and a chip that appears only when a streak exists. Brand logos in app chrome are a website habit, not an app habit.
8. **Floating pill nav with a bumped center circle** is the 2018 social-app pattern. Add as a center tab competes with Today for the thumb's best position and makes the other four tabs feel cramped.
9. **Today repeats itself three times:** weekday title, week strip, ring card all answer "where am I in time and how am I doing." Then the list repeats the count again. One screen, one message.
10. **Time-of-day `h2` headings fragment short lists.** Three habits can produce three headings, each with one row.
11. **Rows are 68 px with a three-dot circle on each.** The spec banned this in §16 and it is still there. Dots on every row is clutter and hides the actions.
12. **Ring-in-a-card hero** is generic and appears on Today and nowhere else in the system.
13. **Settings is a long scroll of headings.** Not a hub, no inset groups, no previews. It is the opposite of "premium settings."
14. **Gold is misused.** The header streak dot is gold every day, which violates "gold is earned." Gold should be rare enough that seeing it means something.
15. **Typography underused.** Newsreader is the only distinctive asset. The filename (`latin-wght-normal`) suggests no optical-size axis; at 40 to 44 px, optical sizing is what makes the serif look expensive. Verify and swap if missing. Also no tabular numerals on changing numbers, which makes digit rolls jitter.
16. **Icons are stock-feeling** (stacked rectangles, bar chart, profile). Spec says Progress should not be a bar chart; it still is.
17. **Depth system is shadows only.** No layered surfaces, no grain, no vignette, no inner highlights as specified in §16. Flat in practice.
18. **Pickers are not pickers.** 24 hour buttons and 12 minute buttons in a dropdown. No wheel, no snap, no haptic.

### P2: product and polish

19. Onboarding has no motion and no moment. It is a form. It should be the best-looking 60 seconds in the app.
20. No empty-state personality, no skeletons, no offline pill, no update banner.
21. Weekly recap, the one surface designed for Quiet users, does not exist.
22. Insights, challenges, weekly-target habits absent. Scheduling is weekday-only.
23. No desktop layout. At 1280 px it is a 560 px column in a void.
24. No keyboard shortcuts, no command palette.
25. Share card is canvas-drawn flat text. Fine for a first pass, forgettable.
26. No sound or haptic strategy beyond the spec's lines.
27. Accessibility unverified: no focus trap, focus loss on re-render, no live-region discipline.
28. Manifest is minimal: no `id`, `shortcuts`, `categories`, `screenshots`, `display_override`.

---

## 4. Motion system (priority one)

### 4.1 Rules
- Animate **transform and opacity only.** 60 fps on a mid-range Android is the bar.
- **Springs, not eases,** for anything the user touches. Use CSS `linear()` spring curves (fast to define, GPU-friendly) or WAAPI for interruptible ones. Eases only for fades.
- **Interruptible.** Tapping mid-animation redirects it. No animation blocks input.
- **Shared elements travel.** Nav indicator, selected day, habit row moving to "done", number digits. Nothing teleports.
- **View Transitions API** for screen changes where supported, plain fade fallback.
- One hero motion per screen. Everything else is quiet.
- Reduced motion: replace travel with 150 ms fades. Keep state change visible. No particles.

### 4.2 Tokens
| Token | Value |
|---|---|
| `--t-feedback` | 120 to 150 ms |
| `--t-move` | 280 to 350 ms |
| `--t-reward` | up to 700 ms |
| `--spring-snappy` | stiff, no overshoot (controls, toggles) |
| `--spring-soft` | slight overshoot (sheets, completion) |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` |

### 4.3 Moment list (every one of these gets built)

**Completion (the most-repeated action in the app; make it feel incredible)**
1. Press: row compresses to 0.98, check ring scales to 0.9 (120 ms spring).
2. Release: stroke draws the check, ring fills from center outward, one soft pulse (1.0 to 1.12 to 1.0).
3. Decided: the row **sinks to a Done group** (FLIP), so there is no strike-through.
4. The row **travels** to the Done group with a FLIP animation; neighbors slide to close the gap.
5. Summary number **rolls** (tabular digits, vertical).
6. Haptic: light tick (Android `vibrate`; iOS via the checkbox-switch trick, to be verified on a real device).
7. Last habit of the day: Section 4.4.

**Navigation**
8. Tab switch: outgoing fades and drops 4 px, incoming rises 8 px; the nav indicator slides as a single shared element. 300 ms.
9. Subscreen push (habit detail, You subscreens): slide from right with 20% parallax on the old screen, **interactive swipe-back** that follows the finger.
10. Large titles collapse into a centered small title with a blur bar on scroll.

**Sheets**
11. Rise on a soft spring, scrim fades, content staggers in 30 ms apart (max 5).
12. Drag to dismiss follows the finger, rubber-bands at the top, dismisses on velocity or 35% distance.
13. Background scales to 0.96 and dims slightly (depth cue).
14. Add-habit: the floating Add button morphs into the sheet (shared element) and rotates 45 degrees. Inside the sheet, steps slide horizontally on a spring and the goal-line progress advances.
15. Keyboard: sheet resizes smoothly with `visualViewport`, footer stays above the keyboard.

**Lists and controls**
16. Swipe row: spring reveal, rubber band past the commit point, tick haptic at commit, rows settle.
17. Reorder: long press lifts the row (scale 1.02, deeper shadow), neighbors slide.
18. Segmented control: recessed track, **thumb slides** (not a color swap).
19. Toggle: thumb travels with a slight squash.
20. Count stepper: number slides vertically.
21. "More options": chevron rotates, content expands with height + opacity, not a snap.
22. Streak numbers: digits roll.
23. Skeleton to content: cross-fade, 40 ms stagger, max 5 rows.
24. Toasts: slide up with spring, swipe to dismiss.

**Today day change**
25. Changing day (chevrons or month sheet) slides the list horizontally with the title cross-fading (Section 6.1).

**Onboarding**
26. Welcome: T draws on, goal line sweeps gold under it once. Steps slide with parallax. The logo **flies** into its resting place after setup. First completion carries the moment.

### 4.4 Reward moments (gold lives here)
- **Day complete:** the goal line (Section 5.5) sweeps gold across the screen top-to-bottom edge, soft glow pulse, light haptic, under 700 ms.
- **Milestone:** sheet, badge scales in on a soft spring, gold sweep across the number, max 12 particles at Balanced and Full only.
- **Level up (Full):** chip flips like a departure board.
- **New best streak:** the best-streak mark lights, once.
- Optional synthesized sound (Web Audio, no asset files), off by default.

### 4.5 Performance and test gates
- No layout-affecting properties animated. `will-change` only during animation.
- Chrome performance trace on a mid-range Android shows no dropped frames in: completion, sheet drag, tab switch, list reorder.
- Reduced-motion run reviewed screen by screen.

---

## 4.6 Motion map: what moves, and how

You described two behaviors you love: cards that **rise from below and stack into place**, and **smooth sideways transitions**. They are not random; each means something, and Telos uses them the same way everywhere.

**The rule**
- **Vertical (rises from below) = something arrives or layers on top.** New content, sheets, toasts, cards entering a screen. It implies depth: it comes up and settles above or into the page.
- **Sideways = sequence, peers, or going deeper.** Steps, carousel cards, days, drill-in navigation. It implies "next or previous at the same level," or a navigation stack.
- **Fade and scale in place = the same thing changing state.** A check, a toggle, a number.
- **Height expand and collapse = disclosure.**
- **FLIP travel = an item changing group or order.**
- If a motion does not fit one of these meanings, it is cut.

**Where this overrides Section 4.3:** if the two ever disagree, this map wins.

| Element | Motion | Type | Spec |
|---|---|---|---|
| App open (splash to home) | Logo settles, splash cross-fades, then Today's cards **rise and stack** one after another | Vertical stack-in | 16 px rise, scale 0.98 to 1, 50 ms stagger, max 6, soft spring, about 500 ms total |
| Switching tabs | Incoming content fades and rises 8 px, outgoing fades. Nav indicator **slides** under the tabs | Vertical (light), sideways (indicator only) | 300 ms. Tabs are peers with no order, so the content does not slide sideways |
| Today cards on first view of a day | Same stack-in as app open, shorter | Vertical stack-in | 3 items max, 40 ms stagger |
| Context carousel | Drag sideways with snap, the next card peeks, slight parallax on card content | Sideways | Snap on soft spring, no overshoot |
| Changing day (chevrons or month sheet) | The list **slides sideways** in the direction of time, title cross-fades | Sideways | 280 ms, ease-out |
| Completing a habit | Check draws, circle pulses once, row **sinks** to Done with neighbors closing the gap | Fade/scale in place, then FLIP travel | 220 ms check, 400 ms travel |
| Item tick inside a checklist | Small check sweep, count rolls ("2 of 4") | In place | 150 ms |
| Done group | Collapses and expands | Height | 250 ms |
| Goal line | Always fills left to right, turns gold with a sweep at 100% | Horizontal draw | 500 ms, sweep 700 ms |
| Add button | Appears with a rise and scale, hides down on scroll, rotates 45 degrees and **morphs** into the sheet | Vertical + shared element | 300 ms |
| Sheets (add habit, month, time, milestone) | **Rise from the bottom** on a soft spring, scrim fades, background scales to 0.96 | Vertical layer | 400 ms, drag to dismiss follows the finger |
| Add-habit steps | The next step **slides in sideways**, the current one shifts left about 24% and fades. Back reverses. Goal line advances | Sideways | 320 ms spring |
| Add-habit step content | Fields **rise** 12 px with a 40 ms stagger inside each step | Vertical | max 4 items |
| Opening a subscreen (habit detail, You pages, Season) | **Pushes in from the right** with 20% parallax on the old screen. Interactive swipe-back | Sideways (depth) | 350 ms |
| Detail hero | Hero fades in while its content cards **rise and stack** below | Vertical stack-in | stagger 50 ms |
| In-sheet dialog (discard, archive) | Scale 0.96 to 1 with fade, scrim fades | In place | 200 ms |
| Toasts | **Rise** from the bottom, dismiss with a fade down or a sideways swipe | Vertical | 250 ms in, 200 ms out |
| Segmented control and toggles | The thumb **slides** sideways | Sideways | 250 ms, small spring |
| Inserting or removing a row | Height expands or collapses with a fade | Height | 250 ms |
| Skeleton to content | Cross-fade, then content rises 8 px with a 40 ms stagger | Vertical | max 5 rows |
| Progress numbers | Digits roll vertically, bars fill left to right | Vertical roll, horizontal fill | 300 ms |
| Heatmap | Cells sweep in diagonally, 8 ms apart, capped at 600 ms | Stagger | |
| Milestone | Sheet rises, badge scales in on a spring, gold sweeps across the number, up to 12 particles at Balanced or Full | Vertical + scale | 600 ms |
| Onboarding steps | Same sideways slide as the add sheet, with a parallax background. The welcome logo settles into place after setup | Sideways | 320 ms |
| Theme change | Whole-page cross-fade | In place | 300 ms |

**Reduced motion:** everything above becomes a 150 ms fade. No travel, no parallax, no particles.
**Performance:** only transform and opacity animate. Height changes use the motion library's layout animation, not CSS height. 60 fps on a mid-range Android is the gate.

---

## 5. Design direction

### 5.1 What we take from Raenest, and where we diverge
From the screenshot you shared (a read of structure, not a copy list):
- A soft tinted wash at the top of the page that fades into clean white. No hard header bar.
- A greeting row: round initial avatar, "Hi, Name."
- A **horizontally scrolling card row** where the next card peeks in at the edge, which invites a swipe.
- **Rounded-square tinted icon tiles** with a small label underneath.
- Plain text links ("See all") instead of buttons.
- A docked tab bar with icon and label always visible, and a thin line marking the active tab.
- Generous gutters, large rounded cards, almost no borders. Space does the separating.

From your six screens (splash, Cards tab empty state, US Stocks, Create a new card x2, Rewards):
- **Splash:** full-bleed deep brand color, the mark centered, wordmark and a small tagline at the bottom. A bold brand moment before a light, calm app. You love it, so ours gets the same treatment (6.8).
- **Empty state:** a pale rounded panel holding one illustration, a bold headline, one line of body, then a full-width primary button below. We adopt this shape for every empty state.
- **Sub-screens:** back arrow left, centered title, a hero element (flag, number, image), then a row of three action tiles (one filled, two tinted) and a bordered card with two buttons.
- **Section headers:** bold heading left, a colored "View all" link with a chevron right.
- **Tinted pale cards** for secondary content, thin outlined cards for functional content, outlined inputs with a label above.
- **Create flow:** an edge-to-edge illustrated header, short explainer, filled-circle check bullets, one sticky "Continue" button.
- **Detail hero:** a rich full-width header with rounded bottom corners and buttons overlapping its edge.
- **Nav:** four tabs, the active tab marked by a bar across the full width of the tab, icon and label tinted.
- I can only see stills, so the **motion and loading states** you love are not visible to me. Section 11 asks you to describe them.

What we invent, so Telos is not a fintech clone:
- The goal line (5.5).
- Rows that sink to Done, and a Now / Later / Done structure.
- The live timer strip and the season banner.
- Our own icon set and illustrations drawn from the T and the goal line.
- Our own motion choreography (Section 4).

### 5.2 Palette (proposal, confirm in Section 11)
Light leads.
| Token | Light | Notes |
|---|---|---|
| page | `#FAFBFD` with a top wash from `#E8F0FB` fading out by about 280 px | cool, airy |
| surface | `#FFFFFF` | cards, rows |
| ink | `#0F1B33` | text and primary buttons (keeps continuity with the logo) |
| muted | `#6B7385` | secondary text |
| accent (a fresh, non-violet blue-teal) | `#2F7FA8` | goal line while it fills, selected states, links |
| gold | `#D9A92E` | **earned only:** goal line at 100%, milestones, badges, Season complete |
| line | ink at 6% | inputs only; cards have no border |
Dark mode is derived: deep ink-navy page, one step lighter surfaces, the same accent lifted for contrast. Every pair is contrast-checked in both modes.
Reason for not using violet: Raenest owns that, and violet is also the most common "premium app" color.

### 5.3 Typography
You like Raenest's typography, which is a clean sans carrying everything. Our spec put a serif (Newsreader) on titles and numbers. Decision: **sans leads, Newsreader only for hero moments** (date title, big numerals, milestone numbers). Honest note: the type in your Raenest screens looks like a clean, neutral grotesque close to Inter, so a neutral sans is right for UI text, and Telos gets its character from the serif hero moments, the goal line, and the motion rather than an exotic body font. Compared on real screens in Pass 1b: **Figtree chosen** over Geist and Inter.

### 5.4 Shape, space, depth
- Radius: 16 controls, 24 cards, 32 sheets.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48. The new 48 is what makes it airy.
- No card borders. Soft, low shadows only on floating things (Add button, nav, sheets).
- Touch targets 48 px.

### 5.5 Signature: the goal line
Your logo already contains it: a gold line under the T. Telos means "end goal."
- Today's progress is a thin line that fills left to right in the accent color. At 100% it turns gold with a sweep.
- Each habit completes with a short line drawn under its name.
- The add-habit sheet's step progress is the same line.
- Per-habit bars, the week pulse, and milestone sheets reuse it.
One idea, repeated with discipline, becomes recognizable. Pass 0 prototypes it side by side with a ring.

### 5.6 Top of every screen
- No logo bar. Today opens with the greeting row (initial avatar that opens You, greeting at most once a day), then a **large title** that collapses to a small centered title with a blurred bar on scroll.
- The streak shows as plain text in the Today hero, not as a chip with a gold dot.
- The logo appears at splash, welcome, About, and as the app icon only.

### 5.7 Navigation
- **Docked bar, 4 tabs,** icon and label always visible. A thin line indicator on the active tab **slides** between tabs as one shared element.
- **Floating Add** on the right, above the bar, on Today and Habits only. It hides while scrolling down and returns on scroll up, so it never covers the last row. Tapping it morphs into the add-habit sheet. Setting: left or right side.
- The Add control rotates 45 degrees as the sheet opens.

### 5.8 Illustrations and icons
- **Illustrations:** geometric line drawings, 1.75 px stroke, rounded caps, ink with one accent line, built from the goal line, the T, circles and rows. They sit in the pale rounded empty-state panel. They are SVG, so they can animate (the line draws on). Gold appears in an illustration only when the subject is an achievement.
- **Habit icons:** about 80 custom outline icons in one family, same stroke and radius as the nav icons. No emoji. Color comes from a small curated set of soft tints.
- **Nav icons:** outline when idle, filled when selected. Today: sun over a horizon. Habits: stacked rounded rows with a check. Progress: a rising arc. You: a profile outline.

---

## 6. Screens

### 6.1 Today
Top to bottom:
1. Greeting row.
2. Large title: the date ("Thursday"), small caption ("3 December"). Small chevrons and a tap on the date open a **month sheet** tinted by completion to jump days.
3. **Context carousel** (the Raenest-style peeking card row). Card 1 is always Today: goal line, "3 of 5" in hero type, one plain sentence, streak. Further cards appear only when relevant: active Season, active Challenge, a plain-language Insight. The next card peeks at the edge.
4. A quiet pill **"Yesterday, 2 open"** only when yesterday has unfinished habits (effortless backfill).
5. **Now:** habits in the current time block, expanded.
6. **Later today:** remaining blocks, one quiet collapsed line each ("Evening, 2 habits").
7. **Done:** completed rows sink here with the FLIP travel. Collapsed after the first one.
8. A pinned **live strip** appears above Now while a timer habit is running.
9. With 6 or fewer habits, no section headings: it reads as one calm list.
10. Row actions by swipe (left: Skip, Streak shield; right: Edit). No three-dot buttons.
11. Nothing scheduled: one calm sentence and one verb button.

**Correction to my earlier proposal:** I suggested swiping the list to change day. That collides with row swipe actions and the carousel swipe, three horizontal gestures in one place. Day change is now **chevrons plus the month sheet** only. Row swipes and carousel swipes keep their own areas.

### 6.2 Habit types
| Type | Row | Completes when |
|---|---|---|
| Done or not | Tap the circle | Tapped |
| Count | Stepper pill (minus, count, plus) | Count reaches goal |
| Timer | Start control; running state pins to the live strip | Accumulated minutes reach the target |
| Checklist | Shows "2 of 4"; expands inline to tick items | All items ticked |

**Timer rules:** target in minutes; countdown or open stopwatch while running; sessions accumulate toward the target; manual "add minutes"; the screen stays awake while it runs (Wake Lock); it keeps correct time by timestamp even if the app is closed. It cannot ring while the app is closed unless the optional alert is on (Section 9).
**Checklist system (per-weekday items, decided):**
- A checklist habit has **items**. Each item has its own schedule: **Every day** (the default) or specific weekdays. Example, "Morning routine": Drink water (every day), Stretch (Mon, Wed, Fri), Plan the week (Sun).
- **Today shows only today's items.** The row reads "2 of 4" counting just those, and completes when all of today's items are ticked. The streak counts a day complete the same way.
- **The habit's own schedule is derived** from its items (the union of their days) and can be overridden. If an item set leaves a scheduled day empty, the editor says "Nothing on Tuesday" instead of failing silently.
- **Editor:** a list of item rows, each with its name and a caption ("Every day" or "Mon, Wed, Fri"). Tapping the caption opens a small day picker with presets (Every day, Weekdays, Weekend, Custom). A **"Preview day" chip row (Mon to Sun)** above the list dims items that do not apply, so you see exactly what that weekday will look like. A "Same as Monday" shortcut copies a day's set. Drag to reorder.
- **History is safe.** Items have a created date and an archived date. Renaming keeps history, and deleting an item archives it, so past days never rewrite themselves. A day's list is computed from item dates and weekdays, so no snapshots are needed.
- Items tick inline on Today with the row expanding (same sink-to-Done motion at habit level, a small check sweep at item level).

### 6.3 Add-habit sheet (step by step)
Rises from the bottom on a soft spring, about 92% height, drag handle, close button. The **goal line sits at the top as the step progress.** Steps slide horizontally on a spring, content cross-fades. Every input is large and airy.

| Step | Question | Content |
|---|---|---|
| 1 | What is it? | Big type-in name. Suggestion chips. |
| 2 | How do you track it? | Four large cards: Done or not, Count, Timer, Checklist. Choosing one reveals its setting inline (times per day, minutes, or the checklist item editor with per-item days, 6.2). |
| 3 | How often? | Every day, Weekdays, Custom days, or **X times a week** (weekly target). |
| 4 | When? | Time of day. Optional reminder with a real wheel picker. |
| 5 | Make it yours | Icon grid and color. Auto-suggested icon from the name. A "More options" row opens optional extras. |
| More | Optional | Season, allowed misses, intention and cue, streak on or off. |

Rules:
- **Save is available from step 1** using sensible defaults (Done or not, every day, anytime, auto icon and color). The steps are for people who want control, not a toll booth.
- Back keeps every value.
- Inline validation, no native dialogs. "Discard this habit?" is an in-sheet dialog.
- **Edit mode** opens a summary list where each step is a row you can jump to, because stepping through five screens to fix a typo is hostile.
- Duplicate name warning with a View link. Name limit 60 with a counter from 50.
- Keyboard: the footer stays above it (`visualViewport`).
- After saving: the sheet falls away and the new row animates into place on Today with a brief highlight and the toast "Habit added."

### 6.4 Habits
Large title, search field when there are more than 7 habits, **Habits | Seasons** segmented control. Rows show name, readable schedule, type glyph, streak. Swipe for actions, long press to reorder (lift with deeper shadow). Archive replaces Delete. Detail view: schedule, reminder, streaks, completion rate since creation, 12-week mini heatmap, intention and cue, notes journal.

### 6.5 Seasons (flexible)
- A Season is **user-defined:** name, start, end (or length in days), the habits attached (existing or temporary new ones), an optional intention.
- Starter templates are generic only: 7-day reset, 30-day sprint, Exam period, Custom. **No preset religious or cultural calendars.**
- Today shows a Season card in the carousel ("Day 12 of 30").
- Temporary habits archive automatically on the end date. A close-out sheet awards the **Season complete** badge (the badge already exists in code).
- Seasons can be paused with Pause mode.

### 6.6 Progress
Editorial: big numerals, generous space, honest first-week state, headline consistency, tiles, heatmap with weekday and month labels and a popover (not a toast), per-habit consistency, weekly recap, insights in plain language, challenge progress, and badges (hidden until the first is earned, then only the next one teased).

### 6.7 You
One tab, a **hub of grouped inset lists** that push to subscreens, with large collapsing titles and instant-apply settings:
1. **Experience:** Appearance (live mini previews), Reward style (choice cards), Week starts on, Haptics and sound, Add button side.
2. **Reminders:** status, per-habit list, quiet hours, daily summary time, optional timer alert.
3. **Data:** Back up now, Restore, Export CSV, Archived habits, Storage status.
4. **Seasons and Pause.**
5. **About:** how Telos works, what's new, feedback, version.
Bottom, isolated: **Erase all data** (type DELETE). No Account, Sign out or Sync rows.

### 6.8 Onboarding
**Splash and welcome:** a full-bleed deep ink screen, the T mark centered, the goal line sweeping gold once, the wordmark and a small tagline at the bottom (the Raenest pattern you love), then it cross-fades into the light app. Then: areas, starters, name, first Today with one inline hint. Light first, dark equal. The logo travels into its resting place at the end. No celebration at the end of setup; the first completion carries the moment. Target: install to first completed habit in under 60 seconds.

---

### 6.9 Loading, empty and error states (first-class, not an afterthought)
You love Raenest's loading states, so this is designed as a system in Pass 2, using the spec's rules:
- Timing: under 150 ms show nothing, 150 ms to 1 s a skeleton, past 1 s a plain message, past 5 s a Retry.
- Skeletons match real dimensions, so nothing shifts when content arrives. Soft sweep, 1.2 s loop, static tint under reduced motion. Content reveals with a 40 ms stagger (max five rows).
- Local actions are instant. Only network work shows progress, and the spinner sits inside the control that is waiting.
- Empty states use the Raenest shape (pale panel, one illustration, bold headline, one line, one verb button).
- Errors say what happened and what to do, never "Oops."
- The full state matrix from the spec (launch, fonts, reminders, backup, import, offline, update, storage full) carries over unchanged.

---

## 7. Features

### 7.1 Confirmed from the spec and earlier
Weekly-target habits, challenges (7, 30, 66 days), plain-language insights, **timer and checklist habits, Seasons,** Pause (built), allowed misses, Skip, intention and cue, day notes journal, weekly recap, habit detail, drag reorder, CSV export.

### 7.2 Approved additions
1. **Trust layer:** IndexedDB, `storage.persist()`, versioned schema with migrations, lossless backup and restore, weekly back-up nudge.
2. **Skip** as distinct from a miss.
3. **Timer and checklist habits.**
4. **Seasons.**
5. **Evening review** (20 seconds: tick leftovers, one-line note, pick tomorrow's one thing).
6. **Fresh-start prompts** (Monday, first of the month, new year).
7. **Next-up ordering** by reminder time and time of day.
8. **Telos Year** shareable card.
9. **Command palette and shortcuts** on desktop.
10. **Synthesized sound pack,** off by default, three sounds total.
11. **Install experience:** custom prompt, shortcuts ("Add habit," "Complete next"), proper maskable icon, splash images.
12. **Habit stacking** ("After I...").
13. **Live timer strip** on Today.
14. **Season banner** on Today.
15. **Custom empty-state illustrations** drawn from the T and goal line.
16. **Add button side** setting.

### 7.3 Rejected on purpose
Social feeds, leaderboards, AI coach chat, cloud sync, accounts, calorie tracking, ads, anything that punishes a missed day.

---

## 8. Technical plan

- **Vite + React + TypeScript.** Static build deployed to Vercel. No server.
- **Motion library** (the Framer Motion lineage) for layout animation, shared elements, springs, gestures. This is what makes "row sinks to Done" and the sliding nav indicator cheap and reliable.
- **View Transitions API** for screen changes where supported, fade fallback.
- **PWA** via a service-worker plugin: precached shell, versioned cache, "New version ready" banner, offline pill.
- **Storage:** IndexedDB through a thin wrapper. On first run, migrate the old `telos.v1` localStorage data once, with `createdAt` backfilled. Schema version number with real migrations.
- **Backup:** a versioned JSON format validated on import (schema validation), lossless, covering every field including notes, shields, badges, seasons, timers, checklists.
- **Tests:** Vitest for streak, schedule, weekly-target, migration, and import logic. Playwright for layout (no horizontal scroll at 320, 375, 414, 768, 1280), screenshots in light and dark, a keyboard run. An accessibility scan on every screen. CI on GitHub Actions.
- **Styling:** tokens as CSS variables (Tailwind or plain CSS modules, Section 11).
- **Budget:** initial JavaScript under about 150 KB gzipped, 60 fps on a mid-range Android.
- **Structure:** `state/`, `domain/`, `screens/`, `components/`, `motion/`, `i18n/strings`. All copy in one strings file.
- Remove all account, sync, and sign-in code from the shipped app. Keep Supabase only for the optional reminder push.

---

## 9. Notifications, sound, vibration: what a web app can really do

| Capability | Reality |
|---|---|
| Custom vibration pattern on a push notification | **Yes on Android** (Chrome supports a `vibrate` pattern in the notification). **No on iPhone.** We can ship distinct patterns per kind (reminder, season end, timer end). |
| Custom sound on a push notification | **No.** The operating system plays its own default or the site's channel sound, and a web app cannot set it. The user can change it in system settings. |
| Silent notification | Yes (`silent`), where the OS honors it. |
| Custom sound **while the app is open** | **Yes.** Web Audio plays our own synthesized sounds (completion, milestone, timer end). Needs a user gesture to start, and iPhone follows the ringer switch. |
| Vibration **while the app is open** | Android: yes. iPhone: no vibration API, but a known Safari workaround using a switch-style checkbox can give a haptic tick. **To verify on real devices.** |
| Foreground trick | When a push arrives and the app is visible, the service worker messages the page, and the page plays our own sound and haptic instead of showing a system notification. |
| Timer finishing while the app is closed | Cannot ring on its own. Honest options: (a) finish silently and show the correct time on reopen (default), or (b) optional alert via the existing push service, which only works with reminders on. |
| Keeping the screen on during a timer | Yes (Wake Lock), only while the app is open. |

**Your decision:** default phone sound is fine, as long as it vibrates and alerts enough. So: a distinct vibration pattern per kind on Android, a stable `tag` so reminders replace rather than stack, a "Mark done" action button, and an optional evening follow-up only if the person turns it on. iPhone gets the system default.

What this means for the product: sound and haptics are part of the in-app experience (where we control them), and notifications get distinct vibration on Android. The plan says this plainly in You so nobody expects a custom ringtone.

---

## 10. Revised build order

| # | Pass | Output | Gate |
|---|---|---|---|
| 0 | **Prototype lab** | Clickable Today-only prototype in light and dark: greeting row, carousel, Now stack with sinking rows, goal line vs ring, nav with sliding indicator and floating Add, the step-by-step add sheet, timer strip. | **You approve the feel.** |
| 1 | Foundations | Vite project, tokens, type, motion tokens, icon set from the T vector, IndexedDB and migration, lossless backup, test harness, CI | Tests green |
| 2 | Shell and motion layer | Nav, large titles, view transitions, sheet physics, gestures, toasts, skeletons, offline pill | Perf trace clean |
| 3 | Today | Final composition, completion choreography, swipe actions, Skip, shield, all four habit types, month sheet | Screenshots and a11y |
| 4 | Add and edit sheet | Full step flow, edit summary mode, weekly-target, pickers, duplicates, counter | Keyboard run |
| 5 | Habits and Seasons | List, detail, reorder, search, archive, Seasons | |
| 6 | Progress | Editorial layout, insights, recap, popover, challenges | |
| 7 | You | Hub and subscreens, previews, data group | |
| 8 | Onboarding | Final flow with motion in both modes | 60-second test |
| 9 | Rewards, sound, haptics | Gold sweep, milestones, badges, level, share card v2, Telos Year, synthesized sounds | |
| 10 | PWA and platform | Icons, maskable, shortcuts, install prompt, update banner, desktop rail, command palette | Real devices |
| 11 | Launch quality | Contrast audit, reduced motion, offline, slow network, analytics, final audit | |

The old accounts pass is **removed** from scope and from the code.

---

## 11. Open items

None. Everything above is decided.

## 12. Definition of done
- Opened in a real browser, screenshots at 320, 375, 414, 768, 1280 in light and dark.
- Automated no-horizontal-scroll check, accessibility scan, keyboard-only run, reduced-motion run, offline run, slow-network run.
- Performance trace on a mid-range Android for the moments in Section 4.3, no dropped frames.
- Contrast verified for every pair in both modes.
- iPhone Safari installed-app check.
- Nothing is marked done unless built and verified. This file's checklist is the single source of truth, and items leave it only when you remove them.

---

## Change log
- v1.4, 5 December 2026: Pass 6 delivered (Progress), in batches P6.0 to P6.6. Built: range control, honest first-week state, tiles, 12-week heatmap with popover, per-habit bars, rule-based insights (Progress and Today), weekly recap, Challenges end to end (DB v3, backup v4, Store, start sheet, detail, history, Today card, close-out), derived badges. Decisions made inside Pass 6, open to your veto: (1) rolling ranges (7, 30 and 90 days) instead of calendar ranges; (2) the heatmap always shows 12 weeks and ignores the range control; (3) the last insight shown is remembered in localStorage on the device, not in the database or backups; (4) a challenge is a set of daily habits, one miss ends the attempt, Skip and Pause hold the clock, a Shield saves the day, and an ended attempt never reopens on backfill; (5) a person can stop a challenge from its detail screen; (6) "Start again" opens the start sheet pre-filled instead of restarting silently; (7) the ended-attempt note shows while no challenge is running instead of once; (8) badges are derived on every render and never stored, and the plan's "first completed week" is built as "first perfect week" (every scored habit-day done, at least 4 scored days); (9) the best-week tile and weekday strip were not built. Ceremony, sound and storage for badges stay in Pass 9, the recap notification in Pass 7.
- v1.3, 4 December 2026: Pass 3 delivered (Today). Decisions made inside Pass 3, open to your veto: Done group starts expanded (so you see rows sink) and can be collapsed; day-complete gold sweep is skipped in Quiet reward style; Edit swipe is a stub until Pass 4; timers start only on today and use countdown mode (stopwatch mode arrives with the Add flow); the greeting words show once a day, the avatar always; Insight card moves to Pass 6; swipe actions are real buttons reachable by keyboard.
- v1.2, 4 December 2026: Pass 2 delivered (shell, nav, floating Add, large titles, sheet physics, toasts, skeletons, splash, offline pill, 31 starter icons). Splash has a 700 ms minimum brand beat on cold start (flagged for your approval). Update banner moved to Pass 10 with the PWA work. Import backup on the boot error screen moved to Pass 7 (You).
- v1.1, 4 December 2026: logo A (Flush) and Figtree chosen in Pass 1b. Icons, favicon, Apple touch icon and maskable icon generated from the logo vector.
- v1.0, 3 December 2026: plan locked. Live preview approved, Pass 0 delivered as a hosted prototype, motion map approved.


- Pass 5 implementation update, 4 December 2026: P5.1 persistence foundations and the initial P5.2–P5.4 Habits/Seasons experience have been added to the working project. The P5.1 TypeScript fixes were verified in the user's Vercel deployment at commit `f0f9171`. The new Pass 5 feature revision has not yet been verified by Vercel; Pass 5 remains in progress, with responsive browser, full automated test and accessibility acceptance still pending.

- Pass 5 follow-up, 4 December 2026: added Habits/Seasons screens, detail/journal, reorder/archive/restore and Season lifecycle UI to the working package. The `f0f9171` Vercel deployment supplied by the user passed TypeScript and the production Vite build; that was the P5.1 correction checkpoint. The later feature revision remains pending its own Vercel typecheck/unit-test/build result and browser/accessibility acceptance. No Pass 6 work begins until Pass 5 gates are verified.

- Pass 5 implementation detail, 4 December 2026: existing Season membership is retained through habit editing and can only be removed through the confirmed Habit detail action; temporary habits created for future Seasons begin tracking on the Season start date.
- v1.5, 5 December 2026: Pass 7 delivered (You), in batches P7.0 to P7.4. Built: You hub with grouped inset lists and pushed subscreens; Appearance (live previews, 300 ms fade), Reward style, Week starts on, Haptics, Add button side; Pause; Seasons entry point; About (How Telos works, What's new, version); Back up now, Restore (summary, in-sheet confirm, Undo), Export CSV, Storage status, weekly back-up nudge, Import backup on the boot error screen, Erase all data; backup v5 (v1 to v4 still import); Reminders page (permission status, per-habit times, daily summary time, quiet hours, weekly recap day and time, timer alert, hide names, honest vibration copy). Decisions made inside Pass 7, open to your veto: (1) one Reminders hub row; (2) CSV starts with a byte-order mark; (3) Restore replaces everything and Undo lasts as long as the toast; (4) Pause keeps one range; (5) the phone's Back button closes pushed You pages; (6) the Reminders page says delivery is off in any build that lacks the Supabase and VAPID settings; (7) push uses a service worker, a Supabase table that only Edge Functions can reach, and a once-a-minute sender; (8) only the reminder schedule leaves the phone (habit names are left out when Hide names is on; logs, notes and backups never leave), and turning Reminders off deletes the phone's row; (9) a finished timer is sent even in quiet hours, since the person started it; (10) iPhone push needs the app installed to the Home Screen, which arrives with the install work in Pass 10.
- v1.6, 6 December 2026: Pass 8 delivered (Onboarding), in batches P8.0 to P8.3. Built: first-run flag and backup v6 (v1 to v5 still import and count as set up); starter catalog (seven areas, 28 starters, cap of five); Name row on You; Welcome, Areas, Starters (with When? chips), Name and optional Intention, with Back, the phone's Back button, a draft that survives a close, save-failure handling and I have a backup; Replay setup in About; sideways step transitions, starter stagger, the Welcome mark gliding into the header, the app fading in after setup; a one-time first-Today hint; the intention shown on Today one day in three; one soft name prompt on You; Erase all returns to setup. Decisions made inside Pass 8, open to your veto: (1) the intention shows one day in three; (2) the name prompt is shown once, when You first shows it; (3) the Today hint shows only after a first-run setup, never after a restore or Replay setup; (4) the Welcome mark travels into a small header mark on every step, not onto Today. Verification: tsc, unit and UI tests (including a tap-count budget of eight taps from install to first completion) and vite build pass; the Playwright onboarding specs are written but were not run in the build environment, which could not download a browser; the real-device checklist is in DEVICE-CHECKLIST-P8.md. Known gap carried to Pass 10: the service worker caches nothing, so the app cannot cold-start offline. Known gap for Pass 11: initial JS is 214 KB gzip against the 150 KB target.
