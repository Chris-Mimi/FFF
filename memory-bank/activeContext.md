# Active Context

**Version:** 321
**Updated:** 2026-12-30 (Session 454 — Opus 5.6, Mac. Password-reset emails, Edit Benchmark scrolling.)

**Keep this file under ~120 lines:** only what is true and needed NOW. How a feature behaves / landmines → `feature-rules.md`. What a session did → `project-history/`. Hard rules → `claude-rules.md`.

---

## ⚠️ Before you start

- **Before working on any feature: read its section in `memory-bank/feature-rules.md`** (bookings, 10-cards, Wellpass, whiteboard, benchmarks, Planner, data model…). Grep the heading, don't read the whole file.
- **Database:** `npm run backup` BEFORE any migration or risky change.
- **Context (tokens, auto-compact ~400k):** alert 200k/250k · 300k STOP, summary + commit + new session. Chris checks with `/context`.
- **Read `workflow-protocols.md` only when the task needs it.** Agents only for 3+ step tasks, multi-file changes, genuine unknowns.
- **Don't widen a guard rail nobody asked about** — ship the ask.

## 🖥️ Two machines (synced by Synology, which is not git-aware)

- **Macbook** = primary, pushes to GitHub. **Windows PC** (`c:\Users\Chris\SynologyDrive\AI Development\forge-functional-fitness`) = secondary.
- **Source of truth = GitHub `origin/main`**, not the working tree on Windows.
- **Session start on Windows:** `git fetch origin`; if `git status` shows changes Chris didn't make in this session, they are stale sync artifacts → `git reset --hard origin/main`, then `git clean -fd`. Ask first only if genuinely uncertain. Never treat them as a merge conflict.
- **Next PC session (S439):** watch whether `fetch --prune`, `reset --hard`, `clean` still prompt. If so → built-in destructive-command check; change the PC routine instead (ask Chris).

---

## ⚡ Next Session Kickoff

_Rewritten (not added to) at every close._

First action: `git pull` + branch housekeeping.
- **Shorts play in the app (S455)**, upright window on desktop; `t=2m` / `1h2m` start times fixed. Not yet seen on screen by Chris. Two fail on YouTube's side: Deficit Pendlay Row (404), Pallof Press 5 Overhead (403).
- **Chris is replacing the 47 videos that can't play in the app** (Facebook, Catalyst, gym camera, Drive, TikTok + the two dead Shorts above) with his own clips. Current list: `npx tsx scripts/list-unplayable-videos.ts` (also asks YouTube whether each video still plays). Burpee Lateral over KB/DB too: he's filming it, don't swap the link. **Longer term he replaces ALL YouTube links (336) with clips from his own channel** (gym cameras, only him or Mimi, so no copyright issue). Low picture quality is accepted, don't raise it. His tick list: `Chris Notes/AA frequently used files/Exercise videos to replace.md`. **Workflow he proposed:** he edits in DaVinci Resolve (paid), one timeline per class recording (mixed exercises, any order), and names the clips or lists them in timeline order in chat (shorthand OK). I batch-export **one muted file per exercise** via Resolve's scripting API (untested; needs External scripting = Local), he checks the files, then YouTube as Unlisted: test Resolve's own upload (`RenderWithQuickExport` + `EnableUpload`), else he drags the folder into YouTube Studio. Ask before anything is uploaded. Then `npm run backup`, show old vs new link per exercise, write `exercises.video_url` only after his OK. (One long video with start times was dropped: messy channel.)
- **Answered by Chris (S455):** football sessions never count on 10-cards (feature-rules → 10-cards) · "Robert" = Robert Miff, paid cash, nothing to do until he returns · Edit Benchmark scrolls on the phone · reset email line 5 replaced.
- **Asked in S453, not answered (don't re-ask):** Custom Movements groups switch on/off properly, Planner groups unchanged? (S452, checked by script only.)

---

## 📍 Last 5 Sessions

- **S454 (30.12, Mac)** — Reset emails: new `/auth/reset` page works on any device (`254ed7a`), German text, spam hint; still land in Junk. Edit Benchmark scrolls on phones (`71a979a`). 29.12 scores + old checks verified.
- **S453 (29.12, Mac)** — activeContext trimmed 324 → ~100 lines, `feature-rules.md` created (`1f45283`); advice for the piano project given as a paste-in message. Docs only.
- **S452 (28/29.12, Mac)** — Workouts → Custom Movements mirrors the Planner groups (`e134968`); all 49 benchmarks checked, ticks fixed on 4; Wellpass W1–W52 = 0 differences.
- **S451 (28.12, Mac)** — Benchmark exercises show in Movement Info and count in Workouts (`923380b`, `e68da9e`, `bd6de01`).
- **S450 (26.12, Mac)** — Benchmark text in the publish preview (`8b413d2`).

**Older:** `project-history/`. No file exists for S436 (`5331f61`…`6df3caf`), S442 (phone: whiteboard 50.1–51.1) and S445 (`f0570a7`, `4c7b576`).

---

## 📋 Next Steps

**Recurring**
1. **Whiteboard** — entered through 29.12 (53.1), checked in the database S454. Next boards when Chris uploads.
2. **Sunday Wellpass sync (Chris):** `/coach/members` → Wellpass → Sync from Excel before sessions go live. Skim `blocks_applied`/`blocks_cleared`.
3. **3-monthly Planner + workout-name audit — next due end of Jan 2027**, then end Apr, Jul, Oct. Remind Chris at the first session after that date. Commands: feature-rules → "Workouts, names & calendar". Last done: Oct 2026 (Planner S426–S428, workout names S429, RM-testing names S432) → first run `--since 2026-10-30`.
4. **Split Times / historical benchmark scores:** Chris asks or dictates → I run the import.

**Backlog**

5. **Password-reset emails land in spam (S454).** Tested end to end with info@ (Gmail): arrives in 1 s, SPF/DKIM/DMARC all PASS, reset + login work, but it went to spam. Domain settings are fine. Hotmail: Junk with the English text, the German text, and the link on our own domain. Reset via phone works. Members see a spam hint after requesting. Likely sender reputation (unproven); nothing more planned. Setup: feature-rules → Notifications. info@ is marked "not spam", so no longer a valid test inbox.
6. **Paper-card sync remainders (~12 holders)** — parked pending parent contact. `npx tsx scripts/list-ten-card-no-purchase-date.ts`.
7. **Retroactive 10-card bookings (S336)** — checked S454: **closed S455**, nothing to book: 16 football, 2 Robert Miff (cash), 10 party/trials. Drop at the next close.
8. **Old live checks (S338–S372): done S454** (code + data, not viewed on screen). Drop at the next close.
9. **i18n DE/EN (next-intl)** — for commercialization, ~1 day. Stop adding inline German until then.
10. **Low-priority code:** score-entry API ignores `members.status` (S289) · test-push endpoint doesn't clean 410s (S292) · `fetchWODs` error logging shows `{}` (S322) · anon-key diagnostic scripts (S323) · iPhone `readOnly` search hack in `components/coach/SearchPanel.tsx` (S282) · countdown (amber 2h / red 30m) and Statistics chip dimming (10%/30%) if anyone complains.
11. **Only if Chris asks:** delete the 5 "(ex)" Split Times scores · X-on-grouped-exercise warning · tidy Box Jump + Squat Box Jump (no group) · confirm/undo guard for copy-over of a published single-session WOD · deeper pale palette picks (`#C2DFFF`,`#F4CDE0`,`#E8F86D`) · chip noise from naming variants ("Pull-up"/"Pull-ups"): fix names, not code · back-fill the S436 history file.

## ❓ Open with Chris — don't chase

- Foundations: works for Magdalena? Bianca Bosky to unclear? Booking Rules tick-boxes right?
- Release-window 10-card block (S431): did anyone hit it?
- Pages faster after fra1? · Planner Benchmarks panel numbers.
- Notes + Parent chip working live? Anna-Katharina Herb's Guardian Only switched off? (S438)
- Endurance #26.x / Weekend WOD #26.x names list no movements — I recommended adding them.
- Descriptions for library entries Split Hold + 3-Point Jump (not confirmed closed).
- Waiting on others: Jan Huelbig (Stripe block, 11.10) · Frida Engels's mother.

**Decided, don't revisit:** delete-session notification = NO · Wellpass manual-link button = NO · 15.08 Endurance block = Chris himself.

---

## 🚨 Known Open Issues

Feature quirks are in `feature-rules.md`. System-level:
- **Mac Chrome hang (recurring, not Forge code):** apps bounce in the dock but won't launch; only a full restart fixes it, and Mac pushes stop arriving. Only if Chris raises it: run `~/mac-incident-data/capture.sh` when it hits. Disk is NOT full.
- **"Dead tabs" (S419): fixed + confirmed.** If it returns → claude-rules "Survives hard refresh…", not a login problem.

---

## 🎯 Project Overview

CrossFit gym management app — WOD creation, analysis, member booking, athlete performance tracking. Live at `https://app.the-forge-functional-fitness.de`. Metric units.

**Stack:** Next.js 15 App Router · TypeScript · Tailwind · Supabase (PostgreSQL + RLS, Auth) · Recharts · Stripe (live mode)

**Business model (S270):** booking is free for all active members · 10-Card €150 (Kids €85) · Athlete App Forge €8/mo or €80/yr · Athlete App Wellpass €10/mo or €100/yr (logbook, records, leaderboards, achievements)

**More:** gotchas `project-history/lessons-learned.md` · tech `memory-bank/techContext.md` · code patterns `memory-bank/systemPatterns.md` · deployment `Chris Notes/Deployment/deployment-plan.md` · orphan checks `Chris Notes/Database & Supabase/supabase-orphan-check-queries.md`
