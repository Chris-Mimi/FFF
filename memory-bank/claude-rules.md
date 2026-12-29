# Claude Rules — durable conventions promoted from auto-memory

These are project-wide rules that survive account/machine switches because they're committed to the repo. Promoted here from `~/.claude/.../memory/` so they're not dependent on which Mac or Anthropic account a session runs on.

**Source of truth note:** if a rule below conflicts with auto-memory, this file wins (it's git-tracked, auto-memory may be stale or missing).

---

## 🚫 Hard Rules (past incidents — don't repeat)

### Never write to `Chris Notes/AA frequently used files/Notes for next session.md`
**Why:** S304 session-close rewrote this file with a structured handoff doc, silently overwriting Chris's persistent reminder bullets. Recovery required `git show` + manual merge.

**How to apply:** It's Chris's personal notepad — bullets there usually mean nothing to me. Reading is fine; writing/rewriting is not. If a session-close checklist or handoff protocol says to write next-session notes, put them somewhere else (`memory-bank/handoff.md`, activeContext, a dated handoff file). If Chris asks me to add something there, do it; otherwise leave it alone.

### Commit Chris's Notes file when it's modified, even though I never edit it
**Why:** S324 commit pass omitted the file because I conflated "don't edit" with "don't commit". Chris syncs Notes between two machines via git, so omitting it broke that sync.

**How to apply:** "Don't write" applies to the file *contents*, not git operations. If `git status` shows `Chris Notes/AA frequently used files/Notes for next session.md` modified, include it in the close-session commit (typically as `chore: sync Chris's session notes`).

### No silent bulk writes — only modify the row the user is editing
**Why:** S240 incident — bulk modifications without explicit approval damaged production data.

**How to apply:** Never modify DB records beyond the one the user is currently editing without explicit approval. If a fix appears to require touching multiple rows (e.g., a backfill, a bulk update), surface it to the user with the exact scope ("this would update N rows") and wait for explicit go-ahead. Read-only inspection of multiple rows is fine.

### Diagnostic scripts use `SUPABASE_SERVICE_ROLE_KEY`, not anon
**Why:** S323 incident — `scripts/list-wods-with-track.ts` returned an empty set with the anon key because RLS on `wod_section_results` silently blocks anon access. I told Chris there was no data; he pushed back; service-role re-run revealed 23 sessions.

**How to apply:** When writing or running a one-off inspection script that queries RLS-protected tables, use `SUPABASE_SERVICE_ROLE_KEY`. The existing scripts in `scripts/` (e.g. `check-ghost-scaling.ts`) use anon — don't trust their output for tables behind RLS without verifying with service role.

### Supabase queries: always check `.error` — `data: null` is not "no rows"
**Why:** S399 — a diagnostic query selected columns that don't exist on `weekly_sessions` (`session_type`, `workout_name`, `wod_id` — the real one is `workout_id`). PostgREST returned `{ data: null, error: { code: '42703' } }`, but the script only logged `data`, so a hard **column-does-not-exist error looked identical to an empty result**. I wrongly concluded "no sessions exist" and started widening the search when the table was fine.

**How to apply:**
1. **Never infer "empty" from `data == null` alone.** `null` + error = the query *failed*; `[]` + no error = genuinely no rows. Log/inspect `.error` on every one-off Supabase call before drawing a conclusion.
2. **Don't guess column names.** One `select('*').limit(1)` reveals the real schema. This gym's `weekly_sessions` uses `workout_id` (→ `wods.id`), and has no `session_type`/`workout_name` columns.

### Never `.from(growing_table).select()` without a narrowing filter or pagination
**Why:** S349 incident — the 10-card chip on the Members page silently broke because `useMemberData` fetched all 2,019 active bookings in one shot. PostgREST's default response cap is 1,000 rows; the request succeeds with no error, returns the first 1,000 ordered by insert sequence, and the rest are invisible. The chip's math was correct on the data it received; the data was just secretly half of reality. Audit found four more queries with the same shape; two were almost certainly already truncating without producing a noticeable symptom.

**Growing tables to be cautious with:**
`bookings`, `weekly_sessions`, `wods`, `wod_section_results`, `lift_records`, `benchmark_results`, `reactions`, `athlete_achievements`, `programming_plan_items`, **`exercises`** (added S408 — a catalogue, not a log, so it grows slowly, but already at **716/1000** and every read of it is unfiltered. **Swept in S409:** all 11 read sites now go through `fetchAllExercises()` in `utils/fetch-all-exercises.ts`, which pages past the cap. **Use that helper for any new read of this table** — don't hand-roll `.from('exercises').select()`). As of 2026-05-13 the gym has ~2,000 bookings and grows ~330/month, so every one of these tables either has crossed or will cross 1,000 rows within months.

**How to apply** — when writing OR reviewing code that does `supabase.from('<table above>').select(...)`:
1. **Is there a narrowing filter** (`.eq('id', x)`, `.in('member_id', [...])`, `.eq('user_id', authedId)`)? If yes, fine.
2. **No filter?** Then either (a) add `.range(from, from + 999)` in a paginated loop (pattern: see `hooks/coach/useCoachData.ts:fetchWODs` lines ~55-80, ~570-595), or (b) move the aggregation server-side via a SQL view / RPC function.
3. **When to pick pagination vs SQL aggregation:**
   - **Paginate** when the browser genuinely needs the rows (e.g., to walk them and build a Map). Pagination is a 5-line change; same hooks code; data semantics unchanged. Default choice unless the result set is going to be very large (>5,000 rows).
   - **Server-side SQL** when the browser only needs a number / a small aggregate (chip counts, leaderboard rankings, gap-analysis frequencies). DB does the math in milliseconds; result is tiny; doesn't grow with data. Worth a 30-line SQL view migration to remove the bottleneck permanently. Use `supabase.rpc('view_or_function_name', { args })` on the client.
4. **When in doubt, ASK Chris.** Pagination is the safer default if I'm not sure.

**The user-facing explanation, when introducing a SQL view to Chris:** "Today the browser fetches every row and counts in JavaScript. Beyond ~1,000 rows that breaks silently. The fix is to ask the database to do the counting and return just the answer. I'll write the SQL, you paste it into Supabase SQL Editor and run it, then I change the TypeScript to call the new function. Total work for you: one click in Supabase."

**Proactive check on new features.** Whenever I'm about to write a new hook or page that reads from a growing table, run through the checklist above BEFORE shipping. Don't wait for Chris to see the chip break. The bug class is invisible until the table crosses 1,000 rows — by then the wrong data has been rendering for weeks.

**Full audit — 2026-09-01 (S409). Result: CLEAN. Don't repeat this sweep; re-check only if a table's shape changes.**
Counted every public table, then hand-checked every read of the 10 largest.

| Table | Rows | Status |
|:---|---:|:---|
| `notification_log` | 10,068 | Safe — write-only log; the one read is a same-day dedupe (`.eq` + `.gte/.lte`). See retention note below. |
| `bookings` | 4,408 | Safe — every read `.eq`/`.in` on session or member; admin page paginates. |
| `wod_section_results` | 3,611 | Safe — all reads `.eq('wod_id')` / `.in('member_id')`. |
| `lift_records` | 2,346 | Safe — all reads `.eq('user_id')`. |
| `wellpass_weekly_checkins` | 1,579 | Safe — `.in()` + `.range()` loops already in place. |
| `exercises` | 716 | **Fixed S409** — all 11 reads now via `fetchAllExercises()`. |
| `movement_pattern_exercises` | 687 | ~~Safe~~ **Wrong, fixed S452** (727 rows): `.in('pattern_id', <all patterns>)` is the whole table, not a slice. Planner + Workouts now paginate. An `.in()` only counts as a filter if its list is a real subset. |
| `weekly_sessions` | 531 | Safe — date-sliced or `.range()` paginated. |
| `wods` | 529 | Safe — date-sliced; `searchWODs` has a deliberate 2000 cap + `[search-limit-tripwire]` warn at 90%. |
| `benchmark_results` | 362 | Safe. |

**Why `exercises` was the only casualty:** it's the one big table the app wants *in its entirety* (Library popup, Planner, filter dropdowns). Everywhere else the code asks for a slice — one session, one athlete, one week — which is naturally bounded. **That's the tell to look for in new code:** a read with no natural slice is the one that needs pagination.

**Method note:** an automated "no narrowing filter within N lines" scan produced **12 false positives** — all were filtered or paginated, just written across a long multi-line `.select()` so the guard sat outside the window. Read the full statement before believing such a scan. (The S408 audit under-reported for the mirror-image reason: its grep only matched the single-line form and missed 4 sites.)

**For the full reasoning, the kitchen/dining-room analogy I use with Chris, the 7-item scaling-trap map, and the search-UX options:** see `memory-bank/database-and-growth.md`. Read it on demand when a scaling question comes up; don't pull it into every session.

### Documentation filing — use the navigation map, don't litter the project root
**Why:** S349 docs reorg — 21 `.md` files had accumulated at the project root over months (handoff notes, one-shot setup guides, pre-deployment plans) because each session dropped a new file at the easiest location. The root became hard to scan and Chris couldn't tell what was current vs historical. Cleaned up by moving 19 of them to `Chris Notes/Archive/historical root docs/`. Chris is a fitness coach, not an engineer — he should be able to look at a folder and know what's in it.

**How to apply:**
1. **Project root is for the 4 essentials only** — `README.md`, `CLAUDE.md`, `LICENSE`, `WHERE-IS-EVERYTHING.md`. Don't create new root-level `.md` files.
2. **When creating a new doc, decide by audience and lifetime:**
   - **Claude reads it at session start, or on demand for a class of question?** → `memory-bank/`. Lowercase-with-hyphens filename (e.g. `database-and-growth.md`).
   - **User-facing guide for the deployed app?** → `Chris Notes/Forge app documentation/`.
   - **Workflow / git / process help for Chris?** → `Chris Notes/Workflow & Git/` or `Chris Notes/AA frequently used files/`.
   - **Per-session ship log?** → `project-history/YYYY-MM-DD-session-NNN-short-description.md`. Don't put session logs anywhere else.
   - **One-shot doc that won't be re-read** (handoff, migration checklist, etc.)? Skip it — put the content in the relevant project-history entry instead. We don't need another loose file.
3. **When a doc stops being relevant** — move to `Chris Notes/Archive/<topic>/`. Don't delete; git history retains it anyway.
4. **When renaming or moving anything, update `WHERE-IS-EVERYTHING.md`** in the same commit so the map stays accurate.
5. **`WHERE-IS-EVERYTHING.md` (project root)** is the navigation index. If I'm about to create a doc and I'm unsure where it goes, the table in that file answers it.

### `wods.publish_sections` has two writers — never overwrite it wholesale (S410)
**Why:** S410 — Chris entered 12 Sumo Deadlift scores, renamed the workout, re-published it, and the whole section vanished from the scoring modal. The scores were never touched. That column gates whether a section renders in the **coach results modal** and on the **athlete leaderboard**, and two features write it with opposite semantics:

| Writer | Behaviour |
|:---|:---|
| `app/api/score-entry/save/route.ts` | **appends** each scored section, so it renders |
| publish dialog → `app/api/google/publish-workout/route.ts` | **overwrote** it with the coach's ticked sections |

So any re-publish after score entry blanked the appended entry. Renaming a workout is enough to go through the publish flow again.

**How to apply:**
1. **Any new code that writes `publish_sections` must merge, never replace.** Union with the sections that already have `wod_section_results` rows. The publish route does this as of S410.
2. **Diagnostic fingerprint for "my scores disappeared":** compare `wods.updated_at` against the newest `wod_section_results.updated_at` for that wod. A WOD saved *after* its scores is this bug. Both historical occurrences showed it (15:11 vs 15:07; 08:23 vs 08:22).
3. **Before declaring data loss, check whether the rows still exist.** Both times they did — only the visibility flag was gone. Sweeping all 3,726 WSR rows found exactly 2 occurrences, so treat a third as suspicious rather than routine.
4. **⚠️ Still open:** *un*publishing sets `publish_sections: null`, which blinds the coach modal the same way. Deliberately not changed — suppressing athlete visibility is the point of unpublishing — but if a coach reports missing scores on an unpublished workout, this is why.

### An RM section with `scoring_fields` UNSET is not the S385 hazard — don't "fix" it (S410)
**Why:** S410 — an audit found 22 RM-test sections across 555 wods where `scoring_fields.load` isn't `true`, 20 of them holding **137 recorded weights**. I read that as the S385 weight-loss signature and recommended setting `load: true`. **That was wrong, and the "fix" would have made it worse.**

- The edit-cleanup in `useWODOperations` clears `weight_result` only on `oldSf[field] === true && newSf[field] !== true` — a genuine **true → false** flip.
- On all 20 sections `scoring_fields` is **entirely unset**, so `load` is `undefined`, never `true`, and the clear **cannot fire**.
- [useScoreEntry.ts:155-162](../hooks/coach/useScoreEntry.ts#L155-L162) separately **synthesises `load: true`** for any section holding an `rm_test` lift, which is why those weights were always enterable and display correctly.
- The save route's `maskRecord` also skips masking entirely when a section has no `scoring_fields` (`if (!sf) return record`), so weights persist fine.

**How to apply:** the hazard is `load: false` on a section that previously had `load: true` — **not** `undefined`. Setting `load: true` on these sections would move them from a state where the wipe is *impossible* into the only state from which a later toggle-off can wipe them. Leave them alone. `scripts/audit-rm-sections-load-off.ts` re-runs the check and distinguishes the two; a genuine `load:false` on an RM section with weights is the thing to act on.

### Whiteboard score entry: resolve names through bookings, not board layout (S410)
**Why:** S410 entered 72 rows across two weeks. Every session split was confirmed by matching a board block against that session's **confirmed bookings** — and it caught something layout never would have: a block headed `12.1.26` actually contained a **third session from 14.01 09:30**. Board colour groupings did *not* reliably track sessions.

**How to apply:**
1. Build the resolver so it **throws unless a name maps to exactly one confirmed booking in that session**. Never pair by board order or ink colour alone.
2. **A dated block header is not a session boundary.** Ask Chris when a group doesn't match any booking list.
3. **Check the section can hold the board's metrics before transcribing.** S410 hit 18 rows with nowhere to go (a section with only `load, scaling, scaling_2` against a board recording four scores); Chris switched `reps` + `max_time` on and they went in. Same shape as the S396 mid-task field add.
4. **The score columns drift upward against the names on Chris's boards** — about half a row by the bottom. Matching counts end-to-end (19/19/19) plus both ends anchoring is what validates the pairing; ask him to eyeball it.
5. **Linking a whiteboard name to a login profile never creates `lift_records`** — it relabels the WSR rows only, so the score shows on the workout while the athlete's Lifts page stays empty (S410: Nils Weihe, 3 PRs). Run `scripts/check-wsr-liftrecord-parity.ts` after any such link, not just after score entry.

### Coach UI mutations on athlete-owned data must run server-side with service-role
**Why:** S344 incident — `useBookingManagement.handleCancelBooking` ran wsr/lift_records cleanup browser-side using the coach's auth token. RLS hid the athlete's rows from the coach's session, so the cleanup matched 0 rows. The action appeared to succeed (toast fired) but athletes ended up with ghost scores forever — a silent partial-cleanup bug.

**How to apply:** Tables under athlete-owner RLS (`wod_section_results`, `lift_records`, `benchmark_results`, `athlete_achievements`, `reactions`, `personal_activities`, `personal_activity_custom_types`) must be mutated from a server endpoint using `supabaseAdmin` (service-role), not from the browser. Gate the endpoint with `requireCoach()`. Patterns to copy: [app/api/coach/cancel-member-booking/route.ts](app/api/coach/cancel-member-booking/route.ts), [app/api/bookings/toggle-og/route.ts](app/api/bookings/toggle-og/route.ts), [app/api/coach/promote-waitlist/route.ts](app/api/coach/promote-waitlist/route.ts). **Symptom of forgetting:** toast fires successfully, data is unchanged for cross-user rows.

### Coach-only data must NOT be a column on an owner-readable table (S407)
**Why:** S407 — park/block "reasons" were added as columns on `members`. But the members SELECT policy is `auth.uid() = id OR auth.uid() = primary_member_id`, so an athlete can read **their own** row — every column. A *parked* athlete keeps full app access, so they could fetch their own reason via the API/devtools even though the UI never showed it. Column-level hiding is impossible here: coaches and athletes share the Postgres `authenticated` role (the app distinguishes them only by the JWT `user_metadata.role = 'coach'` flag), so a per-column `REVOKE ... FROM authenticated` would block coaches too.

**How to apply:** Any data that must be coach-only (internal notes, flags, scores you don't want the subject to see) goes in a **separate table with a coach-only RLS policy** — `USING ((auth.jwt() -> 'user_metadata' ->> 'role') = 'coach')`, and **no** athlete policy, so non-coaches get zero rows. Pattern shipped: `coach_member_notes` (S407). Writes go through service-role coach routes (best-effort so a note write never fails the parent action); the coach browser read relies on the coach RLS policy. **Never** rely on "the UI doesn't show it" — RLS is the guarantee. **Verify** by reading the table with the anon key: it must return 0 rows even when a row exists. Security holds regardless of the coach policy being subtly wrong (worst case: coaches don't see it — a visible functional bug, never a leak).

### Stripe subscriptions: always collect payment up front, and webhooks must fetch authoritative state
**Why:** S345 zombie incident, two-part. (1) Stripe's default `payment_method_collection: 'if_required'` lets users start a trial without a card. At trial-end there's nothing to charge, leaving the sub stuck in `trialing` forever — 5 zombies accumulated this way before the fix. (2) The `checkout.session.completed` webhook was writing a hard-coded `status='active'` and relying on `customer.subscription.created` to correct it; that secondary webhook can fire BEFORE `checkout.completed` (clobbering trialing→active) or fail to fire at all.

**How to apply:** Any `stripe.checkout.sessions.create()` with `mode: 'subscription'` must pass `payment_method_collection: 'always'` AND `trial_settings.end_behavior.missing_payment_method: 'cancel'` (backstop). Any webhook handler that creates/updates `subscriptions` rows must fetch state via `stripe.subscriptions.retrieve(id)` — never hard-code status. Reconciliation script if drift sneaks in: `scripts/sync-subscriptions-from-stripe.ts`.

### Date + time strings: never `new Date(\`${date}T${time}\`)` or `.toISOString().split('T')[0]`
**Why:** S335 incident — Book-a-Class lock check used `new Date(\`${session.date}T${session.time}\`)` which JavaScript interprets as runtime-local (UTC on Vercel), producing a 2h offset on prod and firing "Class is locked" warnings 2h early. S330 flagged `.toISOString().split('T')[0]` as the same TZ bug class — it shifts local-midnight in Germany (UTC+1/+2) back to the previous day in UTC.

**How to apply:** For session start instants → `sessionStartInstant(date, time)` from `lib/bookingRules.ts`. If you find `new Date(\`${...}T${...}\`)` or `.toISOString().split('T')[0]` anywhere in this codebase, treat it as suspect and replace.

For "today as YYYY-MM-DD" the correct helper **depends on where the code runs** (S393):
- **Browser code** (components/hooks) → `formatDate(d)` from `utils/date-utils.ts`. It uses `getFullYear/getMonth/getDate`, which read the *runtime's* timezone — Berlin in the user's browser, so correct there.
- **Server code** (API routes, `app/api/**`, cron) → `berlinToday()` from `lib/bookingRules.ts`. On Vercel the runtime is **UTC** (no `TZ` env var set), so `formatDate` AND `.toISOString().split('T')[0]` BOTH yield the UTC date there — wrong for the ~2h after Berlin midnight (a record logged at 00:30 Berlin gets dated yesterday). `berlinToday()` formats `new Date()` explicitly in `Europe/Berlin` via `Intl`. **Do not "fix" a server-side date bug with `formatDate` — it's a no-op there.** S393 fixed 6 persisted-date defaults (award / benchmark-results / movement-results) this way.

### Verify before explaining — use the names Chris sees (S416)
**Why:** S416 — I explained 10-card counters with invented terms ("ticked", "written by hand") and guessed mechanisms that the data then disproved (claimed saving the 10-card window would re-break Raffael's card; it fixed it). Chris spent several rounds chasing clarity: "it shouldn't be the case that I am chasing you to communicate clearly with me."

**How to apply:** before answering "why does X happen", query the row / read the code path. Explain with on-screen labels (Sessions Used, Total Sessions, the chip), give the action in his UI, and say "unverified" rather than filling a gap with a plausible story.

### `next build` type-checks `scripts/` — check the exit code (S416)
**Why:** a type error in a one-off script (`scripts/audit-ten-cards.ts`) failed two Vercel deploys; `npm run build 2>&1 | grep …` printed "Compiled successfully" and hid the failure.

**How to apply:** run `npm run build` as a single command (no `>` redirect / `; echo $?` — compound commands cause permission prompts, see below) and require the tool to report success (no "Exit code" error) before pushing. Scripts must type-check like app code.

### One plain command per tool call — no chaining (S422)
**Why:** S422 on the Windows PC — Chris got 7 "allow this bash command" prompts in one session despite `Bash` (project) and `PowerShell` (user) being allowed. Roughly 8 of that session's commands were compound (`a; b` chains, `$(…)` substitution, `>` redirects, `sed -i` on a scratchpad file) — the likely cause; which exact 7 prompted wasn't confirmed. If prompts continue with single commands, look elsewhere.

**How to apply:** one command per Bash/PowerShell call. No `cd` prefix, `&&`, `;`, `|`, `$(…)`, or `>`. Independent commands → parallel tool calls in one message. Need a pipeline or loop → write a script in the scratchpad and run it with one command. Applies on both machines.

**S439 (PC) — real cause found:** the project `.claude/settings.json` blanket `"Bash"` rule was NOT honoured on the PC (even plain `git add`/`git push` prompted; 7 clicks at session close, which also stalled the close while Chris was away). Fix = `"Bash"` in the PC's **user** settings `C:\Users\Chris\.claude\settings.json` (next to `"PowerShell"`) — confirmed no prompt, same session. If prompts return on either machine, check the user-level settings file first. **Also: never Read/Grep outside the project folder on the PC** (`~/.claude`, `%APPDATA%`, session logs) — each one prompts.

### Session-start housekeeping: delete merged cloud-session branches (S433)
**Why:** phone/cloud sessions leave `ccr-*` and `claude/*` branches on GitHub; 7 piled up by S433 while I kept "offering" to delete them. Chris: check every time as a housekeeping rule.

**How to apply:** at every session start, after `git pull`: `git fetch --prune origin`, `git branch -r --merged origin/main`, `git branch -r --no-merged origin/main`. Delete all **merged** `ccr-*` / `claude/*` branches without asking (`git push origin --delete …`), report in one line. **Unmerged** = phone work missing from main → merge first (ask only on conflict), never delete. Leave all other old branches alone.

### Deleting a `wods` row cascades its `lift_records` (S416)
**Why:** copy-over deleted the replaced workout → 12 Back Squat 5RM records vanished with it (21.09). Restored from backup.

**How to apply:** never delete a wod that still has results. Copy-over now moves results first (`/api/sessions/move-results`) and keeps the old wod if anything can't move. Any new delete path must do the same.

### Lifts-modal lift = one set's weight; accumulated totals use an Exercise (S417)
**Why:** Pendlay Row 29.05 load was the total of 3 sets, but the section held a Lifts-modal 5x5 lift, so the coach-modal save wrote "220 kg × 5" Lifts entries (Est. 1RM 247.5) for every athlete with a login — Athlete App or not.

**How to apply:** only `section.lifts` creates Lifts entries (RM and non-RM). Same for variations that would distort the lift's history — e.g. Paused Bench (S418) uses the "Bench Press with Pause" exercise, not the Bench Press lift. A load that is a total must come from the Exercise Library + Load chip. "Has a login" ≠ "has the Athlete App" (`athlete_subscription_status = 'active'`) — check which one a question is about.

### Kids' results are keyed by their member id (S418)
**Why:** family members (kids) have no email/login, so the save route resolved no user and silently skipped `benchmark_results` + `lift_records` — Neo's coach-entered rower time never reached his Forge Benchmarks page. The athlete app shows a kid's profile under their **member id** (parent's "viewing as").

**How to apply:** `resolveUserId()` in `app/api/score-entry/save/route.ts` — auth id via email, else the member id for family members (`primary_member_id` set, no email). Any new writer of athlete-page tables must do the same. No FK blocks it (`benchmark_results.user_id` accepts a member id). `neo@the-forge-functional-fitness.de` is Chris's test account — leave it.

### "Survives hard refresh, cured by clearing site data, fine in Incognito" = saved browser state, not login (S419)
**Why:** the coach tabs went dead three times (S398, S418, S419) and were twice blamed on a corrupted login cookie without evidence; S400 even shipped a middleware "self-heal" for it. Real cause: the muted Athletes filter (saved in localStorage) passed a fresh `[]` into `useCoachData` every render → its effect set new state every render → endless silent re-render → `router.push` never committed.

**How to apply:**
1. That symptom trio points at **localStorage-persisted UI state** first. Ask Chris to type a sub-page address directly: if it loads, the login is fine.
2. Buttons that set state work but `router.push` does nothing + no network traffic + clean console = a **render loop** on that page.
3. **Never pass a fresh `[]` / `{}` literal into a hook whose effect depends on it** — use a module-level constant or `useMemo`.

### Planner movement detection: library names only, no guessing (S419)
**Why:** the detector credited text that was only PART of a library name to the longest library name containing it — "Rings:" → Ring Dip, "L-Sit:" → Wall-sit, "Squats" → Squat Jump, "Bear Crawl" → WB Bear Crawl. Chris: "no guessing" and "I don't want any exercises in the app which are not in the library."

**How to apply:**
1. Never re-add a fuzzy / partial-name match to `utils/movement-extraction.ts`. Allowed: exact library name, its singular/plural, a library name written inside a longer phrase, and acronym tags. **No built-in translations of generic words** — `genericToCanonical` was removed in S428 (Chris: the text should use the library name in the first place).
2. Any change to the detector must be shown old-vs-new across every workout before it ships (pattern: `git show HEAD:utils/movement-extraction.ts` to a temp file, run both, diff per workout). S419 found two hidden dependencies this way (singular text vs plural name; names ending in a bracket).
3. **FitKids Turnen, Eltern-Kind-Turnen and Diapers & Dumbbells are Mimi's own notes — never audit or edit them** (Chris, S426/S428). Audits run with `--exclude "turnen|diapers"`; `rewrite-workout-lines.ts` skips them by default.
4. Abbreviations in workout text are never read — Chris uses them in sentences on purpose. Wrong flags are fixed in the workout text, not by adding rules. Audit: `scripts/audit-movement-false-flags.ts`; backlog: `memory-bank/planner-false-flags-todo.md`.

### Session close only on Chris's cue (S448)
**Why:** S448 — Chris asked "we are at 43% context remaining, should we start a new session?" and I ran a full close (activeContext, project-history, commit, push) without being told, from memory instead of the checklist, skipping its build + backup steps.

**How to apply:** run `Chris Notes/AA frequently used files/2-session-close-checklist.md` ONLY when Chris says "close session" ("checkpoint" → the checkpoint checklist). A question about context or a new session gets an answer + "close now?", nothing else. When it is run: read the checklist first and do every step, incl. `npm run build` and `npm run backup`.

### Trust the user's statements exactly as given
When Chris says something doesn't appear in a workout, it means exactly that — don't invent explanations or assume he's mistaken. He will explicitly say when he's unsure.

### Don't assume when debugging — verify with data
Before asserting a cause, query the actual state (DB, file, logs). The script-anon-key blind spot (above) is a concrete example of why.

### Lift-result data invariants (S385 weight-loss incident)
**Why:** RM-test lift sessions (Back Squat / Front Squat / Pendlay Testing) silently lost athletes' weights and PRs. TWO independent causes, confirmed with data:
- **Weights** (`wod_section_results.weight_result`) — lift sections stored `scoring_fields.load:false`, and the S338 edit-cleanup in `useWODOperations.ts` nulls `weight_result` when `load` flips true→false on save. So editing/renaming a lift WOD wiped every athlete's weight. (Nulled 07-May.)
- **Lift records** (`lift_records`) — wiped by the **April historical lift-import project (S313–S315)**, NOT by any app action. The S315 log states "DB had been reset since S314 import (only 53 records total)." A bulk reset/re-seed during that messy multi-session import destroyed the live-entered class records, then re-seeded from Chris's historical-PR master JSON, which didn't contain the March testing-day results. Confirmed athletes' bookings stayed `confirmed` (the reset touched only `lift_records`), which is why no booking/no-show/cancel path was involved — Chris was right that he removed nobody.

**How to apply:**
1. **RM-test lift sections must always be `scoring_fields.load = true`.** `useWODOperations` forces this on save for any section with an `rm_test` lift — don't remove it. `load:false` on an RM section is a corruption signature.
2. **Never run a destructive bulk op (TRUNCATE / reset / unscoped DELETE / restore-overwrite) on a table that holds live user data** (`lift_records`, `wod_section_results`, `benchmark_results`, `bookings`, …). Imports must be **INSERT-only, deduped, and scoped** (see `scripts/import-athlete-lift-records.ts` — it only inserts). If a reset really seems needed: `npm run backup` first, then scope the DELETE to a `source` filter, never the whole table. This is what failed in April.
3. **`scoreCleanup` (booking removal) must never delete `lift_records`** — defensive, not the cause of the April loss but still correct: a removed person is a no-show with no result, so deleting PRs on removal can only ever fire in error. It clears only `wod_section_results`. Bad records → manual delete-lift on the athlete page.
4. **Detection net:** an RM result in `wod_section_results` (weighted, registered athlete) with no matching `lift_records` row = a silent loss. `scripts/check-wsr-liftrecord-parity.ts` (the integrity check) flags it; run it with the periodic orphan checks. April's loss went unnoticed ~2 months because nothing compared the two tables.
5. **After any historical DB restore, re-check two things:** whiteboard rows for athletes who registered *after* the backup (→ leaderboard duplicates, delete the whiteboard row), and scores entered *after* the backup date (→ missing, manual fill). Recovery-script templates: `scripts/sweep-rm-lift-weight-loss.ts`, `restore-*`, `rebuild-*`.

---

## 🪙 Context Efficiency Hard Rules (Session 285)

Past sessions burned 70%+ context on tasks that should cost 15%. The full rule list is in `Chris Notes/AA frequently used files/Claude open or close session.md`. Summary:

1. **No Explore agent for single-file lookups** — Grep/Read directly. Explore is for 3+ queries or genuinely unknown territory.
2. **No Plan Mode for diagnose-and-delete or single-file tasks** — EnterPlanMode loads heavy tool schemas + writes a plan file. Worth it only for 3+ file implementations.
3. **Targeted reads, not full reads** — Grep first, then `Read` with `offset`+`limit`. Never read 300+ line files when you need 20 lines.
4. **Short agent prompts** — 40 words, not 200.
5. **No TodoWrite for 1–3 step tasks** — TodoWrite is for 4+ step work with distinct phases.
6. **Ask before exploring** if the task is ambiguous — cheaper than guessing wrong.
7. **Never `Read` a utility file without `offset` + `limit`** if it's > 100 lines. `utils/leaderboard-utils.ts` is 638 lines — never read in full.
8. **For "X isn't working" bugs, find the caller before reading the implementation** — Grep the function name first to see every call site, then read only the relevant path.
9. **Don't multi-Read the same file in one session** — three Reads at different offsets means I should have used one Grep with `-A`/`-B` context.
10. **Project-history files: cap at ~150 lines / 5 KB** (matches neighbors in `project-history/`).
11. **activeContext session entries: cap at 6 bullets max** — ship-log, not dissertation.
12. **Don't narrate the diagnostic process** — state the root cause in one sentence and fix it.
13. **Session-start reads are fixed overhead** — count them against the 300k stop point.
14. **Context thresholds are absolute tokens, not % (Dec 2026).** Auto-compact fires at ~400k on 1M-window models. Alert at 200k + 250k (finish current task), STOP + handoff at 300k, critical 350k. A % of 1M would put the stop point past auto-compact → it fires mid-task. My count is an estimate; Chris checks with `/context`. Don't suggest raising the auto-compact limit (cost + accuracy, Chris agreed to keep 400k).

---

## 🚧 Active state worth knowing across sessions

These aren't durable rules but they're load-bearing facts that should survive an account switch. Keep this section trimmed.

- **Push notification debug:** `sendToCoaches` may not match subscription user IDs to coach role; 6 subscriptions exist in DB at last check. Memory: `project_push_notification_debug.md` (if present).
- **Score-save monitoring:** scores were not persisted for 2 sessions on 2026-03-18 after Load 2 feature added. Remind Chris ~Session 226-227 to check for recurrence. Memory: `project_score_save_monitoring.md`.
- **Whiteboard-to-athlete migration:** at launch, run script to link all whiteboard scores to registered athletes using the name mapping in `Chris Notes/Forge app documentation/Athletes booking list`. One-time migration, not ongoing.

---

## When to update this file

- Promote a new auto-memory if it's been the cause of an incident, or it's referenced in 2+ sessions.
- Demote a rule (delete) if it's been baked into code or made obsolete.
- At session close: scan auto-memories saved this session, ask "should this graduate to here?" Catches drift before it accumulates.
