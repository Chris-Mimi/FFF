# Session 451 — Benchmark exercises in Movement Info and Workouts (2026-12-28, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `923380b` | Movement Info includes attached Benchmark / Forge Benchmark movements |
| `e68da9e` | Movement Info uses the benchmark's exercise list first; repeats no longer expose shorter names |
| `bd6de01` | Workouts recognises benchmark exercise codes (tracked grid, Movements filter, search) |

Housekeeping: merged branch `ccr-f32f7783-ra6i81` deleted, nothing unmerged from the phone.

## Movement Info (`utils/section-video-matcher.ts`)
- Chris: benchmark exercises counted in Planner but missing from the purple bar. Cause: it only read `section.content`; benchmarks keep `description` + `exercises[]` separately.
- First version read text + list → "DB Hang Clean to Overhead" brought up the barbell Hang Clean. Now: list first, text only when there is no list.
- Same mistake in typed sections: the second mention of a long name exposed a shorter one inside it. Fixed by claiming the span before the duplicate check and keeping every hit on a line.
- Rejected: skipping the whole line on a repeated exact match. A check over 811 workouts showed it dropped real movements ("Rope Climb (Sc: Supine Rope Climb)").
- Known gap: "Handstand Hold (Sc: Wall Walk)" shows only Handstand Hold (2 workouts).

## Workouts
- `benchmark.exercises[]` holds codes (`exercises.name`); Workouts compares display names, so it only found a movement if the text also used the library name.
- `buildCodeToDisplayName()` + optional last argument on `extractMovementsFromWod` / `extractMovements`. Planner doesn't pass it (it matches both forms), so Planner counts are untouched by the code change.
- Old vs new, 739 published workouts: 16 movements gained (Push-up Knees +17, Pull-Up Strict +14, Pull-Up Banded +6…), 0 lost; codes in the Movements filter 40 → 0. Of the tracked movements only Single Leg Squat (Pistol) changed: 4 Nov → 26 Dec.
- Tracking cache now restarts when the library loads, so early results without names aren't reused.
- Checked by script, not on screen.

## Data changes (all OK'd by Chris)
- Library: **DB Deadlift** (pattern "Deadlift") and **DB Deficit Push-up** (pattern "Push-up & variations").
- **12 Days of Xmas #3 (compound)** + workout 28.12 10:00: lines now "DB Thruster", "DB Double Hang Clean to Overhead", "DB Deadlift"; ticks: Abmat Sit-up removed, DB Deadlift added, Deficit Decline Push-Up → DB Deficit Push-up. Double DB Hang Snatch stays (shoulder to overhead).
- **Xmas #1** + workout 26.12: Squat Jump unticked. **Xmas #2 (barbell):** KB Swing American unticked.
- Planner compared before/after for each: only the edited workouts changed.

## Notes
- A workout keeps its own copy of the benchmark in `wods.sections` → fixing the benchmark alone doesn't fix workouts already programmed.
- `wods` has no `is_private`; it is on `weekly_sessions`.
- Chris: ticked scaling options are fine, someone always does them.

## Next
Check all Benchmarks + Forge Benchmarks: ticks vs text (Chris said yes). List only, no changes until OK.
