# Exercise descriptions — textbook → how-to (started S445, 2026-12-18)

Chris wants library descriptions that tell you **how to do** the movement, not which muscles work. All 778 were read in S445; the ones to rewrite are in `exercise-descriptions-backlog.json` (generated, don't edit).

**Progress:** `npx tsx scripts/exercise-descriptions.ts remaining` (counts live, always current).
Done S445: Olympic Lifting & Barbell Movements (32), Compound Exercises (61 of 62, KB Rockit open).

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

## Open questions
- **KB Rockit:** Chris: "do it like Mark Wildman" ("Kettlebell Front Rock-it", youtube CcJqrCGxWIo). No written description found; needs 1–2 sentences from Chris.
- **DB Incline Static Hold Press:** saved as "one arm still, the other presses"; where the still arm is held (top or bottom) isn't stated.
