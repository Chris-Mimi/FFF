# Session 446 — Exercise descriptions: Recovery, Cardio, Strength (2026-12-18, Opus 5.5, Mac)

Database and docs only, no app code. Continues S445 (same day; Barbell 32 + Compound 62, no history file of its own — see commits `f0570a7`, `4c7b576`).

## Done
| Group | Result |
|:---|:---|
| Recovery & Stretching | Finished. 42 rewritten + TFL Wall Assisted stretch (Chris's new entry), TFL Floor Assisted left empty |
| Cardio & Conditioning | Finished. 60 rewritten, 2 deleted |
| Strength & Functional Conditioning | Finished. 44 rewritten, 7 left empty, 2 deleted |

- **Deleted on Chris's request:** Quick Step, Battle Rope Double Under, Scoop Toss, Seated Med Ball Throw. Each was only linked to one Planner pattern (links went with them). "Quick Step on plates" still stands as plain text in the Kids workout of 08.07.2026.
- **Chris himself:** deleted Lat (GoWOD) + TFL (Conor Harris), renamed Lat → Lat Stretch (Conor Harris), wrote Lat Stretch (GoWOD), added TFL Wall Assisted stretch, added videos.
- **Empty on purpose ("no description needed"):** Team: Parcours, Team: Plate Sidestep Dance, Team: Frisbee, Team: Zipline, Trolley Sit & Pull, Parcours: Furniture Roller under Airtrack, Parcours: Lanes workout, TFL Floor Assisted.

## How unclear names were resolved
1. Workout text and coach notes first. They held full rules for the stepping stones (03.08), slamball push (05.08), foot hold + bunny hop (22.07).
2. Titles of the linked videos (YouTube oEmbed). The videos themselves can't be watched from here.
3. GOWOD's public page settled V-Sit (seated straddle fold). Web search found nothing on the Conor Harris stretches.
4. Everything else went to Chris as one numbered list. Several names meant something other than the obvious guess: Half Lotus (foot on the wall), Side Pretzel (on the back), Mule Kick, the Tsunami games.

## Incident: saved text overwritten
Lat Stretch (Conor Harris) was saved and read back, then showed the old textbook text again after Chris added a video in the app. Likely cause (not proven): his edit window was opened before the save and wrote the whole form back, old description included. Re-saved; a check of all finished groups found no other case. Not fixed in code — the exercise form always sends every field. Offer a fix only if it happens again.

## Learnings
- After Chris edits exercises in the app, run `exercise-descriptions.ts remaining` on the finished groups before moving on.
- Same-day backups overwrite each other (files are named by date), so a second `npm run backup` replaces the morning's restore point.
- The `save` tool matches the backlog title, so a renamed exercise needs its OLD name in the drafts file.

## Next
Core, Abs & Isometric Holds (95), then Gymnastics (110), Pre-Workout (128). Batches of ~40.
