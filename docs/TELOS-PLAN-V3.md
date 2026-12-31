# Telos plan v3 (27 December 2026)

Passes 1 to 13 are settled. Follows `docs/TELOS-PLAN-NEXT.md`; where they differ, this wins. It replaces C2 ("no custom domain"): the app now lives at **https://telos.pixelnestdev.com**.

**Order:** 16 Share cards → 17 Quotes → 18 Android app → 11 Performance → 14 Leagues → 15 Habit plans.
**Early, in parallel:** 18.0 (Android account trial) this week; 17.1 (quote writing) any time.
**Every batch:** one zip at repo root; `tsc`, tests and `npm run build` pass; Android check ticked before the next batch.

---

## Pass 15.5: Domain move (DONE, 27 December)

Domain, DNS and app set up and working on the new address (confirmed by owner). OG preview image and tags updated in the app.

---

## Pass 16: Celebrations and share cards (BUILT 27 December, awaiting device check)

**Locked**
- Card style C: full-bleed image, gold medal, serif headline, Telos logo on every card.
- One accent colour per milestone. Story 1080×1920 first, square optional.
- Square is the central 1080×1080 of the story, so medal and headline stay inside it; logo and footer are redrawn for square.
- Footer reads `telos.pixelnestdev.com`.
- 7, 30 and 100 are streak days.
- Three levels: small (completion), full screen (perfect day, level-up), cinematic (30 and 100 days, challenge or Season finished).
- Balanced: full screen at most, no cinematic, no sound. Quiet: silent. Reduced motion respected.
- Habit names stay off cards unless switched on.
- Telos Year keeps its day grid, with the image faint behind it.
- Images are not in the offline precache: fetched when first needed, then kept, with a drawn fallback.
- One share and save function for all cards and backups, so Pass 18 can swap in native sharing.

**Images: received** (nine, generated with ChatGPT, 941×1672). Exact 9:16; scaled up about 15% to 1080×1920.

| File | Scene |
|---|---|
| card-first-day | Sunrise over a misty path |
| card-first-week | Stone path up a green ridge |
| card-streak-7 | Campfire and tent |
| card-streak-30 | Ridge above clouds |
| card-streak-100 | Summit and aurora |
| card-season | Green and golden valley |
| card-challenge | Rope bridge |
| card-level | Stone steps in cloud |
| card-year | Mountain range and trail |

| Batch | Work | Done when |
|---|---|---|
| 16.1 | Card engine: image, scrim, medal, type, logo, footer; story and square; fitted text; fallback; share/save function | Long names never overflow |
| 16.2 | Nine cards: first perfect day, first perfect week, 7, 30, 100, Season, challenge, level, Telos Year | Each exports as PNG |
| 16.3 | Preview: size, show name or habit, share or save | Works with WhatsApp Status and Instagram |
| 16.4 | Celebration levels, medals, motion, sound; no 3 s auto-close | No two celebrations stack |
| 16.5 | Badge gallery: earned, locked, progress, re-share | Any earned card can be shared again |

## Pass 17: Quotes

**Locked**
- Quote card on Today, plus full-screen quotes at special moments, at most one a day.
- New quote after about 3 hours away, plus swipe. Never changes while being read. Replaces one-a-day.
- Moments: perfect day, return after a missed day, new week, new Season. A level-up or badge takes priority.
- Most new lines are original Telos writing.

| Batch | Work | Done when |
|---|---|---|
| 17.1 | DONE: 327 quotes (317 usable, 46 of them faith, 10 held). Owner to review | Validator passes |
| 17.2 | DONE: Rotation: history, 3-hour rule, swipe and "Another" button; "Faith quotes" switch in Settings, off by default (World English Bible) | No repeat until pool is used |
| 17.3 | DONE: new Today card; gold spinner for card drawing and Start Telos | Readable in light, dark, large text |
| 17.4 | Full-screen moments, quote share card (reuses 16.1) | Daily cap holds |

## Pass 18: Android app (Capacitor)

**Locked**
- Installable APK, not on the Play Store, no cost. Web stays for iPhone and others.
- Up to 50 devices on Google's free limited distribution account.
- Web files are bundled in the APK. Changes reach app users through a new APK.
- App ID `com.pixelnestdev.telos`, permanent.

| Batch | Work | Done when |
|---|---|---|
| 18.0 | Register the account (2-Step Verification, payments profile), authorise and install a test APK on 2 or 3 phones, time the steps | Steps known. Stop if too hard |
| 18.1 | Shell: icon, splash, Back button, status bar; app ID; signing key backed up twice; native share and file save | Opens offline; cards share and backups save |
| 18.2 | Native Google sign-in (Android OAuth client with the signing key fingerprint); move web data by sign-in or backup | Same data on web and app |
| 18.3 | On-phone reminders, 2 to 3 sounds, reschedule after edits and restart; turn off the old web push on that phone | Arrives offline, app closed, only once |
| 18.4 | Permission screen; battery-saver help | 2+ brands, including Tecno or Infinix if users have them |
| 18.5 | Install guide with pictures, APK download, "update available" notice | A first-time user installs unaided |

**Risks:** Android still asks to allow install and notifications. Google's verification begins rolling out in January 2027. Past 50 devices, others use the web app.

## Pass 11: Performance
First load to 150 KB gzip (main chunk is about 220 KB now). 11.1 Measure. 11.2 Split. 11.3 Compress and lazy-load images, test on a low-end phone.

## Pass 14: Leagues
**Decide first:** proposal is consistency-based scoring, 10 members, weekly, your rank plus top 3.
14.1 Tables and security. 14.2 Invites (new domain) and prorated joining. 14.3 Scoring. 14.4 Cheers and notifications (Android needs Firebase push). 14.5 Today card and Progress segment.

## Pass 15: Habit plans
**Decide first:** which plans ship first, and whether a plan can become a Season.
15.1 Data. 15.2 Browse and preview. 15.3 Entry points in onboarding and Add.

## Later: scheduled tasks and important reminders (plan in detail after Leagues)

Today tasks can be added for today and tomorrow only.

- Schedule a task for a chosen date, up to a year ahead, with an optional time.
- Three importance levels: Normal, Important, Urgent. They set how the reminder behaves.
- Normal: one notification. Important: also the day before. Urgent: alarm-style sound, repeats until acknowledged.
- An Upcoming view grouped by week and month, and a premium in-app reminder card on the day.
- Overdue tasks are carried forward, never silently lost.
- To settle first: what Android allows for alarm-style alerts, web limits, sync and backup, recurrence.
