# Pass 10d: app tour, device checklist (Android Chrome first)

Tick each on a real phone after deploying. Use a fresh install or **Erase all data** to get a first run. Do the accessibility section with TalkBack on.

## D1. First run: Today
- [ ] Finish setup with at least two starters. Today opens; after about a second a dimmed screen with one lit box around the first habit appears, with a card: **Tap the circle** and "1 of 5".
- [ ] The rest of the screen is dimmed but every tap still goes through: scroll the list, open the menu avatar, switch tabs. Nothing is blocked.
- [ ] Tap the circle. The habit completes, the card goes. About two seconds later a card appears around the + button: **Add anything else**, "2 of 5". It never sits on top of the "done, Undo" toast.
- [ ] Swipe-complete a habit instead of tapping the circle (fresh run): the first card also goes and moves on to Add.
- [ ] Tap +. The Add sheet opens, the card is hidden while it is open, and does not come back after closing.
- [ ] The install offer does **not** appear in this session (the tour took it). Close the app fully and open it again, complete a habit: the install offer now appears as before.
- [ ] If the first open habit is a Count or Timer habit with a plain done-or-not habit further down, the lit box is on the plain one.
- [ ] Scroll down so the + button hides: the Add card waits and returns when + comes back.

## D2. Later marks (each on the first visit to the tab)
- [ ] Habits: after a moment the Select button is lit, **Change several at once**, "3 of 5". Tapping Select starts select mode and the card goes.
- [ ] Progress: the page scrolls by itself so the Challenges button is in view, then **Try a challenge**, "4 of 5". Tapping it opens the start sheet (or the running challenge) and the card goes. With no eligible habits the button is disabled, and no card shows.
- [ ] You: the Reminders row is lit, **Set your reminders**, "5 of 5". Tapping it opens Reminders. After this the tour is over and never returns.
- [ ] Leaving a tab and coming back before acting: the card comes back; nothing is lost.
- [ ] A mark never appears on top of a sheet. Open Add habit from Habits: no card until it closes.

## D3. Skipping, Back and resuming
- [ ] **Skip step** removes only that mark; the next screen's mark still comes.
- [ ] **Skip tour** removes everything for good. Close and reopen the app: no card anywhere.
- [ ] Close the app on step 3 without acting, reopen: the Habits mark is still waiting.
- [ ] The phone's Back button is unchanged: from Today it still says "Press back again to exit"; from a tab it returns to the previous tab; inside a sheet it closes the sheet. The tour never steals a Back press.
- [ ] You, About: **Replay tour** exists next to Replay setup. Tapping it goes to Today and starts again at step 1, even if something else asked for attention earlier in the session.
- [ ] Erase all data, then run setup again: the tour starts again.
- [ ] Someone who already used Telos before this release (a phone with data, no tour saved): no tour appears by itself.

## D4. Reward style, motion and display
- [ ] Reward style **Balanced** or **Full**: the ring around the lit box pulses gently.
- [ ] Reward style **Quiet**: the ring is still, with no pulse and no fade.
- [ ] Android Settings, Remove animations: the ring is still and cards appear at once.
- [ ] Dark mode and light mode: the card text and the lit box read clearly in both.
- [ ] Largest font size: the card grows, buttons stay at least 48 px tall, nothing is cut off, and the card never covers the lit box.
- [ ] Rotate to landscape: the card stays on screen (Skip tour is reachable).

## D5. Accessibility (TalkBack)
- [ ] When a mark appears, TalkBack reads "Tour, step N of 5, title, body" without moving the focus.
- [ ] Swipe to the card buttons: **Skip step** and **Skip tour** are announced as buttons and work.
- [ ] You can complete the action with TalkBack (double-tap the control) and the tour moves on.
- [ ] An external keyboard: Tab reaches the card buttons and moves on from them (no trap); Escape hides the card until the next visit to that tab.
- [ ] Nothing in the tour traps focus at any step.
