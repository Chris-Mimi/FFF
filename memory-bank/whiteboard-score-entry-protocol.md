# Whiteboard Score-Entry Protocol

**Cue phrase:** Chris says *"run the whiteboard protocol for [photo name / session]"* → follow these steps. Born from S386 (Week-7 OHP/PP recovery from photo "2026 Week 7.1").

**Purpose:** turn a photographed gym whiteboard into stored scores, replicating exactly what happens when Chris types a score into the **coach results modal**.

**Phone / cloud sessions (S430):** Chris may run this from the Claude app with the Mac off. Setup: `Chris Notes/Workflow & Git/whiteboard-from-phone-setup.md`. There, `.env.local` doesn't exist; the database credentials come from the environment's variables, and the scripts work as normal. Download photos to the session scratchpad, never into the repo. At the end, commit **only** the board JSON (+ any doc notes), `git pull --rebase origin main`, then **push straight to main** (Chris, S430). If main is refused, push the session's `claude/…` branch instead and say so; the next Mac session merges it. **Never commit `package-lock.json`.** If the session ends without a push, the DB writes still stand; list them in the reply so the record can be rebuilt.

## ⭐ The mental model (don't get this backwards — S386 mistake)
The **coach results modal (score-entry) is the single entry point.** One score saved there fans out automatically to everything:
- `wod_section_results` (WSR) → **coach results modal** AND the **athlete leaderboard**
- `lift_records` → the **athlete Lifts/Records** view

So when replicating it by script, **always write BOTH tables together, as one unit.** WSR is the primary target (it's what the coach modal reads); `lift_records` is its paired write. Never do one without the other, and never treat WSR as an afterthought (in S386 I wrote lift_records + leaderboard first and had to be reminded about the coach modal — wrong order, wrong framing).

---

## Definitive name map
`Chris Notes/Forge app documentation/Athletes booking list.md` — the source of truth for **whiteboard alias → registered athlete**. Format `Alias1, Alias2 - Full Name`, split into KIDS / ADULTS. Match every whiteboard name through this list. If a name isn't there, ASK Chris (new athlete / kid / parent-only / one-off drop-in / unregistered whiteboard-only) — don't guess.

## Board shorthand legend (Chris-confirmed, S394 — note these, don't re-ask)
- **Strict Pull-up band colours → scaling:** Rx = strict (no band), **P/Bk/R = Sc1**, **G (Green) = Sc2**, **B (Blue, strongest band) = Sc3**. `B+G` (two bands) = Sc3.
- **"ok" written in a timed Hold column = held the full cap** (e.g. 3:00), not blank. Record the cap time.
- **"ok" / "AB" used as a whole column (not a hold) can mean the Track:** `ok = Track 1`, `AB = Track 2`. Confirm which meaning per board — a Hold column's "ok" = full time; a Run/Track column's ok/AB = track number.
- **A dash (`—`) in a score cell = flag it** (Chris, S424 — general rule): set `"modified": true` + `"modified_note": "Did not score"` on that row (the red `!` on the leaderboard). Write whatever else the row has (cals, scaling); leave the dashed value blank. One flag per section row, even if several cells in it are dashed.
- **`OG` next to a booking in the preflight = Open Gym** (Chris, S431). That athlete trained on their own, not the class WOD, so they're not expected on the board. Don't write a row and don't flag them as missing.
- **`!` next to a load (often with "depth" under it) = flag it** (Chris, S442/W51.1). Set `"modified": true` + a `modified_note` from what's written (e.g. "Limited depth"). The real reason (knee injury, heels raised…) isn't on the board, so list these rows in the report and Chris edits the note. I first wrote them unflagged and he had to fix 3 rows by hand.
- **`MC` = Mountain Climbers** (Chris, S433) — a substitute movement; record as `modified` + note, not as the station's unit.
- **DNF** = no valid finish time (write per the section's DNF convention, not a fake time).
- **Track: an unmarked athlete on a board that marks ANY "Trk2" is Track 1** (Chris-confirmed,
  S411). He only writes the exception. **Fill the blanks in as Track 1 — never leave them null.**
  `leaderboard-utils.ts` compares track *before* scaling and treats a missing track as `4`, so a
  half-filled column silently ranks the unmarked athletes below everyone marked, for no reason
  they earned. Either the whole session has tracks or none of it does.
- **The Track field must be switched ON in the section** (`scoring_fields.track`) or the 1/2/3
  buttons don't render in the coach modal — but the save route never strips `track`, so a
  script-written value lands in the DB and *still* skews the leaderboard while being invisible
  to the coach. Enable it whenever a board carries track marks (S411).

- **Board order within each class = girls first, then boys** (Chris, S415). A class boundary is where
  the boys end and the next girls start — that's how to place an unbooked name. S415: "Chris" sat
  below Steven (a boy) and above Jana (a girl) → he's the last boy of 17:15, not in 18:30 (I guessed
  18:30 and had to move him). Bookings are still the tiebreaker for booked names.
- **Snatch/lift "total" scores (S415):** `6x15 6x 7x 7x 8x` = 6 reps @ 15kg, then reps at the same
  weight until a new weight is written. Score = Σ reps × weight, stored in `weight_result`.
- **`TC-50` in a Time column = time cap, 50 reps short** (S415). A bare `-90` means the same.
  Store as **no `time_result` + `reps_result` = total reps − N** — the `time_with_cap` leaderboard
  ranks finishers by time, then cap-hitters by reps. `DNF 20/50 Burpee` = `dnf: true` + reps done.
- **"Raised" next to a lift load = bar raised off the floor (mobility)** (S418 — I misread it as "Paused"). Score + `modified_note`, and it STILL gets a Lifts entry. Not the paused-bench case.
- **Improved scores are overwritten in place (S418).** If an athlete repeats the workout later in the week, Chris/Mimi change the numbers on their original row — no second row. So a booked athlete missing from a later block may be inside an earlier one.
- **Benchmark / Forge Benchmark sections (S425):** the writer also writes `benchmark_results` (athlete Benchmarks / Forge Benchmarks / Records), as the save route does. Times with tenths (`9:54.1`) are stored as written — the leaderboard parses them.
- **Endurance boards: `Nx` on sled push / tyre pull = N lanes × 10m** (S413). "11.5x" = 115m. Convert before summing a "reps + metres" total.

## Canonical lift names (whiteboard shorthand → `lift_records.lift_name` / section `lifts[].name`)
- OHP → `Strict Overhead Shoulder Press`
- PP → `Push Press`
- BS → `Back Squat`, FS → `Front Squat`, OHS → `Overhead Squat`, DL → `Deadlift`
- Confirm any unfamiliar shorthand against existing `lift_records.lift_name` values before writing.

---

## Steps

0. **Coverage sweep first (S413).** Before reading any photo, run the preflight for **every day of the ISO week** and list each session with bookings whose published scored section has `rows:0`. Compare that list against the photos, and tell Chris up front which sessions have no board ("20.9 10:00+11:00 unscored — photo missing?"). Working photo-by-photo only covers what's been uploaded, so a missing board goes unnoticed.
   **Leave out of the sweep** (almost never have a board): **kids classes** and **Diapers & Dumbbells**. **Thursday is the gym's day off.** A Thursday session is a member-led Endurance workout that other members can join. It's not coached, and she tells the others the workout. It's sometimes scored but mostly not, so a Thursday session with `rows:0` (or no WOD attached) is normal. Don't flag it.

1. **Get the image.** Stored in `whiteboard_photos`; `photo_url` is public — `curl` then Read it. One photo can cover several sessions.
   - **Label convention is 100% consistent: `YYYY Week WW.N`** (e.g. `2026 Week 25.1`, `2026 Week 25.2`) — year + ISO week number + photo index within that week. So to pull a week's boards: `photo_label ILIKE '2026 Week 25.%'` (or `workout_week = '2026-W25'`). Chris can just give the label or the session date.
   - Fallback: Chris gives a file path (ask for it — don't search his disk).

2. **Transcribe to a verification table** — Athlete · Lift · Type (3RM/1RM/5RM…) · Value. Flag any uncertain cell with ⚠️. **Never write blind.**
   **Accuracy measures (the S386 lesson — a plausible wrong digit slipped through: read 45, was 40):**
   - **Two independent read passes.** Read the board, then re-read each numeric column a second time WITHOUT looking at the first answer; flag every cell where the two passes disagree. This is the main defence against a confident single misread.
   - **Zoom per cell.** For the values actually written, read a cropped/zoomed region of each number, not the whole-board image — digit accuracy is much higher.
   - **Flag confusable tails.** Any last digit that could be 0-or-5 gets a ⚠️ even when I think I know it — these are the silent failures.
   - **Chris's `7` is ALWAYS crossed (European crossbar).** An angular top-stroke digit *without* a crossbar is a **`1`**, not a 7 (S396: read Leah "6+1" as "6+7", AnneS "7+1" as "7+7" — the leading 7s had crossbars, the trailing 1s did not). **Never list a 1-vs-7 as uncertain in the report** (S423, Chris: "there's no reason to mistake a 1 for a 7") — no crossbar = 1, decide and move on.
     **Repeat offence (W53.1, 30.12):** read Chris's "61" as "67" on a small, low-res board photo. On a blurry or tiny digit, zoom the cell and look for the crossbar *before* deciding; if you can't see a crossbar, it is a `1`. Never default to 7.
   - **Cross-check vs history.** Compare each registered athlete's new lift to their existing `lift_records` range; flag anything out of range. (Note: the 1RM ≥ 3RM check is necessary but NOT sufficient — 45 ≥ 37.5 looked valid.)
   - Ask Chris to verify the ⚠️ cells **against the photo**, not just by reading my table (a plausible number rubber-stamps too easily).
   - **Decimals are dots** (Chris writes `37.5`, never a comma). Board-writing tips Chris follows: `Chris Notes/Forge app documentation/Whiteboard writing tips.md`.
   - **The letter after a first name is a CAPITAL surname initial** (S389 misread: read "Thomas G" as "Thomas h"). All surname initials on the board are capitals — `Thomas G` = Graf, `Thomas H` = Herbst, `Anna K`/`AnnaKr` = Krautwald. Never treat that letter as part of the first name. When the initial is ambiguous, **reconcile against who is actually booked** in the session (Thomas Graf was booked, Herbst wasn't → it's Graf). The booking list is the tiebreaker.

   **Scaling tier + load convention (S389) — for KB / barbell metcons with weighted tiers:**
   - Chris records **both a scaling level (Rx/Sc1/Sc2/Sc3) AND the actual load** so the leaderboard ranks *within* a tier by weight (Sc3 @ 6kg ranks above Sc3 @ 4kg).
   - The tier comes from the section's prescription, which is **gender-split `W/M`** (e.g. KB BOR `16/24kg, 12/20kg, 8/16kg` → Rx=W16/M24, Sc1=W12/M20, Sc2=W8/M16, Sc3=below). Read gender from `members.gender` (`F`/`M`) — don't infer from the name.
   - **If `members.gender` is blank, STOP and ask Chris** — never silently default (a blank-gender man would be mis-tiered, e.g. 16kg marked Rx instead of Sc2). As of S389, 14 members had no gender; Chris was filling them in.
   - **In-between weights take the lower tier they clear**, and the load differentiates (woman @ 10kg ≥ Sc2's 8 but < Sc1's 12 → `Sc2`, load 10). Write `scaling_level` = tier on the metcon WSR alongside `weight_result` = load.
   - When the board writes "Rx" instead of a number, fill the prescribed Rx load (men's vs women's column). Apply tiers **consistently across every session of the same workout** — if one session has tiers and another doesn't, the pooled leaderboard ranks wrong.

3. **⚡ WRITE FIRST, REPORT AFTER (S411 — supersedes the old "wait for Chris" step).**
   Do **not** stop and ask Chris to adjudicate ambiguous data. Pick the most likely
   reading, write it, and hand him a short numbered list of what was uncertain
   *afterwards*, most-likely-wrong first. Correcting a cell takes him seconds; a
   round-trip costs far more, and he enters other boards in parallel while I work —
   a blocking question stalls both of us.
   - **Still flag in the report:** every ⚠️ cell, what I chose, and why.
   - **Safe enabling changes are mine to make** — if the board carries a metric the
     section has no field for, switch the field **on** and note it (S411: `scaling_3`
     for a Toes-to-Rings column; Chris confirmed this is the initiative he wants).
     Turning a field *on* is safe; turning one *off* wipes results.
   - **What still needs asking:** anything destructive, irreversible, or outside the
     agreed task (a second session on the same board, a bulk correction). Ask about
     the *task*, never about a digit.
   - The accuracy measures in step 2 are what make writing-first safe — don't skip
     the two passes just because Chris can correct afterwards.

4. **Resolve names → members** via the list above. Map each athlete to their **confirmed session** (via `bookings`) to get the correct `lift_date` / session. Surface anyone booked in two sessions, or not booked at all. **Not booked but on the board (S413, Chris's rule): don't ask — guess the class** (board position/block, the day's sessions), add `"book": true` to the row so the writer books them first, then list them in the report so Chris can move anyone who was guessed wrong.
   **Before booking anyone, check the session's trial / drop-in names** (preflight prints them under the bookings). A name there is a trial → write a `"whiteboard": "<exact trial name>"` row, never `book` a member (S421: "AnnaM" was a listed trial; I had grepped that line out of the preflight output and booked a parked member with a similar name). Don't filter the preflight's booking/trial block.

5. **Read each session's wod sections.** RM lift sections have `scoring_fields.load=true` and a `lifts[0]` carrying `{ name, rm_test }`. Map each board value to its section by **lift name + rm_test** (don't hardcode section IDs — they differ per wod, esp. after a copy).

6. **Write (INSERT-only, deduped, scoped; dry-run first):**
   - **⚠️ `section_id` MUST be `` `${section.id}-content-0` `` — NOT the bare id (S399).** The app's save route stores it with the `-content-0` suffix ([save/route.ts:215](../app/api/score-entry/save/route.ts#L215)) and the **athlete leaderboard only matches that form**. A bare `section-…` id still shows in the coach modal but is **invisible on the leaderboard** — a silent half-failure. (`publish_sections`, by contrast, stores the *base* id with no suffix.) Don't copy a prior script blind: verify its `section_id` carries the suffix.
   - **Registered athletes — write both, together:** (a) `wod_section_results` (`section_id = "<section.id>-content-0"`, weight in `weight_result`, `member_id` + `user_id`, `whiteboard_name` null) → coach modal + leaderboard; (b) `lift_records` (`user_id`, `lift_name`, `weight_kg`, `reps`, `rep_max_type`, `calculated_1rm` = Epley for >1 rep else null, `lift_date`) → Lifts records. For this gym `member.id == auth user id`.
   - **Whiteboard-only / unregistered** → `wod_section_results` with `whiteboard_name` only (no `lift_records` possible). Or Chris enters via the app.
   - A member must have a **confirmed booking** on the session for their WSR row to show in the coach modal — book them if needed (no 10-card debit: `ten_card_consumed:false`).

7. **⚠️ Publish the scored sections (the `publish_sections` landmine — S398).** A direct-DB WSR write is **invisible** in both the coach results modal AND the athlete leaderboard unless the section's id is in the wod's `publish_sections` array. The app's score-entry save route auto-adds it ([save/route.ts:362](../app/api/score-entry/save/route.ts#L362)); a script **bypasses that step**, so a section that wasn't already published stays hidden even though the rows are saved correctly (S398 29.2: Pt.1 vanished from the 17:15 modal while 18:30 — already published — was fine).
   - After writing WSR rows, **union each scored `section.id` into `wods.publish_sections`** for that wod (append if missing; don't drop existing ids). The gate reads the bare `section.id`, not the `-content-0` WSR suffix.
   - Then **sweep every touched session** to confirm no scored section is still absent from its `publish_sections`.
   - Manual fallback if a section still shows hidden: toggle its publish off/on in the modal (S398 needed two toggles before it registered).

8. **Verify one session first** in the coach results modal, get Chris's OK, then roll out the rest.

9. **Parity check:** `npx tsx scripts/check-wsr-liftrecord-parity.ts` → expect "✅ Parity OK".

10. **Commit** the recovery script for traceability.

## Templates to copy
- `scripts/restore-week7-ohp-pp-liftrecords.ts` — lift_records write
- `scripts/restore-week7-ohp-pp-wsr.ts` — WSR write (lift→section by name+rm_test, user_id resolve, dedupe)
- `scripts/link-jenny-whiteboard-to-pascal.ts` — link a whiteboard alias to a member across all their sessions

_(See the ⭐ mental model at the top — coach modal = single entry point, both tables written together. Writing only one leaves the other empty: the S386 trap.)_
