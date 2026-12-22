# Exercise descriptions — textbook → how-to (started S445, 2026-12-18)

Chris wants library descriptions that tell you **how to do** the movement, not which muscles work. All 778 were read in S445; the ones to rewrite are in `exercise-descriptions-backlog.json` (generated, don't edit).

**Progress:** `npx tsx scripts/exercise-descriptions.ts remaining` (counts live, always current).
Done S445: Olympic Lifting & Barbell Movements (32), Compound Exercises (62).

## Style (approved by Chris on both groups)
- Model: **Pull-Up Bar Hollow Hold** in the library. Reference: any barbell lift, e.g. Pendlay Row.
- Order: setup → movement → finish position → the main fault to avoid.
- Plain instructions to the athlete ("press", "pull", "squeeze"), English, 50–90 words, one paragraph. App limit 1,000 characters.
- No muscle lists, no "builds/tests/essential for…", no anatomy terms.
- Drills: one short sentence on what it teaches is fine. Variations: say what differs from the main lift.
- `mixed` rows: keep Chris's own instructions, drop the textbook sentences.
- **Don't guess.** Unclear name, team game or parcours → look at past workouts first, then ask Chris in one short lettered list. Many old texts are copies from a different exercise, so never trust them for what the movement is.

## Workflow per group
1. `npx tsx scripts/exercise-descriptions.ts remaining "<category>"`
2. Write the drafts ONCE to `memory-bank/exercise-description-drafts.md` (format in the script header) and give Chris the link to read; only the questions go in chat. Pasting drafts in chat AND in a save file doubles the cost. ~40 per batch for the big groups.
3. Chris OKs or names numbers to change → edit the file → `npm run backup` → `save` dry run → `save … --commit`.
4. Overwrite the drafts file for the next batch; delete it when all is done.

## Suggested order
Recovery & Stretching → Cardio & Conditioning → Strength & Functional Conditioning → Core → Gymnastics → Pre-Workout.

Recovery & Stretching: DONE (S446). TFL Floor Assisted left empty on purpose. Chris deleted Lat (GoWOD) + TFL (Conor Harris), wrote Lat Stretch (GoWOD) himself and added TFL Wall Assisted stretch.
Cardio & Conditioning: DONE (60 saved; Quick Step + Battle Rope Double Under deleted on Chris's request).
Strength & Functional Conditioning: DONE (S446, 44 saved). Scoop Toss + Seated Med Ball Throw deleted. No description wanted (Chris), left empty on purpose: Team: Parcours, Team: Plate Sidestep Dance, Team: Frisbee, Team: Zipline (still shows as "remaining"), Trolley Sit & Pull, Parcours: Furniture Roller under Airtrack, Parcours: Lanes workout. Team-game rules often sit in the workout's coach notes (stepping stones 2026-08-03, slamball push 2026-08-05, foot hold + bunny hop 2026-07-22).
Core, Abs & Isometric Holds: DONE (S448, 88 saved). Chris wrote 4 himself in the app (Hip Elevation to Rear Push-Up, Impossible Plank, Kneeling Leg Raise onto Foam Roller, Seated Pike Foam Roller Roll) and deleted 3 (AbMat Sit-Up with Foam Roller Pass, Banded Leg Lowering, Landmine Anti-Rotation Press). Many core names are P90X Ab Ripper X moves (In and Out, Crunchy Frog, Fifer Scissor, Hip Rock And Raise, Pulse Up, Leg Climb, Mason Twist).
Gymnastics & Bodyweight: DONE (S448, 110 saved). Chris's own versions used: Push-up Deep (feet walked forward, shoulders ahead of hands), Push-up Stretch OH (forehead between thumbs), Push-Up to Barbell (hands on bar, chest to bar), Wall Walk Bent-knee drills (5 levels from the 16.03 workout). 
Pre-Workout: DONE (S449, 126 saved). Pec Rock Stretch deleted (Chris; it was in 1 Planner movement pattern). Catalyst warm-up left as is (Chris: don't worry about it, still shows as "remaining"). Chris's own versions used for Gakk Squat, KB Weight Shift, Kneeling Glute Squeeze Lean, Lu Xiaojun (3 plate raises + pulse), Partner Arch (hanging from the rig), Piriformis Stretch GMB, PVC Elbow Rotation (pipe under the chin), Hollow Y Pullback (band anchored between the feet), Twisting Bear Reach, Straight-legged Frogger (= Mule Kick, legs apart).

**ALL GROUPS DONE.** `remaining` should show only Catalyst warm-up + Team: Zipline. Review file for Chris: `Chris Notes/Forge app documentation/Exercise descriptions review.md` — regenerate with `npx tsx scripts/export-exercise-descriptions-review.ts` (read-only, overwrites the file).

**Asking Chris works well as a lettered list with my best guess after each** — he answers "yes" (I write it), "done" (he wrote it in the app), or "deleted".

## Open questions
None.

## Gotcha
An exercise edit window opened before a `save` still holds the old text, and saving it in the app overwrites the new one (likely cause for Lat Stretch Conor Harris, 2026-12-18). After Chris edits exercises in the app, run `remaining` on the finished groups and re-save anything that reappears.

## Names that mislead
- **Half Lotus (GoWOD)** = lying on the back, foot on the wall, other ankle crossed over the knee (Chris). **Side Pretzel Stretch** = on the back, not side-lying (Chris). **V-Sit (GoWOD)** = seated straddle fold, not the gymnastics hold.
