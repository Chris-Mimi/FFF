# Session 455 — YouTube Shorts in the app, first batch of own exercise clips (2026-12-30/31, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `2fac066` | Shorts play in the app in an upright window; `t=2m` / `1h2m3s` start times fixed; `scripts/list-unplayable-videos.ts` |
| `61d1d3d` | `Exercise videos to replace.md` (47-item tick list), clip workflow notes, Chris's notes |
| close commit | Batch 1 notes, clip scripts kept in `scripts/video-clips/` |

## Shorts
`getEmbedUrl` now knows `/shorts/` links; `VideoInfo.isPortrait` makes `ExerciseVideoModal` open upright (412×760, shrinks to the screen). Not seen on screen by me, not confirmed by Chris. YouTube itself refuses two: Deficit Pendlay Row (404) and Pallof Press 5 Overhead (403).

## Own clips instead of other people's videos
Chris is replacing the 47 videos that can't play in the app, and later all YouTube links (336), with gym-camera clips on the own channel. Reason: no copyright risk. They are reminders, not tutorials.

- **How it works now:** feature-rules → "Exercise videos (own clips)".
- **Rejected:** one long video with start times (messy channel); clicking through each clip (too slow); Resolve's scripted YouTube upload (no visibility option).
- **Upload lesson:** the playlist looked empty ("10 unavailable videos are hidden") until the clips themselves were saved as Unlisted. Playlist visibility and clip visibility are separate.

## Database changes (all approved by Chris, backup first)
- Renamed to "DB Double Hang **Power** Clean to Overhead" (code `db-double-hang-clean-to-oh` unchanged; no workout used the name).
- New exercise "DB Reverse Lunge" with description. Added to the Planner group "Lunges & Carries" after the close (missed at first).
- `video_url` written for 10 exercises, read back 10/10. All 10 clips accepted by YouTube for embedding. Playback in the app not checked by me.

| Exercise | Old link | New clip |
|:---|:---|:---|
| DB Devil's Press | youtube.com/shorts/zjFBjvVhr8k | NZ_AatMziBM |
| Burpee Lateral over KB/DB | Google search link (video AQ9APLXYOV4) | W33bHlpSyGQ |
| DB Double Hang Power Clean to Overhead | youtube.com/watch?v=kyHyWfBGds4 | 9MT31WeraIg |
| DB Floor Press | youtu.be/0S0pPgQXWNk | Lfk0y3GGwP0 |
| DB Goblet Squat | youtube.com/shorts/eLX_dyvooKQ | H8Bwn8h9HjM |
| Box Jump | none | Y1ihR6C4zbw |
| DB Thruster | none | B-VZM2C-NcI |
| DB Deadlift | none | hh4NoB28E2k |
| DB Deficit Push-up | none | PvnY9vmPYA0 |
| DB Reverse Lunge | none | cuAuWaEnbtc |

## Answered by Chris
- Football sessions never count on 10-cards → the unbooked-10-card check (S336) is closed, nothing to book.
- "Robert" = Robert Miff, paid cash, nothing to do until the next visit.

## Phone session in between
9 whiteboard commits (30.12, 10:00 + 18:00) pulled at close. Compared with the database: all 49 rows in and matching, incl. Cody's SkiErg row.
