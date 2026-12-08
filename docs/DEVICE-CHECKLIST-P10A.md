# Pass 10a: device checklist (Android Chrome first)

Tick each on a real phone after deploying. Use the installed app and also the browser tab where it says so.

## A1. Number fields
- [ ] Add habit, Count: select the target, press backspace until empty, type 7. It becomes 7 (no stubborn 1).
- [ ] Leave the field empty and tap Save: the previous value is kept.
- [ ] Minus and plus step by one; hold plus: it repeats and speeds up; stops at 999 and at 1.
- [ ] Presets 3, 5, 8, 10, 20 set the value; the chosen one is highlighted.
- [ ] Same checks on Timer minutes (presets 5, 10, 15, 25, 45, 60; max 1440).
- [ ] The keyboard that opens is the numeric one.

## A2. Install and offline
- [ ] Fresh Chrome profile, open the site: after a moment, You shows the one-tap Install offer (not manual steps).
- [ ] Tap it: the browser's install dialog appears; accept; the app opens from the home screen.
- [ ] After installing, the Install row says installed and the offer is gone.
- [ ] Open the app once online, switch on airplane mode, close and reopen: it still opens.
- [ ] Deploy a change: the update banner appears and Refresh loads the new version.

## A3/A4. Notifications
- [ ] You, Reminders, Troubleshooting: permission Yes, service set up Yes, this phone registered Yes, last sync OK.
- [ ] Send test notification: it arrives within seconds while the app is in the background, with the **Telos T** in the status bar (not a white square) and the colour logo in the body.
- [ ] The test arrives even with the app open.
- [ ] Set a habit reminder 3 minutes ahead, lock the phone: it arrives once, at the right minute, with Mark done.
- [ ] Vibration: press and hold the notification, Settings, Vibration on; the next one vibrates.
- [ ] Turn Reminders off: the phone is removed (Supabase push_subscriptions loses the row).
- [ ] Supabase: exactly one cron job; HTTP responses are 200.

## A5. General
- [ ] `npm run build` passes (typecheck, 718 tests, production build with "precache: N files").
