# Session 443 — Open Gym eligibility, parked block, token-based context limits (2026-12-17, Opus 5.5, Mac)

## Shipped
| What | Commit |
|:---|:---|
| Open Gym eligibility + per-athlete Foundations allow | `096d17e` |
| Context rules → tokens; stale Cline/throttling notes out of CLAUDE.md | `409e202` |
| `scripts/list-open-gym-refused.ts` | `c0c329a` |
| Wellpass tab "Blocked first" sort; list skips parked | `8691a35` |
| Parked athletes can't self-book | `285d0d3` |
| activeContext + Feature Overview + this file | close commit |

## 1. Session start
- Pulled 6 phone commits (S442): whiteboard 50.3, 50.4, 51.1 (+ updates) and protocol rule "`!` next to a load = modified flag". S442 has no history file. Deleted merged `ccr-f32f7783-ra6i81`.

## 2. Auto-compact at ~400k → token-based limits
- Chris set `/autocompact` to auto (~400k on 1M models). Old 50/60/70% rule would put the stop point (~700k) past auto-compact → it fires mid-task.
- New rule everywhere (CLAUDE.md, workflow-protocols, activeContext, claude-rules #14, open/close session file, auto-memory): alert 200k + 250k (finish current task), STOP + handoff 300k, critical 350k. Chris checks the real figure with `/context` (typed in the chat box).
- Recommended keeping 400k over 600k (cost per message + accuracy in long contexts); Chris agreed.
- CLAUDE.md: Chris does NOT hit usage limits (app live, minor tweaks); Cline unused for months and not set up (`.clinerules` doesn't exist) → cut to one line.

## 3. Open Gym eligibility (`096d17e`)
- Chris's rule: Member · Athlete App · Wellpass in good standing · no Foundations unless allowed. Decisions (AskUserQuestion): any one of the first three is enough; Foundations allowed per athlete; session type "Open Gym"; non-qualifying athletes see it but are refused.
- `lib/bookingRules.ts`: `isOpenGymType` (normalised name = `opengym`), `meetsOpenGymCriteria` (`membership_types` has `member` OR `athlete_subscription_status='active'` OR `wellpass` and not `wellpass_booking_restricted`), `getOpenGymAllowedIds`.
- `/api/bookings/create`: Open Gym branch replaces the generic Foundations check → 403 "Open Gym ist für dich nicht freigegeben – bitte sprich mit Chris oder Mimi." (never names Wellpass). Coach bookings bypass as before.
- New table `open_gym_allowances` (service-role only, no RLS policies), SQL run by Chris. Same SQL set `workout_titles.open_to_foundations=false` for Open Gym (it was ticked since S430 → every Foundations athlete could book it).
- Members card: "Allow Open Gym" / "Open Gym ✓" next to "Clear for all classes" (via `/api/coach/foundations` POST `{openGym}`); clearing drops the allowance. `/api/bookings/foundations-access` returns `openGymAllowedIds` so `/member/book` shows the lock note only for non-allowed Foundations athletes. Booking Rules page: Open Gym tick-box disabled with a pointer to the Members page.
- Migration file is git-ignored (`*.sql` in .gitignore) — local only, as usual.

## 4. Who is refused (script)
- `scripts/list-open-gym-refused.ts` (read-only, same test as the route, 90-day visit counts). First run 59, after skipping parked 54: 26 ten-card no-app, 13 ten-card + Foundations, 7 Wellpass Foundations, 8 + 2 Wellpass restricted.
- Chris: 10-card holders excluded is fine (they don't do OG); no Foundations allows now (Magdalena/Sermet/Ferdi); Carmine correctly restricted; Amelie Kirch is parked (Amelie Krautwald = Anna's daughter).
- Parked is `members.parked` (boolean), separate from `status` — my first run missed that.

## 5. Wellpass "Blocked first" sort (`8691a35`)
- Wellpass tab already showed red "blocked" per household + per person and "Unblock all (N)", but blocked rows were scattered. New sort: any linked member restricted → top, then A–Z.

## 6. Parked can't self-book (`285d0d3`)
- Before: parking only hid members from lists; booking went through and coaches got "Parked athlete is back".
- Now: `/api/bookings/create` refuses `member.parked` (the booked-for member) with "Buchungen sind für dich gerade nicht möglich – bitte melde dich bei Chris oder Mimi." and sends the existing coach push, reworded "Parked athlete tried to book … (refused). Restart them?". Old post-booking notify block removed. Existing bookings untouched.

## 7. Two classes at an identical time (16.12 16:00)
- Template is fine (Wed Turnen 15:00, K&T 16:00); Turnen 16.12 was moved onto 16:00 as a one-off. Both sessions intact, bookings/scores keyed by session id.
- Verified risks in `useWODOperations.ts`: drag/paste onto that day without a target session keeps the first session at that time and **deletes the others (bookings cascade)**; creating via "+" can overwrite the other class's workout (`.in('time').limit(1)`) and insert a third session (`.maybeSingle()` errors on 2 rows); whiteboard scripts stop with an error.
- Chris chose "offset" (no hardening); he moved K&T 16.12 to 15:55. Auto-memory `project_parallel_sessions_offset_times` updated.

## Learnings
- I first claimed the template had both at 16:00 without checking `session_templates` — corrected. Check the template before blaming it.
- `.sql` files are git-ignored in this repo; don't expect migrations in `git status`.
