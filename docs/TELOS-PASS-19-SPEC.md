# Telos Pass 19: status at 1 January 2027

Read CLAUDE.md and docs/UI-RULES.md first. Trust the code over this file. The owner approves a plan, and a preview of major visual work, before a build.

## Done
- 19.0a Android share menu and invite links (link confirmed opening in the app).
- Onboarding rebuild and new question order; Progress tab row.
- 19.2a task rules, 19.2b task records (both SQL files run in Supabase).
- 19.2c task screens: Today card, overdue card, task sheet, calendar, Upcoming, migration from settings.plan. Phone test pending.

## 19.2d Android task reminders (built, phone test pending)
- Done and Snooze (10 minutes) on the notification.
- Urgent: alarm-style sound, every 5 minutes, up to 6 times, stops on Done or Snooze.
- Untimed default 8:00, changeable in You (not built; the sheet says "Morning, 8:00").
- Schedule far-ahead tasks on the phone even if the app is not opened for weeks.
- Web and iPhone: ordinary notifications, and say so in the app.
- Test on a real phone before promising alarm behaviour.

## Task decisions
No streak, progress or league points. Overdue stays until done, moved or deleted. Up to one year ahead. Repeats weekly, monthly, yearly.

## After that
- 19.1 search button, shipped with 19.3 Help hub (full screen "How can we help?", offline search with synonyms, topic tiles, short guides with "Take me there", common questions, Report a problem, every new feature ships with its article). Decide where reports go.
- App tour: Next and Back on every step, optional "Try it", never changes data, adds Leagues, ends on Search, replay from Help, offered once to existing users.
- Habit templates (15), quote moments (17.4), performance (11).

## Task redesign (approved 2 January 2027)
- Part one built: compact sheet, swipe calendar with dots, Upcoming trail and calendar views, images, motion.
- Part two (built, phone test pending): natural typing, swipe a task with Undo, Next up line on Today, + offers Habit or Task, all-done moment, tour step, one-time intro card.
