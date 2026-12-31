# Session 456 — Own showcase videos linked, "My Videos" on the Refs page (2026-12-31 / 2027-01-01, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `6962730` | My Videos section on the Refs page, the list (.md + coloured .html), build script, notes |
| close commit | Session notes, six helper scripts kept in `scripts/video-clips/`, feature overview |

## Showcase videos
Chris's Canon 5D videos (public, produced) are linked to exercises by start time. They may run on into the next exercise: no stop time, no code change. 10 videos, 61 rows, all linked.

- **The list:** `Chris Notes/AA frequently used files/Showcase videos with timestamps.md`. Part A showcase, Part B security-cam clips.
- **Chris's correction → hard rule:** a replaced link goes into the list BEFORE it is overwritten, not into a session file. He curated them for years and many are tutorials. 13 earlier links were recovered from the backups; the oldest backup is 13.08.2026, so anything replaced before that is gone.
- **Layout went through three rounds.** Final: videos by YouTube posting date, exercises in library order, name first, link with the time behind it, replaced video last. First attempt grouped only Part B by library order, which was a misreading; my explanation of it was also unclear.
- **Colours** aren't possible in a .md file, so a script makes an .html page from it.

## My Videos (Refs page)
- The same script writes `lib/coach/own-videos.json`; `/api/coach/own-videos` serves it to coaches only, and only when the section is opened.
- **Rejected:** a database table with editing (Chris sends videos in chat anyway); importing the list into the page (adds weight, and unlisted links would sit in public code).
- **Size:** 17 KB for 90 rows, estimated 150–250 KB if all 798 exercises get own clips.
- **Checked:** build, look at both widths and clicks with the real component outside the app, 401 without login, live after the deploy. **Not checked:** logged in as a coach inside the app.
- **Lesson:** an OPTIONS request got 204 before the deploy was live. Check with GET and expect 401.

## Database changes (all read back)
- **18 new exercises** with description and Planner group: Basic Neck Warm-up, Basic Shoulder Warm-up, Handstand Drill: Alternating Single-Leg Kick-up to Wall, Handstand Drill: Alternating Heel Tap & Hold, Open the Gate, Lateral Shoulder Double Pump, Resistance Band Prone Simulated C2B Pull-Up, Air Squat Trio, Plank Hold Kick-Through, Resistance Band Seated Row, Narrow Glute Bridge with Squeeze, DB/KB Alternating Offset Push-up, A-Frame Walk with Arm & Leg Raise, Push-up Hold Feet on WB: Knee to Elbow, Push-up to WB, Reverse Plank Feet on WB with Alt. Leg Raise, WB OHS with Side to Side Lean, Push-up Hold Feet on WB: Glute Kick-up.
- **14 exercises** without a video got one; **10 replaced** with Chris's OK (old links in the list); High Frogger moved to the better clip in Online WOD 15 pt 1.
- **9 descriptions** start with `AKA: …` (backup taken right before): Toy Soldier, Resistance Band PT, Glute Bridge Frog Pulse, Pinch Grip Plate Hand to Hand Swing, Push-Up (weighted), Lateral + Vertical Shoulder Double Pump, Plank - Rotating, Lateral Monkey Hop.

## Small difference, left as is
Exercises linked to LOCKDOWN 2 - Online WOD 15 before this session start 1–3 seconds later in the library than in the list (Toy Soldier 0:13 vs 0:10).

## Also
- Merged branch `ccr-f32f7783-ra6i81` deleted. Whiteboards for 2026 are finished (Chris).
- Chris confirmed that a new own clip and a Shorts video play in the app.
