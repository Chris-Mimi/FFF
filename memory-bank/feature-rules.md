# Feature Rules — how each part of the app behaves, and its landmines

**Read the matching section BEFORE working on that feature.** Not a session-start read: grep the heading, then read that part only. Moved out of `activeContext.md` in S453 (full old text: `git show 14ffff9:memory-bank/activeContext.md`). (Sxxx) = session it comes from → detail in `project-history/`.

**Sections:** Bookings & access · Trials, names & families · 10-cards & payments · Wellpass & contracts · Whiteboard & scores · Leaderboards & lifts · Workouts, names & calendar · Benchmarks · Exercises, Planner & Movement Info · Split Times · Schedule page & speed · Notifications · Member facts · Data model

---

## Bookings & access

- **Booking create runs on the booker's own login (S447):** in `/api/bookings/create`, any read of ANOTHER adult's `members` row must use the service role, or it silently comes back empty.
- **Coach bookings bypass** the athlete rules (they don't use `/api/bookings/create`).
- **Foundations clearance (S430):** no `foundations_clearances` row = Foundations athlete → can only book types with "Foundations" in the name + `workout_titles.open_to_foundations` (Booking Rules tick-boxes). New members (drop-ins too) start as Foundations. Members chip: Foundations n/20 (Foundations classes) · N other.
- **Kids (S431):** under 16 by DOB (`isKidAge`, `lib/bookingRules.ts`) book kids classes only — 403 in the route + lock on `/member/book`. Kids never need Foundations clearance (`getClearedMemberIds` counts them cleared, no chip). 16–17 = adult rules. `isMinor` (<18) is separate: lets a teen with own login book kids classes.
- **Open Gym (S443):** matched by `isOpenGymType`. Self-book only if Member OR active Athlete App OR Wellpass not `wellpass_booking_restricted` (`meetsOpenGymCriteria`); Foundations only with an `open_gym_allowances` row ("Allow Open Gym" on the member card, dropped when cleared). The Booking Rules tick-box doesn't apply. 10-card holders excluded on purpose. Refusal text never names Wellpass. List: `npx tsx scripts/list-open-gym-refused.ts`.
- **Parked athletes can't self-book (S443):** German "melde dich bei Chris oder Mimi" + coach push "Parked athlete tried to book".
- **Capacity 0 = unlimited (S433):** switching to unlimited promotes the whole waitlist (`hooks/coach/useSessionEditing.ts`). Any `capacity − x` maths needs the 0 branch.
- **Per-day maps:** `morning_lock_time_by_day` (key = getDay of the LOCK EVENING), `workout_reveal_minutes_by_day` (key = getDay of the CLASS day). **New `booking_rules` columns: SQL first, then push** — a missing column silently falls back to defaults (morning lock OFF).
- **Release day:** read `next_week_release_time` (Chris's setting = 15:00; code default 14:00) — never quote the default.
- **Parallel classes at an identical time (S443):** copy/paste onto that day deletes one session + its bookings → always offset the times.
- **Deleting a session notifies nobody (S410; Chris: leave as is).** With athletes booked use Cancel Session: it notifies AND refunds 10-cards.
- **Add Member Manually (S433):** Adults / Kids tabs (kid = <16; kids/turnen classes open on Kids); parked + Guardian Only hidden.

## Trials, names & families

- **Trial panel (S444):** green = active booking with `linked_trial_name` on that session, not a name match.
- **Link to member (S441)** moves the trial's scores on that workout to the member (collisions stay + reported in the toast). Results modal hides linked trials (`bookings.linked_trial_name` or `members.whiteboard_name`); Link list hides under-16s outside kids/turnen classes. **Moved scores get no Lifts/Benchmark entries until the class is re-saved in Enter Scores.** Repair: `scripts/move-linked-trial-scores.ts`.
- **Unique names (S444):** `isMemberNameTaken` (`lib/memberNames.ts`; name + display_name, trimmed, case-insensitive; unchanged name passes) → `/api/members/name-check`. Checked in register (409), family add/edit, Profile tab, coach trial entry (trial = member name → refused; = earlier trial → "same person?").
- **One kid = one profile under one parent** (Chris: no two-parent code). Kids' first session is always free.
- **Family surnames (S432):** child saved with a first name only on `/member/book` gets the parent's surname (last word + particles). Bulk: `scripts/rename-family-members.ts`.
- **Guardian Only = doesn't train (S438).** Training parents get the derived Parent chip. "Guardian +" button rejected.
- **Member notes (S438):** the Members fetch selects `coach_member_notes.note` on every tab — if that column goes missing, park/block reasons blank too (error is logged). Writes go through `/api/members/status-reason` (`field: 'note'`).
- **Reject (S432)** hard-deletes member + login, so it refuses anyone with bookings (any status) or scores → use Block. Recovery: `scripts/probe-backup-member.ts`, `scripts/restore-rejected-member-history.ts`.

## 10-cards & payments

- **Full card in the release window (S431):** release time to midnight on release day, card with `remaining − open waitlist ≤ 0` → 402 "buy a card or talk to Chris or Mimi". One-over allowance applies the rest of the week.
- **Messages (S431):** "Weitere Buchungen sind erst mit einer neuen 10er-Karte möglich." belongs on the LAST-session message; the over-1 message = buy a card or talk to Chris or Mimi. ("schreib uns" wording aligned in S436, `5331f61`.)
- **Kids 10-Card (S435):** `create-checkout` picks 10card / 10card_kids server-side (household card's `buyProduct`, else holder `isMinor`). Payment tab offers the Kids card FOR each own child <18 (`memberId` = child). Webhook notes say "Bought in app — …". The Book-page buy link only appears inside a full/expired/≤2-left warning → a child's first card can only be bought on the Payment tab.
- **Football sessions (E Jugend, Thursday 17:25/17:35) never count on 10-cards (Chris, S455).** They are only his record of the drills; names on them need no bookings. `probe-unbooked-whiteboard-athletes.ts` still lists them — ignore those hits.
- **"Share a card…"** lists paper-card holders too (no purchase date).
- **`ten_card_purchase_date` can be null (S411, 19 of 75 holders)** — new code touching card windows must handle it. The chip falls back to "today onwards".
- **−1/10 after a renewal (S416):** old card filled by future bookings → negative offset; an in-time cancel shows −1. Numbers right, display odd. Tidy offered, not asked for.
- **Jan Huelbig-type block:** Stripe's own risk filter refused an in-app purchase. If it repeats → cash/transfer + **Close & Issue New**.
- **Local `STRIPE_SECRET_KEY` is a TEST key** — no live lookups from scripts; ask Chris for the amount/ID from the Stripe dashboard.
- **Prices:** see Business Model in `activeContext.md`.

## Wellpass & contracts

- **Sync (S435):** `/api/coach/wellpass/import` refuses the whole file if any week isn't Mon–Sun. Zero-fill OVERWRITES. Counts are keyed by tab number (`Wk NN`); E1/F1 dates are only labels. Tab-number-vs-date check offered, not built.
- **Check:** `npx tsx scripts/compare-wellpass-excel.ts "<Chris's xlsm>"` (path in the script header) → expect 0 differences.
- **Manual links: no button (Chris)** — I add them in the DB and tell him.
- **Contract types (S447)** live in `gym_contract_types` (Admin → Memberships → Contract types: add, rename, delete if unused; length fixed after adding). `gym_memberships.contract_type` is a foreign key — no hard-coded list.

## Whiteboard & scores

**Full procedure: `memory-bank/whiteboard-score-entry-protocol.md`.** Extra points:
- **WRITE FIRST, REPORT AFTER** on ambiguous board data; short numbered list of what was uncertain. Switching a scoring field ON is mine to do — say so. Destructive still needs asking.
- **Tools:** `scripts/whiteboard-preflight.ts <date> [time] [--photos] [--full]` → `scripts/enter-whiteboard-scores.ts <board.json> [--commit]`. Never a bespoke per-board script. The writer also writes `benchmark_results`, like the save route. Times with tenths stored as written.
- Covered by the protocol: coverage sweep, dash rule ("—" = modified + "Did not score"), `"book": true`, Endurance `Nx` = N × 10m, crossed 7s. **`!` next to a load = modified flag (S442).** Board "Reps" totals are converted to rounds + reps (S429).
- Photo labels can be swapped, and one photo can hold two sessions — open the photos before saying "no photo".
- A coach on the board in another class's block trained there, even if booked elsewhere.
- An improved repeat score overwrites the original row — no second row.
- Digits: count strokes, not closures — Chris's 8 can have an unjoined bottom loop.
- **Phone (S430):** Chris can run the protocol from a cloud session (environment "Forge Whiteboard", guide `Chris Notes/Workflow & Git/whiteboard-from-phone-setup.md`); phone sessions push straight to main.
- **"Workout lost" = check the session's time first (S441):** the workout window's header time box saves onto the ORIGINAL (`weekly_sessions.time` + `wods.publish_time` + `wods.class_times`). Re-publish fixes Google Calendar.
- **Scaling 4: not built** (S433) — only if Chris asks again (touches DB, modal, save route, leaderboard, logbook, writer).

## Leaderboards & lifts

- **Partial `track` columns silently demote athletes (S411):** `leaderboard-utils.ts` compares track before scaling and treats a missing track as `4`. Unmarked on a board that marks any `Trk2` = Track 1 → fill the blanks. `scoring_fields.track` gates the modal, not the save route.
- **Parity check has 1 expected flag:** Martina Fenster 20.10 FS 5RM 35 kg (half squat, `modified`, no Lifts entry on purpose). Anything else is new.
- **Changing a lift on a scored section never removes the old Lifts entries** — clean up by hand. Don't recreate Lifts entries for paused bench or Weekend WOD #26.14 Pendlay.

## Workouts, names & calendar

- **New-workout template (S433):** Warm-up, Skill, Strength, WOD movements, Final prep/Info, WOD, Cool Down — in both `generate-weekly/route.ts` and `useWorkoutModal.ts` (keep in sync).
- **Names must mention every movement (S429)** in Skill/Gymnastics/Strength/Oly/WOD/Finisher/Accessory — short forms fine (BJ, GHDSU, H2H, "M-up Drills"). "MetCon" = Row/Ski/Airbike choice; benchmark names (Murph, Nancy, DT, Fran…) exempt.
- **Testing names = Format A:** `<Lift> Testing <n>RM, …` — RM in capitals joined to the number, "3RM & 1RM", nothing between Testing and RM; tags after the RM: `#26.1 (Strength Builder)`. Speed tests: "C2 Rower 1km Speed Test". Any `rm_test` lift ⇒ "Testing" in the name. **Tested lift always in full (S432):** Bench Press, Overhead Squat, Bent Over Row, Romanian Deadlift, Clean & Jerk, Barbell Good Morning, Push Press; only Strict OHP short. "Weekend WOD #26.12 Strict OHP Testing 5RM" stays as is (Chris).
- **Renaming:** `scripts/rename-workouts.ts renames/<file>.json` (dry run, `--commit`; `dates` for generic names, `anyType` for kids) updates the app only → then `scripts/sync-calendar-titles.ts renames/<file>.json [--commit]` for Google Calendar titles (no re-publish).
- **3-monthly audit commands** (use the date of the last audit for `--since`):
  1. `npx tsx scripts/audit-movement-false-flags.ts --exclude "turnen|diapers" --since <date>` (false credits)
  2. the same with `--uncounted` (programmed lines that count as nothing)
  3. `npx tsx scripts/audit-workout-names.ts --since <date>`
  4. `npx tsx scripts/audit-rm-testing-names.ts --since <date>` (`--list` shows all; the text-only list is review-only)
  5. Library names with stray spaces (S428 found 3).
  Then: numbered list → Chris OKs → `scripts/rewrite-workout-lines.ts` / `rename-workouts.ts`.

## Benchmarks

- **Each workout holds its own copy of a benchmark in `wods.sections` (S451)** → changing a benchmark means changing its copies too. Ticked scaling options are fine; Double DB Hang Snatch in Xmas #3 is ticked on purpose.
- **Any screen showing a benchmark (S450):** description first, `exercises[]` only when there is no description — keep PublishModal, CalendarGrid, WODSectionComponent and AthletePageWorkoutsTab the same. **Exception: Movement Info** — exercise list first, text only when there is no list (S451).
- **`benchmark.exercises[]` holds codes (S451)** (`exercises.name`, "db-thruster"); Workouts matches display names → pass `buildCodeToDisplayName()` to `extractMovementsFromWod` / `extractMovements` in any new caller that looks up by display name. The Planner matches both.
- **Historical scores (S437):** Chris dictates → `npx tsx scripts/insert-benchmark-results.ts <batch.json>` (format in the header). Scalings in movement order (Cindy: Pull-up, Push-up, Air Squat), none written = all Rx, bare number = full rounds — enter, don't ask. AMRAP only; check the stored format before extending to For Time / Load.

## Exercises, Planner & Movement Info

- **Groups are edited ONLY in the Planner (S452)** (`movement_patterns` + `movement_pattern_exercises`); `usePlannerGroups` in `lib/exercise-storage.ts` reads them for Workouts → Custom Movements. On/off is per browser (localStorage `coach_active_planner_groups`). Pre-Workout + Games & Team Challenges are hidden **by name** (`HIDDEN_PLANNER_GROUPS`) → renaming one makes it appear. `coach_tracked_exercises` only holds singly tracked movements.
- **`exercise_groups` table is unused but kept** (12 old groups) — don't delete without asking.
- **New library exercise → also put it in a Planner group**, otherwise it is missing from both the Planner and Workouts.
- **Planner counts library names only (S428)** — no generic-word translations. Texts must say "KB Swing American", "Jump Rope Double-Unders (DUs)", "Lunge Walking". Movement not counted? Check the text spelling + the library name (incl. stray spaces) first. More: claude-rules "Planner movement detection".
- Shorthand is fine if the library name is elsewhere in the same WOD. Show Planner old-vs-new diff before writing. Write dates as "9 Feb", not "09.02".
- **Popover evidence (S434):** `extractMovementsFromWod(..., evidence?)` / `extractMovementsFromText(..., evidence?, label?)` record the source (lift 3 > bullet/number line 2 > sentence 1). Stray bare names ("Lunge & Snatch") → fix the text with `rewrite-workout-lines.ts`, never rename the library. `fetchPublishedWorkouts` carries `weekly_sessions.time`; `lastUniqueWorkouts` returns `times[]`.
- **Movement Info (S433):** `utils/section-video-matcher.ts` boundaries include `()[].!?+&`, every occurrence checked, all-bracket lines matched. Known miss: a movement in brackets at the end of a line, "Handstand Hold (Sc: Wall Walk)" (S451, left alone: the obvious fix could bring wrong names back).
- **`\b` in a search pattern breaks on a non-word first char** (`#`, `(`, umlauts) — use `utils/search-pattern.ts`.
- **Exercise rename:** `scripts/rename-exercise.ts "<old>" "<new>" [--also "<alias>"] [--commit]` (refuses unless the Planner diff is exactly the swap).
- **Naming (S149):** "Lunge Walking" (not "Walking Lunge") · "Jump Rope Double-Unders (DUs)" · KB Swing default = American (AKBS) · generic "Row" in benchmarks = C2 Rower.
- **New exercise = always with a description (Chris, S455)**, in the style file below, plus category, equipment and body parts.
- **Descriptions (complete S449):** `npx tsx scripts/exercise-descriptions.ts remaining` shows only Catalyst warm-up + Team: Zipline (on purpose). An edit window opened before a save can write old text back. Review file `Chris Notes/Forge app documentation/Exercise descriptions review.md` is a snapshot → "refresh" = `npx tsx scripts/export-exercise-descriptions-review.ts`. Style: `memory-bank/exercise-descriptions-todo.md`.
- **Workout search cap 2000 (S349):** `useCoachData.ts:searchWODs`; `[search-limit-tripwire]` warns at 90% → pick an option in `memory-bank/database-and-growth.md`.

## Exercise videos (own clips)

- **🚫 HARD RULE: never lose a replaced link (Chris, S456).** Applies to EVERY own clip, showcase or security-cam. BEFORE overwriting `exercises.video_url`, write the old link (title + channel, with its start time) into the "External Tutorial clips" column of `Chris Notes/AA frequently used files/Showcase videos with timestamps.md`. Why: Chris curated them for years, and many are tutorials while his own clips are only demos. That file lists both collections: Part A showcase, Part B security-cam; every new clip goes in.
- **Layout of that list (Chris, S456):** Part A = videos by YouTube posting date, oldest first (`publishDate` in the watch page HTML), no video numbers. Rows inside a video in library order = category order of the Exercises tab (`EXERCISE_CATEGORY_ORDER` in `ExercisesTab.tsx`), then A–Z. Columns: name in the app | own link + `[m:ss]` behind it | External Tutorial clips (= the replaced video; renamed by Chris, S457). Part B = grouped under the library categories, same columns. **Another name used in the video** goes into the exercise's description in the app as first line `AKA: …`, not into the list; a version (scaled, static, Rx) goes in brackets behind the name in the list.
- **Coloured page:** the `.md` is the source, Chris reads the `.html` next to it (own links teal, times orange, other channels purple). After EVERY change to the `.md` run `node scripts/build-video-list-page.mjs`; never edit the `.html` by hand.
- **Refs page → "My Videos" (S456):** the same script also writes `lib/coach/own-videos.json`, served coach-only by `/api/coach/own-videos` and loaded only when the section is opened (`components/coach/OwnVideosSection.tsx`). Read-only on purpose. New videos show there only after commit + push. Search box only if Chris finds the scrolling annoying.
- **The channel (S457):** `/opt/homebrew/bin/python3 -I scripts/video-clips/list_channel.py @TheForgeFunctionalFitness` lists every public video and Short (not Private, Unlisted or drafts). I can't watch the videos: a description for a new exercise is a guess from the name, so show it to Chris for correction. He names the movement, I don't.
- **Helper scripts (S456), run from the project folder:** `scripts/video-clips/` → `titles.mjs <id>…` · `dates.mjs <id>…` (posting date) · `match.mjs "<regex>" [--text]` (read-only lookup) · `link-empty.mjs "slug=url"…` (refuses if a video exists) · `replace.mjs file.json` (refuses if the old link isn't in the list) · `create-many.mjs file.json` (exercise + Planner group).
- **Two separate collections, never mix them (Chris, S456):** 1) **Showcase videos** = Canon 5D Mk III, produced, graphics + music, public, Chris is proud of them. One video holds many exercises, linked by start time only (running on into the next exercise is fine, no stop time). List: `Chris Notes/AA frequently used files/Showcase videos with timestamps.md`; add every new one there. Never replace a showcase link with a security-cam clip. Chris sends link + start times: exercise without a video → link it straight away and report; replacing an existing video or creating an exercise he didn't ask for → his OK first (S456). New exercises also go into their Planner group. 2) **Security-cam clips** = low quality reminders, muted, Unlisted, one exercise each. The points below are about these. The 4 older Swiss Ball videos on the channel (Hamstring Curl, OHS with side lean, Decline Push-up, Balance Roll) also count as security-cam, not showcase (Chris, S456).
- **Goal (S455):** Chris replaces the videos that can't play in the app (tick list `Chris Notes/AA frequently used files/Exercise videos to replace.md`; live list `npx tsx scripts/list-unplayable-videos.ts`), later ALL YouTube links (336), with clips from the own channel. Low picture quality is accepted, others in the picture are fine: don't raise either, no tighter zoom.
- **Per batch:** 1) Chris edits in DaVinci Resolve (project "Security cam YT clips") and lists the exercises left to right in chat, shorthand OK. 2) I match them to app names and export one muted file each: `scripts/video-clips/export_clips.py` → `~/Movies/Forge Security Cam clips Low qual`. 3) Chris uploads to YouTube Studio as **Unlisted** + playlist `PLZHGN5dPOiKQ`. 4) `/opt/homebrew/bin/python3 -I scripts/video-clips/read_playlist.py PLZHGN5dPOiKQ` gives the links. 5) `npm run backup`, show old vs new, write `exercises.video_url` only after Chris's OK, put the old links in the "External Tutorial clips" column (hard rule above) BEFORE writing, tick the list.
- **"N unavailable videos are hidden"** = the clips themselves are still Private/Draft (the playlist has its own setting).
- "261208 Warm up Mimi" in the playlist belongs to Spiderman Lunge, leave it.
- Shorts links open in an upright window (`VideoInfo.isPortrait`); start times `t=90`, `2m`, `1h2m3s` all work.

## Split Times

- **Chris asks ("add the X scores to Split Times"), I run it (S440):** `scripts/import-split-times-from-workouts.ts split-times/<file>.json [--commit]` (config format in the header; dry run first; re-run safe).
- **Calorie tasks:** `pacing_tasks.score_type='calories'`, `pacing_scores.calories` — most is best, no time-cap helper, scores from photos go in the config's `manual` list.
- Stats + time cap from Rx only, cap built on the fastest, members only (5 "(ex)" legacy rows until Chris deletes them).
- Erg start order: if Chris says who started where → update `round_phase` (tick-box bulk edit exists; per-athlete shortcut offered, not asked for).

## Schedule page & speed

- **`/stundenplan`** (`app/stundenplan/page.tsx`): only that path is framable (`next.config.ts` CSP frame-ancestors: website + `*.squarespace.com`). Side-by-side offset classes (≤10 min apart) merge into the quarter-hour one.
- **No fake attendance numbers (S425, declined: UWG misleading advertising).** Badge only when true (≥70% "Nur noch wenige Plätze", full "Ausgebucht – Warteliste").
- **Slow page:** functions run in fra1 (`9e08abb`) → count its browser-direct Supabase queries.

## Notifications

- **`notification_log` is incomplete as a booking record (S410):** only 4 of 12 bookings of a deleted session left a trace, unexplained — don't rely on it for recovery without saying so.
- **Password-reset email (S454):** the text lives in Supabase (Authentication → Emails → Reset password), not in the repo. Its link = `https://app.the-forge-functional-fitness.de/auth/reset?token_hash={{ .TokenHash }}` → `app/auth/reset/page.tsx` redeems the token only on click (scanner-safe, any device) → `/reset-password`. Never delete or move that page without changing the template first.
- **Test endpoint doesn't clean up 410s (S292):** `app/api/notifications/test/route.ts` bypasses `sendToSubscription`. Production flows do. Low priority.
- **Mac push (S292):** pushes don't arrive while Chrome is half-dead (`chrome://gcm-internals/` = "Connecting"). System issue, not Forge; Android unaffected.
- Not translated yet: `components/ui/NotificationPrompt.tsx` preference labels + non-10-card booking messages.
- Booking removal toast says "notified by push — only if switched on".

## Member facts

- **Anna Krautwald = "Anna Kr"** in the app — search by that. Linked to her Wellpass.
- **Ferdi Karaaslan:** own Wellpass only; link to Anna's removed.
- **Torben Stoffer:** active, shares Gloria's 10-card. The question about his old Wellpass link is on hold (Chris).
- **Michael Weber:** on Marion's Wellpass. When he returns to the 10-card: switch Pay with back + enter the purchase date.
- **Linda Berraho** = parent account formerly "Salma Berraho". Johnny Herbst → Katharina; Samuel Stoffer → Gloria.
- **Lena Rothe:** left; restored as blocked, no login.
- **Frida Engels:** S432 renames done: child → "Frida Engels", parent → "Evghenia Pascal". Open: parent account "Engels Frida" (d.haslauer@web.de, holds the 10-card) needs her real name; child's DOB 24.09.2026 is wrong. Waiting on the mother — don't chase. She also has a duplicate row from a parent-kid mix-up.
- **Kalea** (Jessica Schmid's niece, "other"): no surname change.
- **Uncertain board entries, only if Chris raises them:** S424: Mimi 23.10 GHD 66, Carmine 21.10 Row 25 cals, Lena FS 5RM 47.5 > Feb 1RM 45, Anja booked 21.10 18:30 by guess. S429 (44.3): Dinny/Thomas G "! Sc1" → modified "WB Shot + Lunge Sc1"; Aline 30.10 "8kg SB" (slamball?) unflagged; Stefan G booked into 30.10 09:00.

---

## Data model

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
