# Telos Pass 14: What's new modal and Friend leagues

Where this differs from WS11 and Pass 14 in the older plan files, this spec wins.

## 1. What's new modal

**Purpose:** tell people what changed after an update. The APK "Update available" card stays as it is.

**Data** (`src/app/you/whatsNew.ts`): each entry gains
- `id`: unique and never reused
- `popup`: true only for releases worth interrupting for
- up to 3 points, each with an icon and one line

**Rules**
- Show when the newest `popup` entry has not been seen on this device. The app version number is not used.
- Store the seen id on the device (every read and write in try/catch). If storage can't be read, show nothing.
- New users: mark the newest entry as seen when setup finishes.
- Existing users: see it once on the first release that has it.
- Show on Today only, after the splash. Never over setup, the tour, a sheet, a celebration or another prompt. It takes the session's one prompt.
- Missed several releases: show only the newest flagged one.
- Any way of closing it marks it as seen.

**Design**
- Bottom sheet with a mountain image at the top, serif headline and up to 3 points
- Gold "Got it" button and a quiet "See all updates" link (opens You, then What's new)
- The phone's Back button closes it. Focus stays inside it. Reduced motion is respected. Light and dark both work.

## 2. Friend leagues

### Basics
- Private only, 2 to 30 members (creator's choice, default 10), joined by invite link or short code.
- Needs Google sign-in. Opt-in, and hidden in the Quiet reward style.
- Lengths: 1 week, 2 weeks or 1 month (4 weeks), chosen before the start.
- **Minimum active days per week:** set by the creator, 3 to 7 (default 4). Shown before joining and locked once the league starts.
- Length can't be shortened. The creator may end the league early, or extend it with the change visible to all members.
- The creator can remove members and replace the invite link.

### Scoring
- Weekly score = habits completed ÷ habits counted, as a percentage.
- **Each scheduled day counts at least 10 habits.** `habits counted = max(scheduled, 10)`. Keep 10 as one named constant.
  - 5 of 5 done = 50%. 10 of 10 = 100%. 12 of 15 = 80%.
- Scheduled and completed follow the same rules Today uses.
- Paused days and Shielded days are left out.
- An active day is a day with at least one scheduled habit.
- Each active day short of the league's minimum counts as 0 of 10. Example: the minimum is 5 and a member has 3 active days, so 0 of 20 is added.
- Paused or Shielded days lower the requirement so it never exceeds the days left in that round. A late joiner's first round is capped at the days they have.
- A round is 7 days from the league's start date, using each member's local dates.
- A round closes 48 hours after its last day. Later edits don't change it.
- League score = all completed ÷ all counted across rounds.
- Ties: more habits completed ranks higher; still equal means a shared rank.

### Late joining
- Allowed until halfway through the league.
- Scored only from the day of joining.

### Leaderboard
- Top 3 plus your own rank.
- Each row: rank, avatar, name, score, and two extras:
  - **Change:** percentage points against last round (▲ 8 or ▼ 5). Hidden in a member's first round. A drop is shown in a neutral colour.
  - **Streak:** current streak in days.
- The extras never affect rank.

### Privacy
- Leaves the device: display name, Google avatar, completed and counted totals per round, current streak.
- Never habit names or notes.

### Social
- In-app cheers with fixed reactions, no free text.
- Cheer notifications and the shared league streak bonus come later.

### Placement
- **A fifth tab, Leagues** (decided 31 Dec 2026, replaces the Progress segment).
- A card on Today with rank, score and days left.
- Full screens, not sheets. Empty state that explains leagues and lets someone start one.
- Remove the Friend leagues row in You.

### Data and security
- Tables: `leagues`, `league_members`, `league_weeks` (plus cheers).
- Every table ships in one migration with row level security, explicit policies and explicit grants to `authenticated` and `service_role`.
- Only members can read a league. Members write only their own scores.
- Joining goes through a server function that checks the code, the 10-member limit and the join deadline.
- The server rejects impossible numbers (completed above counted, future rounds). Scores still come from the device, so leagues rest on trust between friends.
- Refresh when opened, not realtime.

### Approved additions (31 Dec 2026)
- Copy invite link button below Share.
- Member limit 2 to 30; can be raised later, never below the current count.
- League link preview image; invite links become `/join/CODE`, old links keep working.
- No flash of old state: load first, go straight to the league, show placeholders.
- Creator role passes on if the creator's account is deleted; the creator can hand it over and leave.
- "Updated 3h ago" on rows; results marked final after the 48-hour grace period.
- No ranking until there are two members.
- "Why this score" on your row.
- Results screen with winner and "Run it again".
- Countdown and invite prompt before the start; start Monday by default.
- "Ada invited you" on the join screen; creator can rename the league.
- Up to 5 active leagues per person.
- Length, active days and member limit are configurable; the daily minimum stays 10.

## 3. Build order

| Step | Work | Done when |
|---|---|---|
| 14.0 | What's new modal | Shows once for existing users, never for new ones, never over another prompt |
| 14.1 | Tables and security | A non-member can read and write nothing (SQL tests) |
| 14.2 | Create, invite, join | Two accounts can join by link and by code; an 11th is refused |
| 14.3 | Polish and additions, then scoring, standings, Leagues tab and Today card | Unit tests cover the 10 minimum, active days, pauses, Shields, late joining and ties |
| 14.4 | In-app cheers | One cheer per friend per day, on web and Android |

## 4. Needed before step 14.2
- The final domain for invite links.

## 6. Approved 31 Dec 2026: themes, awards, profile
- Five league themes chosen by the creator, used on the link preview, league screen and winner card.
- Royal winner card (navy and gold, laurel, crown, serif, theme art, post and story sizes).
- Podium: 2-3 members, 1st only; 4-5, 1st and 2nd; 6+, all three. No award on 0%; ties share.
- Most improved (2+ week leagues) and Iron streak (met active days every week).
- Trophy shelf in the Leagues tab. Final results are frozen. Share cards show only your name unless you choose otherwise.
- One profile picture: uploaded (512 px, private storage), else Google photo, else initial. Laurel portrait on winner cards.
- Unique @handle, 3-20 of a-z 0-9 _, picked at first league join, changeable every 30 days, reserved names, old ones not reissued, no search or directory.

### Order
14.3a tab, copy link, member limit, themes and previews, flash fix. 14.3b picture and handle. 14.3c scoring, standings, Today card. 14.3d results, awards, share cards.

### Status (31 Dec 2026)
Approved but not built yet, to go into 14.3c: inviter's name on the join screen, rename league, hand over the creator role (and pass it on when an account is deleted), 5 active leagues per person, default start Monday, countdown before the start. A picture shortcut on the join screen for people who already have a handle.
