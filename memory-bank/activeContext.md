# Active Context

**Version:** 318
**Updated:** 2026-12-29 (Session 452 — Opus 5.6, Mac. **Workouts → Custom Movements groups now mirror the Planner; benchmark check done.** Previous: S451 — Benchmark exercises show in Movement Info and count in Workouts.)

---

## 🖥️ DEV ENVIRONMENT (read first, every session)

**Chris works on TWO machines, with the project folder synced via Synology Drive:**

- **Macbook** = primary development machine. Code is written, committed, and **pushed to GitHub** there.
- **Windows PC** (this machine, path `c:\Users\Chris\SynologyDrive\AI Development\forge-functional-fitness`) = secondary, used for sessions like this one.

**Source of truth = GitHub `origin/main`**, NOT the local working tree on Windows.

Synology Drive syncs files in the background and is **not git-aware**. When Chris pushes from the Macbook and then opens a session on the Windows PC, Synology may not have finished syncing — so `git status` on Windows shows ghost "uncommitted changes" (modifications, deletions, untracked files) that are really just stale sync artifacts predating the Macbook push.

**Session-start workflow on Windows:**

1. `git fetch origin`
2. If `git status` shows local changes Chris didn't make in *this* session, they're sync artifacts — run `git reset --hard origin/main && git clean -fd` to discard them and match remote exactly. Confirm with Chris first only if there's genuine uncertainty.
3. Then proceed as normal.

**Do NOT** treat ghost local changes as a merge conflict to resolve — that wastes a session diagnosing nothing. Trust GitHub.

---

## ⚠️ CRITICAL RULES

| Rule | Detail |
|:---|:---|
| **Mandate** | Read `memory-bank/workflow-protocols.md` only when task actually needs it |
| **Database Safety** | Run `npm run backup` BEFORE any migration or risky change |
| **Agent Use** | Agent only for 3+ step tasks, multi-file changes, genuine unknowns |
| **Efficiency** | Target < 200k tokens. See `Chris Notes/AA frequently used files/Claude open or close session.md` for rules |
| **Context Monitoring** | Token-based (auto-compact ~400k): 200k/250k alert. 300k: STOP, summary+commit+new session. 350k: critical. Chris checks with `/context` |

---

## ⚡ Next Session Kickoff

_Updated at every session close. The "first 5 minutes of tomorrow" — read this immediately after the regular activeContext + latest project-history file._

**S452 (2026-12-29, Mac) — Custom Movements mirror the Planner (`e134968`, build clean, no SQL).** First action: `git pull` + branch housekeeping (merged `ccr-f32f7783-ra6i81` is waiting to be deleted), then ask Chris what's next — no carry-over task. **Ask once:** do the groups in Workouts → Custom Movements switch on/off properly, and do the Planner groups look the same as before? (Checked by script, not on screen.)
- **Groups are edited ONLY in the Planner** (`movement_patterns` + `movement_pattern_exercises`); `usePlannerGroups` in `lib/exercise-storage.ts` reads them. On/off is per browser (localStorage `coach_active_planner_groups`). Pre-Workout + Games & Team Challenges are hidden **by name** (`HIDDEN_PLANNER_GROUPS`) → renaming one in the Planner makes it appear.
- **`exercise_groups` table is unused but kept** (the 12 old groups, for going back). Don't delete without asking.
- **New library exercise → also put it in a Planner group**, otherwise it is missing from both the Planner and Workouts.

**S451 (2026-12-28, Mac) — Benchmark exercises in Movement Info + Workouts (`923380b`, `e68da9e`, `bd6de01`, build clean, no SQL).** Each workout holds its own copy of a benchmark in `wods.sections` → changing a benchmark means changing its copies too. Ticked scaling options are fine; Double DB Hang Snatch in Xmas #3 is ticked on purpose.
- **Landmine:** `benchmark.exercises[]` holds codes (`exercises.name`, "db-thruster"), Workouts matches display names → pass `buildCodeToDisplayName()` to `extractMovementsFromWod` / `extractMovements` in any new caller that looks up by display name. Planner matches both, needs nothing.
- **Movement Info is the exception to the S450 rule below:** exercise list first, text only when there is no list (the text "DB Hang Clean to Overhead" brought up the barbell Hang Clean).
- **✅ All closed S452 (28.12):** benchmark check done, 4 benchmarks' ticks fixed (see Next Steps); Pistol 26 Dec confirmed by Chris; Wellpass W1–W52 = 0 differences.

**S450 (2026-12-26, Mac) — Benchmark text in the publish preview (`8b413d2`, build clean, no SQL, confirmed by Chris).** Offered at S450 start, not answered (don't re-ask every session): Foundations check (Magdalena / Bianca / tick-boxes), Planner Benchmarks numbers, paper 10-cards, password-reset test. **Rule for any screen showing a benchmark:** description first, `exercises[]` only when there is no description — keep PublishModal, CalendarGrid, WODSectionComponent and AthletePageWorkoutsTab the same.

**S449 (2026-12-22, Mac) — Exercise descriptions DONE + review file; Wellpass check clean.** First action: `git pull` + branch housekeeping, then ask Chris what's next — no carry-over task. Whiteboard boards when he uploads. **Review file** `Chris Notes/Forge app documentation/Exercise descriptions review.md` is a snapshot → "refresh the review file" = re-run `npx tsx scripts/export-exercise-descriptions-review.ts`. `remaining` shows only Catalyst warm-up + Team: Zipline (both on purpose). **Anna Krautwald's app profile is "Anna Kr"** — search by "Anna Kr", not the full name. Torben's shared-card booking: closed (Chris OK).

**S448 (2026-12-22, Mac) — Exercise descriptions: Core + Gymnastics done (DB + docs only).** Superseded by S449.

**S447 (2026-12-21, Mac) — Shared card booking + contract types (`2c0272f`, `56c2aa8`, build clean, SQL run by Chris).** First action: `git pull` + branch housekeeping, then back to the exercise descriptions (S446 below, Core next — not touched in S447). Ask Chris once: **did Torben manage to book himself?** (fix is live but not tested with a real booking). **Landmine:** `/api/bookings/create` runs on the booker's own login → any read of ANOTHER adult's `members` row must use the service role, or it silently comes back empty. **Contract types** live in `gym_contract_types` (Admin → Memberships → Contract types: add, rename, delete if unused; length fixed after adding). `gym_memberships.contract_type` is a foreign key to it — no hard-coded list any more. **Ferdi Karaaslan** is on his own Wellpass only; link to Anna's removed. **Torben Stoffer is `active`, not parked** — "Stoffer: parked" below means the old-link question is on hold, not his member status.

**S446 (2026-12-18, Mac) — Exercise descriptions rewrite, IN PROGRESS (DB + docs only).** First action: `git pull` + branch housekeeping, then read `memory-bank/exercise-descriptions-todo.md` (style, workflow, gotcha) and carry on with **Core, Abs & Isometric Holds** (95), then Gymnastics (110), Pre-Workout (128). Barbell, Compound, Recovery, Cardio, Strength done (S445 + S446). **Landmine:** an exercise edit window opened before a save can write the old text back → run `npx tsx scripts/exercise-descriptions.ts remaining` first; only Team: Zipline (empty on purpose) should show outside the three open groups. Wellpass questions from S444: asked at S446 start, not answered.

**S444 (2026-12-17, Mac) — Trial panel + unique names (`bac8db6`, `378d265`, `ff42a72`, `b1b4b3c`, `33dbecc`, build clean, no SQL).** First action: `git pull` + branch housekeeping. Wellpass: Chris was re-syncing the Excel and had questions — **ask what they were**, then run `scripts/compare-wellpass-excel.ts` if the sync is done. **Unique names:** `lib/memberNames.ts` `isMemberNameTaken` (name + display_name, trimmed, case-insensitive; unchanged name passes) → `/api/members/name-check`; checked in register (409), family add/edit, Profile tab, coach trial entry (trial name = member name → refused; = earlier trial → "same person?" confirm). **Admin Trial panel:** green = active booking with `linked_trial_name` on that session (old "Registered" was a name match from S322, predating S351 linking). **One kid = one profile under one parent** (Chris: no two-parent code); Johnny Herbst → Katharina, Samuel Stoffer → Gloria, duplicates deleted. Parent account "Salma Berraho" → **Linda Berraho**. Kids' first session always free.

**S443 (2026-12-17, Mac) — Open Gym rule + parked block (`096d17e`, `8691a35`, `285d0d3`, build clean, SQL run by Chris).** First action: `git pull` + branch housekeeping. **Open Gym** (session type matched by `isOpenGymType`, `lib/bookingRules.ts`): self-book only if Member OR active Athlete App OR Wellpass not `wellpass_booking_restricted` (`meetsOpenGymCriteria`); Foundations only with an `open_gym_allowances` row ("Allow Open Gym" on the member card; dropped when cleared). Booking Rules tick-box no longer applies to Open Gym. Refusal message never names Wellpass. Chris: 10-card holders excluded on purpose (they don't do OG). List: `npx tsx scripts/list-open-gym-refused.ts` (54 refused at S443). **Parked athletes can't self-book** → German "melde dich bei Chris oder Mimi" + coach push "Parked athlete tried to book". Wellpass tab: "Blocked first" sort. **Context limits now tokens:** alert 200k/250k, stop 300k, auto-compact ~400k (Chris checks with `/context`). **Parallel classes at an identical time:** copy/paste onto that day deletes one session + its bookings — always offset (S443: Mimi moved Turnen 16.12 onto K&T 16:00; Chris moved K&T to 15:55). S442 (phone) has no history file: whiteboard 50.1–51.1 + "`!` next to a load = modified flag" rule.

**S441 (2026-12-03, Mac) — Trial link + lost 09:30 (`55fd3f6`, build clean).** First action: `git pull` + branch housekeeping. **Link to member now moves the trial's scores** on that workout to the member (collisions stay + reported in the toast); results modal hides linked trials (`bookings.linked_trial_name` or `members.whiteboard_name`); Link list hides under-16s outside kids/turnen classes. Repair `scripts/move-linked-trial-scores.ts` (re-run = 0). **Moved trial scores never get Lifts/Benchmark entries until the class is re-saved in Enter Scores** — the toast says so. **"Workout lost" = check the session's time first:** the workout window's header time box saves onto the ORIGINAL on Save (S441: copy to today left 02.12 09:30 at 17:55 — `weekly_sessions.time` + `wods.publish_time` + `wods.class_times` all overwritten). Google Calendar for 02.12 09:30 may still say 17:55 (re-publish fixes). Niko + Michi W 02.12 = KB Complex 18:30, scores in (Chris, S444) — closed.

**S440 (2026-12-02, Mac) — Split Times (`25dc165`, `d784d08`, build clean, SQL run by Chris).** First action: `git pull` + branch housekeeping. **Split Times imports = I run them, Chris only asks** ("add the X scores to Split Times") → `scripts/import-split-times-from-workouts.ts split-times/<file>.json [--commit]` (config format in the header; dry run first; re-run safe). **Calorie tasks** (`pacing_tasks.score_type='calories'`, `pacing_scores.calories`): most is best, no time-cap helper, scores from photos go in the config's `manual` list. Open: Chris may say who started the MetCon on which erg → update `round_phase` for those athletes (tick-box bulk edit exists; per-athlete order shortcut offered, not asked for). Booking removal toast now reminds "notified by push — only if switched on".

**S439 (2026-11-30, PC) — permission prompts only.** **Next PC session: watch whether the session-start git commands (`fetch --prune`, `reset --hard`, `clean`) still prompt** despite the new `Bash(git …:*)` rules. If they do → built-in destructive-command check; change the PC routine instead (ask Chris). S438 questions below were offered at S439 start, not answered — don't re-ask every session.

**S438 (2026-11-30, Mac) — Member notes + Parent chip (`60b4f08`, build clean, SQL run by Chris).** First action: `git pull` + branch housekeeping. Ask Chris once: notes + Parent chip working live? Anna-Katharina Herb's Guardian Only switched off? **Landmine:** the Members fetch selects `coach_member_notes.note` on every tab — if that column ever goes missing, park/block reasons blank too (error is logged). Notes write through `/api/members/status-reason` (`field: 'note'`). "Guardian +" button rejected — Guardian Only = doesn't train; training parents get the derived Parent chip.

**S437 (2026-11-28, Mac) — historical Cindy scores (DB only + one new script, build clean).** **Chris may keep dictating historical benchmark scores** → `npx tsx scripts/insert-benchmark-results.ts <batch.json>` (format in the script header + S437 history). His shorthand: scalings in movement order (Cindy: Pull-up, Push-up, Air Squat), none written = all Rx, bare number = full rounds — just enter, don't ask. AMRAP only; check the stored format before extending to For Time / Load benchmarks. **S436 has no project-history file and this file skipped it** (commits `5331f61`…`6df3caf`: Booking Rules info boxes, release-day message without Wellpass, unpaid 10-card flag, Ferdi→Anna Wellpass link) — offered to back-fill from git, Chris didn't pick it up; "schreib uns" alignment is done (`5331f61`).

**S435 (2026-11-20, Mac) — Wellpass sync + Kids 10-Card fixes.** **Ask Chris if he re-synced the Wellpass Excel** — if yes, run `npx tsx scripts/compare-wellpass-excel.ts "<Chris's xlsm>"` (path in the script header) → expect 0 differences (end of S435: still 2 — Anna Mavrommatis-Karaaslan W43, Anna Krautwald W45, both stale 1s that should be 0). Whiteboard through 47.3 (20.11). Still unanswered from S434 (asked once at S435 start, no reply — don't re-ask every session): Salma Berraho · Sunday release block · Foundations/Magdalena/Bianca · "schreib uns" · Planner popover eyeball.
- **Wellpass sync (S435):** `/api/coach/wellpass/import` refuses the whole file if any week isn't Mon–Sun (Chris once exported Sun–Sat). Zero-fill now OVERWRITES (was `ignoreDuplicates`, which left stale counts when a re-synced week no longer listed a name). Counts are keyed by tab number (`Wk NN`); E1/F1 dates are only labels. Tab-number-vs-date check offered, not built.
- **Kids 10-Card (S435):** `create-checkout` decides 10card vs 10card_kids server-side (household card's `buyProduct`, else holder `isMinor`) — before, the Payment tab let any adult buy the €85 card for themselves. Payment tab offers the Kids card FOR each own child <18 (`memberId` = child). Webhook notes now say "Bought in app — Kids 10-Card / 10-Card (Stripe …)". Book-page buy link only appears inside a full/expired/≤2-left warning — a first card for a child can only be bought on the Payment tab.
- **Local `STRIPE_SECRET_KEY` is a TEST key** — live Stripe lookups aren't possible from scripts; ask Chris for the amount/ID from the Stripe dashboard.
- **Planner popover evidence (S434):** `extractMovementsFromWod(..., evidence?)` / `extractMovementsFromText(..., evidence?, label?)` record the source per movement (lift 3 > bullet/number line 2 > sentence 1). Counts unchanged (verified 730 wods). Stray bare names ("Lunge & Snatch") → fix the text with `rewrite-workout-lines.ts`, never rename the library (S434: Snatch had 1 wrong hit in 16, Clean 1 in 30 — not worth "Barbell Snatch").
- **Popover times (S434):** `fetchPublishedWorkouts` now carries `weekly_sessions.time`; `lastUniqueWorkouts` returns `times[]` for the latest date.

**S433:**
- **Capacity 0 = unlimited (S433):** changing capacity to unlimited now promotes the whole waitlist (`hooks/coach/useSessionEditing.ts`). Any new `capacity − x` maths needs the 0 branch.
- **New-workout template (S433):** Warm-up, Skill, Strength, WOD movements, Final prep/Info, WOD, Cool Down — in both `generate-weekly/route.ts` and `useWorkoutModal.ts` (keep them in sync).
- **Add Member Manually (S433):** Adults / Kids tabs (kid = `isKidAge` <16; kids/turnen classes open on Kids); parked + Guardian Only members hidden.
- **Movement Info (S433):** `utils/section-video-matcher.ts` boundaries include `()[].!?+&`, every occurrence checked, all-bracket lines matched. Planner never affected.
- **Scaling 4:** not built — Chris condensed 2 exercises into 1 scaling option. Only if he asks again (touches DB, modal, save route, leaderboard, logbook, whiteboard writer).

**S432 carry-forward:**
- **Testing names (S432):** tested lift always in full (Bench Press, Overhead Squat, Bent Over Row, Romanian Deadlift, Clean & Jerk, Barbell Good Morning, Push Press); only Strict OHP short. Any `rm_test` lift ⇒ "Testing" in the name. Check: `scripts/audit-rm-testing-names.ts [--list]` (in the 3-monthly audit).
- **After any rename:** `scripts/sync-calendar-titles.ts renames/<file>.json --commit` patches Google Calendar titles only (no re-publish). All S429+S432 renames synced (181 events).
- **Reject (S432):** refuses members with bookings/scores → Block. Lena Rothe (rejected 12.11) restored as blocked from the 3.11 backup (`scripts/restore-rejected-member-history.ts`).
- **Family (S432):** child with first name only gets the parent's surname on `/member/book`; 21 existing renamed. "Share a card…" lists paper-card holders. Waiting on Frida Engels's mother (don't chase).

**S431 carry-forward:**
- **Kids (S431):** under 16 by DOB (`isKidAge` in `lib/bookingRules.ts`) book kids classes only — `/api/bookings/create` 403 + lock on `/member/book`; coach bookings bypass (Neo into a WOD). Kids never need Foundations clearance (`getClearedMemberIds` counts them cleared, no Members chip). 16–17 = adult rules. `isMinor` (<18) unchanged — still lets a teen with own login book kids classes.
- **Full 10-card in release window (S431):** release day from `next_week_release_time` (Chris's setting = **15:00**, code default 14:00 — read the setting, don't quote the default) to midnight, card with `remaining − open waitlist ≤ 0` → 402 "buy a card or talk to Chris or Mimi". One-over allowance still applies the rest of the week.
- **10-card messages (S431):** "Weitere Buchungen sind erst mit einer neuen 10er-Karte möglich." now on the LAST-session message (Chris: the over-1 message made the overbooking look allowed). Over-1 message = buy a card or talk to Chris or Mimi. Two refused messages still say "schreib uns" — offered to align, no answer.
- **Foundations clearance (S430):** no `foundations_clearances` row = Foundations athlete → can only book types with "Foundations" in the name + `workout_titles.open_to_foundations` (Booking Rules tick-boxes). All 242 existing members cleared except Magdalena; **new members start as Foundations** (drop-ins too). Kids exempt (S431, above). Coach bookings bypass (they don't use `/api/bookings/create`). Members page chip: Foundations n/20 (Foundations classes) · N other. Bianca Bosky left cleared — Chris may unclear her.
- **Phone whiteboard (S430):** Chris can run the protocol from a cloud session in the Claude app (environment "Forge Whiteboard", guide `Chris Notes/Workflow & Git/whiteboard-from-phone-setup.md`). Phone sessions push straight to main (first try = next board; 45.1 went via a branch, merged S430). **Mac session start: `git pull`, plus merge + delete any leftover `claude/*` branch** (`git ls-remote origin "refs/heads/claude/*"`).

**S429 carry-forward:**
- **Workout names must mention every movement** in Skill/Gymnastics/Strength/Oly/WOD/Finisher/Accessory — short forms (BJ, GHDSU, H2H, "M-up Drills"). "MetCon" = Row/Ski/Airbike choice; benchmark names (Murph, Nancy, DT, Fran…) exempt. Checked every 3 months with the Planner audit (`scripts/audit-workout-names.ts`).
- **Testing names = Format A:** `<Lift> Testing <n>RM, …` — RM in capitals joined to the number, "3RM & 1RM", nothing between Testing and RM; tags after the RM in the order `#26.1 (Strength Builder)`. Speed tests: "C2 Rower 1km Speed Test". **S432: the tested lift is always written in full** (Bench Press, Overhead Squat, Bent Over Row, Romanian Deadlift, Clean & Jerk, Barbell Good Morning, Push Press) — only exception Strict OHP (full name too long); short forms for the rest of the name. Any workout with an `rm_test` lift must have "Testing" in the name (`scripts/audit-rm-testing-names.ts --list`). "Weekend WOD #26.12 Strict OHP Testing 5RM" stays lift-second (Chris: fine as is).
- **Renaming = `scripts/rename-workouts.ts renames/<file>.json`** (dry run, `--commit`; `dates` for generic names, `anyType` for kids). Updates the app only — then run `scripts/sync-calendar-titles.ts renames/<file>.json [--commit]` to patch the Google Calendar titles (title only, no re-publish). S432: all S429 + S432 renames synced (181 events).
- **Open with Chris (don't chase):** Endurance #26.x / Weekend WOD #26.x names list no movements — I recommended adding them, he hasn't decided. 44.3 uncertain list: Dinny/Thomas G "! Sc1" → modified "WB Shot + Lunge Sc1"; Aline 30.10 "8kg SB" (slamball?) unflagged; Stefan G booked into 30.10 09:00. 44.4: board "Reps" totals converted to R+R (5+36 etc.).

**S428 carry-forward:**
- **Planner counts library names only — no generic-word translations at all** (`genericToCanonical` removed). New workouts must say "KB Swing American", "Jump Rope Double-Unders (DUs)", "Lunge Walking" etc. If Chris asks why a movement isn't counted, check the text spelling + the library name (incl. stray spaces — 3 found S428) first.
- **3-monthly Planner audit, next due end of Jan 2027** — remind Chris at the first session after that date. Commands in Next Immediate Steps #4.
- **Never audit/edit FitKids Turnen / Eltern-Kind-Turnen / Diapers & Dumbbells** (Mimi's notes). Shorthand fine if the library name is elsewhere in the same WOD. Show Planner old-vs-new diff before writing. Write dates as "9 Feb", not "09.02".
- Open for Chris (don't chase): descriptions for new library entries **Split Hold** + **3-Point Jump** · fra1 speed · Planner Benchmarks numbers.

**S425 carry-forward:**
- **`/stundenplan`** (`app/stundenplan/page.tsx`): only that path is framable (`next.config.ts` CSP frame-ancestors: website + `*.squarespace.com`). **Chris once asked for FAKE attendance numbers — declined (UWG misleading advertising); badge only when true (≥70% "Nur noch wenige Plätze", full "Ausgebucht – Warteliste").** Don't build fake social proof if asked again. Side-by-side offset classes (≤10 min apart) merge into the quarter-hour one.
- **Slowness:** functions now fra1 (`9e08abb`). If a page is still slow, count its browser-direct Supabase queries.
- **Writer (`scripts/enter-whiteboard-scores.ts`) writes `benchmark_results`** for benchmark / forge-benchmark sections, like the save route. Times with tenths stored as written.
- **A coach on the board in another class's block trained there** — board position is the truth for coaches, even if booked elsewhere.

**Still-live working rules (detail in claude-rules / `memory-bank/whiteboard-score-entry-protocol.md` / project-history):**
- **WRITE FIRST, REPORT AFTER** on ambiguous board data; hand Chris a short numbered list of what was uncertain. Safe enabling changes (switching a scoring field ON) are mine — say so. Destructive still needs asking.
- **Whiteboard tools:** `scripts/whiteboard-preflight.ts <date> [time] [--photos] [--full]` → `scripts/enter-whiteboard-scores.ts <board.json> [--commit]`. Never a bespoke per-board script. Protocol covers coverage sweep, dash rule ("—" = modified + "Did not score"), `"book": true`, Endurance `Nx` = N × 10m, crossed 7s.
- **Photo labels can be swapped, and one photo can hold two sessions** — open the photos before saying "no photo".
- **Parity check has 1 expected flag:** Martina Fenster 20.10 FS 5RM 35 kg (half squat, `modified`, no Lifts entry on purpose). Anything else is new.
- **`track` is a silent leaderboard lever** — unmarked on a board that marks any `Trk2` = Track 1, fill them. `scoring_fields.track` gates the modal, not the save route.
- **Changing a lift on a scored section never removes the old Lifts entries** — clean up by hand. Don't recreate Lifts entries for paused bench or Weekend WOD #26.14 Pendlay.
- **Board quirk:** an improved repeat score overwrites the original row — no second row.
- **Reading digits:** count strokes, not closures — Chris's 8 can have an unjoined bottom loop.
- **`\b` in a search pattern breaks on a non-word first char** (`#`, `(`, umlauts) — use `utils/search-pattern.ts`.
- **Don't widen a guard rail nobody asked about** — ship the ask.
- **Exercise rename:** `scripts/rename-exercise.ts "<old>" "<new>" [--also "<alias>"] [--commit]` (refuses unless the Planner diff is exactly the swap).
- **Booking rules per-day maps:** `morning_lock_time_by_day` (key = getDay of the LOCK EVENING), `workout_reveal_minutes_by_day` (key = getDay of the CLASS day). **New `booking_rules` columns: SQL first, then push** — a missing column silently falls back to defaults (morning lock OFF).
- **Custom Movements (S452):** groups come from the Planner and need no `coach_tracked_exercises` rows; that table now only holds singly tracked movements.
- **Split Times:** stats + time cap from Rx only, cap built on the fastest, members only (5 "(ex)" legacy rows until Chris deletes them).

**S432 — Reject deletes history:** Chris Unapproved then Rejected Lena Rothe (12.11) → Reject hard-deletes member + login + bookings + scores (cascade), no history check. Restored from the 3.11 backup as **blocked**, no login (3 bookings 3.5/27.9/1.11 + 1.11 score) via `scripts/restore-rejected-member-history.ts`; `scripts/probe-backup-member.ts` finds a member's rows in a backup vs live. **Fixed:** Reject now refuses any member with bookings (any status) or scores → "Use Block instead" (Chris OK'd).
- **S432 family surnames:** `/member/book` add/edit child with a first name only → appends parent's surname (last word + particles). 19 existing kids renamed (`scripts/rename-family-members.ts`). Kalea (Jessica Schmid's niece, "other") left alone. Child → "Frida Engels", parent → "Evghenia Pascal" (done). Open, waiting on the mother (Chris asked her, no answer — don't chase): parent account "Engels Frida" (d.haslauer@web.de, holds the 10-card) needs her real name; child Frida's DOB 24.09.2026 is wrong. "Share a card…" now lists paper-card holders (no purchase date).

**Open with Chris — don't chase:**
- **Jan Huelbig:** 11.10 in-app 10-card purchase blocked by Stripe's own risk filter (no charge). Waiting for Jan. If blocked again → cash/transfer + **Close & Issue New**.
- **Michael Weber:** on Marion's Wellpass. When he returns to the 10-card: switch Pay with back + enter the purchase date.
- **Stoffer:** question about Torben's old Wellpass link put on hold by Chris (Torben himself is an active member, shares Gloria's 10-card).
- **S424 uncertain list** only if Chris raises it: Mimi 23.10 GHD 66, Carmine 21.10 Row 25 cals, Lena FS 5RM 47.5 > Feb 1RM 45, Anja booked 21.10 18:30 by guess.
- **Decided, don't revisit:** delete-session notification = NO; 15.08 Endurance block = Chris himself; Wellpass manual-link button = NO (I add links in the DB and tell him).
- **Not translated yet:** `components/ui/NotificationPrompt.tsx` preference labels + non-10-card booking messages.

**Chris's Mac (not project work, only if he raises it):** disk is NOT full (~400 GB effectively free). Capture script at `~/mac-incident-data/capture.sh` — run it when the next app-launch/auth freeze hits.


## 🎯 Project Overview

CrossFit gym management app — WOD creation, analysis, member booking, athlete performance tracking.

**Stack:** Next.js 15 App Router · TypeScript · Tailwind · Supabase (PostgreSQL + RLS) · Supabase Auth · Recharts · Stripe (live mode)

**Deployed:** `https://app.the-forge-functional-fitness.de` (Stripe identity verified Session 193)

**Units:** Metric (kg, cm, m)

---

## 🗄️ Data Models (Core Schema)

```
Users (Supabase Auth)
├─ auth.users (id, email)

Coach Tables
├─ wods (id, date, session_type: TEXT, workout_name: TEXT, workout_week: TEXT, sections: JSONB [content, lifts[], benchmarks[], forge_benchmarks[], scoring_fields], is_published, publish_time, publish_sections, publish_duration, google_event_id, coach_notes: TEXT, title: TEXT [DEPRECATED - use session_type])
├─ section_types (id, name, display_order)
├─ workout_types (id, name)
├─ workout_titles (id, title)
├─ exercises (id, name [UNIQUE], display_name, category, subcategory, equipment[], body_parts[], difficulty, is_warmup, is_stretch, search_terms, search_vector [GIN indexed])
├─ user_exercise_favorites (id, user_id, exercise_id, created_at [UNIQUE user_id + exercise_id])
├─ naming_conventions (id, category [equipment|movementTypes|anatomicalTerms|movementPatterns], abbr, full_name, notes)
├─ resources (id, name, description, url, category)
├─ tracks (id, name, description, color)
├─ weekly_sessions (id, date, time, workout_id, workout_type: TEXT, capacity, status, is_locked: BOOLEAN [NULL=auto, true=locked, false=unlocked])
├─ benchmark_workouts (id, name, type, description, display_order, has_scaling)
├─ forge_benchmarks (id, name, type, description, display_order, has_scaling)
├─ barbell_lifts (id, name, category, display_order, equipment)
├─ programming_notes (id, user_id, title, content [markdown], folder_id, created_at, updated_at)
├─ note_folders (id, user_id, name, display_order, created_at, updated_at)
├─ coach_tracked_exercises (id, user_id, exercise_id, display_name, active, created_at)
├─ movement_patterns (id, user_id, name, description, track [adults|kids], created_at, updated_at)
├─ movement_pattern_exercises (id, pattern_id, exercise_id)
├─ programming_plan_items (id, user_id, pattern_id, planned_date, created_at)

Member Tables
├─ members (id, email, name, status, membership_types[], account_type: primary|family_member, primary_member_id, display_name, date_of_birth, relationship, class_types[] [ekt|t|cfk|cft], gender [M|F|null], whiteboard_name, subscription_tier, athlete_subscription_start, athlete_subscription_end, athlete_subscription_status)
├─ bookings (id, session_id, member_id, status: confirmed|waitlist|cancelled|no_show|late_cancel|coach_cancelled)

Athlete Tables (linked to members.id)
├─ athlete_profiles (id, user_id, full_name, emergency_contact)
├─ workout_logs (id, user_id, wod_id, result, notes)
├─ benchmark_results (id, user_id, benchmark_id, forge_benchmark_id [XOR], benchmark_name, benchmark_type, result_value, scaling_level, scaling_level_2, scaling_level_3, result_date)
├─ lift_records (id, user_id, lift_name, weight_kg, reps, rep_max_type ['1RM'|'3RM'|'5RM'|'10RM'], rep_scheme, calculated_1rm, notes, lift_date, wod_id [CASCADE])
├─ wod_section_results (id, user_id, member_id, wod_id, section_id, workout_date, time_result, reps_result, weight_result, weight_result_2, weight_result_3, scaling_level, scaling_level_2, scaling_level_3, rounds_result, calories_result, metres_result, task_completed, track [SMALLINT 1/2/3 or NULL], whiteboard_name)

Gym Memberships (coach-only, service role)
├─ gym_contract_types (key PK, label [UNIQUE], months [1-60], display_order, created_at)
├─ gym_memberships (id, member_id, contract_type → gym_contract_types.key, start_date, end_date, status [active|expired|cancelled], notes)

Achievement Tables
├─ achievement_definitions (id, name, description, category, branch, tier, difficulty, created_at)
├─ athlete_achievements (id, user_id, achievement_id, achieved_date, notes, awarded_by, created_at [UNIQUE user_id + achievement_id])

Social Tables
├─ reactions (id, user_id, target_type ['wod_section_result'|'benchmark_result'|'lift_record'], target_id, reaction_type ['fist_bump'], created_at [UNIQUE user_id + target_type + target_id])

Athlete Tools
├─ timer_presets (id, user_id → auth.users, name, intervals JSONB [{work, rest}[]], created_at, updated_at [UNIQUE user_id + name])
```

**Workout naming:** `session_type` (WOD, Foundations, Kids & Teens…) + optional `workout_name` + auto-calculated `workout_week` (ISO, UTC-based). Unique identifier = `workout_name + workout_week` (falls back to date if null).

---

## 📍 Current Status (Last 5 Sessions)

**Session 452 (2026-12-28/29 — Opus 5.6, Mac) — CUSTOM MOVEMENTS MIRROR THE PLANNER + BENCHMARK CHECK (pushed, build clean)**
- Custom Movements shows 28 of the 30 Planner groups (same names, order, exercises); group editing removed from Workouts (`e134968`).
- Planner group list now loads in pages (727 rows, silent limit 1,000).
- Planner: DB Double Hang Clean to Overhead → DB Compound, SOTS Press → Olympic Lift Drills.
- Benchmark check, 32 + 17: ticks changed on 4 benchmarks, no workout copies affected.
- Wellpass W1–W52: 0 differences. Phone whiteboard 52.4 + 53.1 merged in.

**Session 451 (2026-12-28 — Opus 5.6, Mac) — BENCHMARK EXERCISES IN MOVEMENT INFO + WORKOUTS (pushed, build clean)**
- Movement Info ignored attached benchmarks → now reads their exercise list; repeats no longer bring up shorter names ("Snatch" from "Hang Power Snatch").
- Workouts (tracked grid, Movements filter, search) missed benchmark exercises stored as codes → fixed; 16 movements gained, 0 lost over 739 published workouts.
- Library: DB Deadlift + DB Deficit Push-up added, both in their Planner patterns, descriptions OK'd by Chris.
- Xmas #1/#2/#3 benchmarks: leftover ticks removed, 3 text lines in #3 reworded to library names; 26.12 and 28.12 10:00 workouts updated to match.

**Session 450 (2026-12-26 — Opus 5.6, Mac) — BENCHMARK TEXT IN PUBLISH PREVIEW (pushed, build clean)**
- Athlete Preview listed only a benchmark's exercises, never its workout text (since `e42d807`, Dec 2025) → now the text, exercise list as fallback (`8b413d2`). Preview only; published data was always right.

**Session 449 (2026-12-22 — Opus 5.5, Mac) — EXERCISE DESCRIPTIONS COMPLETE + REVIEW FILE + WELLPASS CHECK**
- Pre-Workout 126 saved (34 guesses checked with Chris, 12 corrected); Pec Rock Stretch deleted; Catalyst warm-up left as is.
- Review file of all 776 descriptions + `scripts/export-exercise-descriptions-review.ts` (build clean).
- Wellpass Excel vs app: 0 differences W1–W51; Anna Mavrommatis-Karaaslan + Anna Kr (= Krautwald) not blocked.

**Session 448 (2026-12-22 — Opus 5.5, Mac) — EXERCISE DESCRIPTIONS: CORE + GYMNASTICS (DB + docs only)**
- Core 88 saved (Chris wrote 4, deleted 3); Gymnastics 110 saved. Only Pre-Workout (128) left.
- Chris asked for a single review file of all descriptions → after Pre-Workout.

**Older sessions (57-447):** See `project-history/` folder (S445 has no file: commits `f0570a7`, `4c7b576`).

---

## 🚨 Known Open Issues

- **"Dead tabs" root cause found S419 (12.10) — NOT a login problem; the "stale-login" label below was wrong.** With the Workouts → Athletes filter **muted**, [app/coach/page.tsx](app/coach/page.tsx) passed a fresh `[]` to `useCoachData` every render → its search effect re-fired every render and set new empty state → endless re-render with no network traffic → `router.push` (a low-priority transition) never committed, so every header tab was dead while Workouts (plain state) worked. `coach_selected_athletes_muted` lives in localStorage, hence: survives hard refresh, cured by clearing site data, fine in Incognito. Introduced by the S397 mute feature (`8dce682`, 14.07); first freeze S398 (18.07). Evidence from Chris's broken tab: typed `/coach/members` loads fine (server accepts login), the tab click's request returns normally (304 + page script), console clean. Fix: shared `NO_MEMBERS` constant + the empty-filter branch keeps the same state object. **✅ Confirmed by Chris 12.10: filter was muted; clicking unmute instantly completed a queued tab click (landed on Schedule); after deploy (`108ae5f`) muting no longer kills the tabs.** Surfshark VPN was on throughout and played no part. The S398 "corrupted cookie" diagnosis and the S400 middleware self-heal were aimed at the wrong cause (self-heal is harmless, leave it).

- **Movement Info can miss a movement in brackets at the end of a line (S451, minor)** — "Handstand Hold (Sc: Wall Walk)" shows only Handstand Hold (2 workouts). Left alone: the obvious fix could bring wrong names back. Planner not affected.
- **Partial `track` columns silently demote athletes (S411)** — `leaderboard-utils.ts:380-382` compares track *before* scaling and treats a missing track as `4`. If a session has tracks on some athletes and not others, the unmarked ones rank below everyone marked. Convention: unmarked on a board that marks any `Trk2` = Track 1, so **fill the blanks**. Not a code bug — a data-entry hazard.
- **Cancelling a pre-booked session after a renewal can show `-1/10` (S416)** — when the old card was filled by future bookings, the new card's offset is negative; an in-time cancel of one of those makes Sessions Used −1. Numbers are right (11 available), display odd. Offered to tidy, not asked for.
- **`ten_card_purchase_date` missing on 19 of 75 card holders (S411, recount S416)** — any logic gated on "is this session inside the card's window" silently excludes a third of them. The 10-card chip now falls back to "today onwards", but new code touching card windows must handle the null. Root cause is the parked paper-card backlog (Next Steps 0e).
- **Deleting a session notifies nobody (S410 — Chris decided S412: leave as is; S416: use Cancel Session when athletes are booked — it notifies AND refunds 10-cards)** — `app/api/coach/delete-session/route.ts` imports no notification helper, so a coach deleting a session silently removes every booking (cascade FK) with no message to the athletes. Removing a *single* booking DOES notify. Hit live in S410: 12 athletes booked into 20.09 10:00, session deleted, nobody told. Fix is a notify loop over the bookings before the delete — needs Chris's go-ahead on wording.
- **`notification_log` is incomplete as a booking record (S410)** — only 4 of 12 bookings for the deleted session left a trace, despite the coach-booking path logging its own message. Unexplained; don't rely on it for recovery without caveating.
- **Mac Chrome hang (recurring, system-level)** — Chris's Macbook: after working a while, apps bounce in dock but won't launch ("Google Chrome is not responding"). Only full Mac restart fixes it. Happens increasingly often. Directly affects Forge pushes: Chrome in half-dead state = stuck GCM "Connecting", so Mac push never arrives. Not a Forge code issue; dedicated session needed. Diagnostic starting points: Activity Monitor Memory Pressure, disk free %, Chrome Helper memory leaks, `~/Library/Logs/DiagnosticReports/` for spindumps. (Session 292.)
- **Mac push delivery (downstream of above)** — Mac never receives FCM pushes even with clean DB subs + healthy SW. `chrome://gcm-internals/` shows Connection State "Connecting". Will auto-resolve once the Chrome-hang root cause is fixed. Android push unaffected.
- **Test endpoint doesn't cleanup 410s** — `app/api/notifications/test/route.ts` bypasses `sendToSubscription` helper so expired subs aren't auto-deleted when you click Send Test. Low priority — production flows still clean up 410s. (Session 292.)
- **iPhone search bug (latent)** — same `readOnly` anti-autofill hack exists in `components/coach/SearchPanel.tsx:946` (Analysis page search). Deferred Session 282.
- **Workout search 2000-row limit (S349)** — `useCoachData.ts:searchWODs` caps results at 2000 (bumped from 500 in S349). A `[search-limit-tripwire]` console.warn fires at 90% of the limit so we'll see it before older WODs start disappearing from unfiltered searches. When the tripwire fires: see `memory-bank/database-and-growth.md` for the four UX options (A/B/C/D) and pick one.

**Pre-deployment:** All CRITICAL/HIGH/MEDIUM items done. LOW items (28 files >500 lines) deferred per Session 260.

**Exercise naming conventions (Session 149):**
- "Lunge Walking" (not "Walking Lunge")
- "Jump Rope Double-Unders (DUs)"
- KB Swing default = American (AKBS)
- Generic "Row" in benchmarks = C2 Rower

---

## 📋 Next Immediate Steps

0000000. **Benchmark check — ✅ DONE (S452):** all 32 Benchmarks + 17 Forge Benchmarks. Ticks changed (no workout holds a copy): Xmas #2 barbell + Bar Hanging Knees to Elbows + Bar Hanging Knee Raise with Kip (BMU Drill kept, Chris: "just add"); Forge Fight Gone Bad GHD Hip Extension → GHD Hip Extension DB Row; Parallettes L-Sit Hold + Parallettes Tuck Hold; Max Freestanding Handstand Hold + Freestanding Handstand.
000000. **Exercise descriptions — ✅ COMPLETE (S445–S449).** Review file on request: `npx tsx scripts/export-exercise-descriptions-review.ts`. Detail: `memory-bank/exercise-descriptions-todo.md`.
00000. **Split Times (S440):** Chris asks → I import (script above). Optional: MetCon erg start order per athlete if Chris provides it.
000. **Historical benchmark scores (S437):** Chris dictates → `scripts/insert-benchmark-results.ts`. Cindy so far (28 rows). S436 log back-fill offered, optional.
00. **Wellpass re-sync — ✅ checked S452:** `scripts/compare-wellpass-excel.ts` = 0 differences, W1–W52. Anna Mavrommatis-Karaaslan not blocked; Anna Krautwald = member **"Anna Kr"** in the app (Chris) — linked to her Wellpass, not blocked, W51 = 3. **Torben's self-booking on Gloria's card: Chris says OK (S449)** — closed.
1. **Whiteboard — entered from the phone through 28.12 (53.1).** Next boards when Chris uploads. At Mac session start: `git pull` + branch housekeeping (claude-rules).
1a. **Foundations clearance — live (S430), kids <16 exempt + kids-only booking (S431).** Check with Chris: works for Magdalena? Bianca to unclear? Booking Rules tick-boxes right? (Lena Rothe left the gym — restored as blocked, S432.)
1b. **Release-window 10-card block (S431)** — first live run Sunday 8.11 15:00; ask Chris if anyone hit it. Optional: align the two older refused messages ("schreib uns") to "sprich mit Chris oder Mimi".
2. **S425 checks still open (Chris):** pages faster after fra1? (not sure yet) · Planner Benchmarks panel numbers (he'll check). Everything else from S424/S425 confirmed (S426).
3. **Planner false flags — ✅ COMPLETE (S426–S428).** Section F both batches, defaults removed, D&D left alone (Chris). Detail: `memory-bank/planner-false-flags-todo.md`.
4. **Planner flags audit — RECURRING every 3 months (Chris, S428). Next due: end of Jan 2027** (then end Apr, Jul, Oct). Two commands, both with `--exclude "turnen|diapers" --since 2026-10-30` (then the date of the last audit): `npx tsx scripts/audit-movement-false-flags.ts` (false credits) and the same with `--uncounted` (programmed lines that count as nothing). **Plus workout-name audit (S429):** `npx tsx scripts/audit-workout-names.ts --since <last audit>` — names must mention every movement in Skill/Gymnastics/Strength/Oly/WOD/Finisher/Accessory (short forms fine; "MetCon" = Row/Ski/Airbike choice; benchmark names like Murph/Nancy exempt). Fix with `scripts/rename-workouts.ts renames/<file>.json`. **Plus RM-testing audit (S432):** `npx tsx scripts/audit-rm-testing-names.ts --since <last audit>` — any workout with an `rm_test` lift must have "Testing" in its name (Format A, e.g. "BP Testing 5RM, OHP, …"); the text-only list is review-only (S432: all 3 said "NOT a 5RM"). Also check library names for stray spaces (S428 found 3 — "Supine Pigeon Piriformis " never matched). Fix text to library names / add library entries, numbered list → Chris OKs → `scripts/rewrite-workout-lines.ts`. Remind Chris at session start when due. Last done: S426–S428 (Oct 2026).
5. **Sunday Wellpass sync (weekly, Chris):** `/coach/members` → Wellpass → Sync from Excel before sessions go live. Skim `blocks_applied`/`blocks_cleared`.
6. **Optional, only if Chris asks:** delete the 5 "(ex)" Split Times scores · X-on-grouped-exercise warning · tidy Box Jump + Squat Box Jump (no group) · confirm/undo guard for copy-over of a published single-session WOD · deeper pale palette picks (`#C2DFFF`,`#F4CDE0`,`#E8F86D`).
7. **S410 optional follow-ups:** (a) `notification_log` held only 4 of 12 bookings for a deleted session — understand before trusting it for recovery. (b) Unpublishing still clears `publish_sections` (deliberate). (c) Chip noise from naming variants ("Pull-up"/"Pull-ups"/"Pull-up Strict") — fix names, not code.
8. **Paper-card sync remainders (~12 holders)** — parked pending parent contact. `npx tsx scripts/list-ten-card-no-purchase-date.ts`. Frida Engels has a duplicate row from a parent-kid mix-up.
9. **Retroactive 10-card bookings for 8 athletes (S336 carry)** — `npx tsx scripts/probe-unbooked-whiteboard-athletes.ts` for the list; book via Session Management, check the chip (⚠ = mismatch → TenCardModal → Recalc → Save).
10. **Old prod checks never confirmed:** S372 Logbook multi-scale (20.02.26 17:15 "Tabata This" shows 3 scales + loads) · S371 athlete Benchmarks leaderboard (Best + Last, default Last) · S341 Planner `[ All | RM Testing only ]` · S338 AKBS Deadlift "WOD Pt.3" (Chris 47/20 above Madeleine 48/12). Ask Chris once whether to check or drop.
11. **Next-intl i18n (DE/EN)** — for commercialization; ~1 day. Stop adding inline German until then. Memory: `project_commercialization_and_i18n.md`.
12. **SPF/DKIM/DMARC + reset-flow test (S297)** — Resend → Domains should be all ✅, then test reset end to end.
13. **Mac Chrome hang** — only if Chris raises it (capture script above).
14. **Low-priority code backlog:** score-entry API ignores `members.status` (S289) · test-push endpoint doesn't clean 410s (S292) · `fetchWODs` error logging shows `{}` (S322) · anon-key diagnostic scripts (S323) · re-tune booking countdown (amber 2h / red 30m) and Statistics chip dimming (10%/30%) if anyone complains.

---


## 💰 Business Model (Session 270)

- **Free:** All active members can book classes (no payment required)
- **10-Card:** €150 for 10 gym sessions (drop-in alternative, separate from app)
- **Athlete App — Forge:** €8/mo or €80/yr (logbook, records, leaderboards, achievements)
- **Athlete App — Wellpass:** €10/mo or €100/yr (same features, for Wellpass members)

---

## 🗂️ Resources

- **Detailed history:** `project-history/` folder
- **Gotchas & patterns:** `memory-bank/lessons-learned.md`
- **Workflow rules:** `memory-bank/workflow-protocols.md`
- **Tech details:** `memory-bank/techContext.md`
- **Code patterns:** `memory-bank/systemPatterns.md`
- **Deployment plan:** `Chris Notes/Deployment/deployment-plan.md`
- **Orphan diagnostics:** `Chris Notes/Database & Supabase/supabase-orphan-check-queries.md`
