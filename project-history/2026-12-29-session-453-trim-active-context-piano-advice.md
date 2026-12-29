# Session 453 — activeContext trimmed, advice for the piano project (2026-12-29, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `1f45283` | activeContext trimmed; feature rules + data model moved to `memory-bank/feature-rules.md` |

Docs only: no app code, no database changes. Merged phone branch `ccr-f32f7783-ra6i81` deleted at session start.

## Why the trim
- Chris asked what this project could teach his other one (Piano Tutorial Hub, sibling folder). Comparing the two showed the reverse as well: its activeContext is 64 lines, ours was 324 lines / 47 KB and read at every session start.
- Cause: each close stacked a new Kickoff entry on top of the old ones (S425–S452 were all still there).

## What went where
- **`activeContext.md` (~100 lines):** current state, two-machine setup, Kickoff, last 5 sessions, next steps, open questions, system-level issues.
- **`feature-rules.md` (new, ~200 lines):** feature behaviour and landmines by topic, member facts, data model. Read one section on demand, before working on that feature.
- **Dropped:** repeats, finished items, session stories. Full old text: `git show 14ffff9:memory-bank/activeContext.md`.
- Close checklist: ~120-line limit, replace the Kickoff instead of stacking, landmines go to feature-rules. `WHERE-IS-EVERYTHING.md` lists the new file.

**Trade-off:** landmines are no longer read automatically. It only works if the matching section is opened first, so that instruction is at the top of activeContext.

## Piano project (read only, nothing changed there)
- Already has: short notes, history files, close checklist, song backup script, tests.
- Suggested now: push its last commit, test restoring a song, check whether "this Mac only" backups are in fact synced by Synology, keep a lessons file.
- Suggested before its phase 2: database-level privacy, decide what deleting a song does to linked data, failed or cut-off loads must show an error, decide on German early.
- Given to Chris as a message to paste into a piano session.

## Offered, not picked up
- A plain-language `FEATURES.md` for Forge, like the piano project's.
- Checking `utils/video-helpers.ts` for the start-time bugs the piano project fixed in its own copy (not verified whether Forge has them).
