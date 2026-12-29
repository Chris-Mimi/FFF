# Session 452 — Custom Movements mirror the Planner, benchmark check (2026-12-28/29, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `e134968` | Workouts → Custom Movements groups come from the Planner; Planner group exercises load in pages |

Phone whiteboard work (52.4 for 27.12, 53.1 for 28.12) reached GitHub mid-session and was merged before the push. No conflicts.

## Benchmark check (S451 carry-over)
- All 32 Benchmarks + 17 Forge Benchmarks: ticked exercises vs text, using the app's own extractor plus reading each one by eye. Most script hits were wording or scaling options, not errors.
- Changed after Chris's OK (backup first):
  - 12 Days of Xmas #2 (barbell): + Bar Hanging Knees to Elbows, + Bar Hanging Knee Raise with Kip. BMU Drill stays ticked (Chris: "just add").
  - Forge Fight Gone Bad: GHD Hip Extension → GHD Hip Extension DB Row.
  - Parallettes L-Sit Hold: + Parallettes Tuck Hold.
  - Max Freestanding Handstand Hold: + Freestanding Handstand.
- No workout holds a copy of these four (checked by benchmark id).

## Custom Movements
- Chris asked for a sweep of ungrouped exercises. Only 4 of 244 tracked movements had no group, but 539 of 779 library exercises did. I proposed 13 new groups + 11 additions.
- Chris suggested using the Planner's groups instead. Better: already sorted by him, covers 702 of 779, one heading for both places.
- **Copy vs mirror:** mirror chosen. New exercises get added often, and a copy would need every change made twice.
- `usePlannerGroups` replaces `useExerciseGroups`. Grid = singly tracked movements switched on + everything in active groups, each movement once.
- Removed from Workouts: rename / edit / delete group, "Save as Group", "add to a group?" prompt.
- On/off moved from the database to the browser (no SQL needed). Trade-off: not shared between Mac and PC.
- Hidden: Pre-Workout (147), Games & Team Challenges (35), matched by name. The "no group" label counts hidden groups too, so it means "not in the Planner".
- Kip Swing, Toes to Rig, Scap Push-Up Circle are in Pre-Workout only → no visible group in Workouts (Chris OK). They can still be tracked singly.
- `exercise_groups` (12 rows) kept in the database for a possible way back.

## Planner
- Added: DB Double Hang Clean to Overhead → DB Compound; SOTS Press → Olympic Lift Drills.
- Its group query read the whole link table in one go (727 rows, silent cap 1,000). The S409 audit had marked it safe because of `.in('pattern_id')`, but the list was every pattern. Now paginated; rule corrected in claude-rules.
- 75 library exercises are still in no Planner group: stretching, foam rolling, ball smash, football drills and a few others.

## Other
- Wellpass Excel vs app: 0 differences, W1–W52.
- Pistol "26 Dec" in the Workouts grid confirmed on screen by Chris (S451 question).

## Not verified
The mirror was checked by script (28 groups, 727 of 727 rows, no duplicates) and by the build, not on screen.
