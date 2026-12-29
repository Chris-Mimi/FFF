# Session Close Checklist

**Use this for:** clean session close with plenty of context remaining (< 50-60%) — you want to wrap up and **start fresh tomorrow**. Bumps the session number, rewrites the Next Session Kickoff section, creates a `project-history/` file.

**Do NOT use this for:**
- **Mid-chat checkpoint** — when Chris wants to ship work + redeploy + keep coding in the same chat, use [`1-mid-session-checkpoint-checklist.md`](1-mid-session-checkpoint-checklist.md). Running the full close mid-chat fragments the log into two project-history files for one session.
- **Emergency handoff at 70%+ context** — paste the prompt from [`handoff-prompt.md`](handoff-prompt.md) instead. It produces a structured handoff doc without the memory-bank/history ritual (which is expensive in a bloated session and should happen in the fresh one).

**Cue phrase:** Chris says "**close session**" → run this. Chris says "**checkpoint**" → run [`1-mid-session-checkpoint-checklist.md`](1-mid-session-checkpoint-checklist.md) instead.

**Never run this unprompted (S448).** If context is getting high, say so and ask "close now?" — a question about context or a new session is not the cue. When the cue comes, read this file first and do every step.

**One plain command per tool call** — no `|`, `&&`, `;`, `>` (they cause permission prompts, S422).

---

## Order of Operations (CRITICAL)

### 1. Pre-Check: Terminal Locks & Sync
- [ ] Check no background processes (`npm run dev`, `vite`, `nodemon`) are locking the DB or JSON files. Kill if needed — prevents corrupted backups.

### 2. Review Uncommitted State (plan BEFORE staging)
- [ ] Run `git status` **once** at the start. Plan the entire commit split before touching `git add`.
- [ ] Default: **single commit**. Split only if there's a clear reason (e.g. unrelated workstreams, one should land without the other).
- [ ] Flag anything experimental that should NOT be committed yet.
- [ ] Before using `git add -f <dir>/`: check `.gitignore` + `git status <dir>/` to see what's actually inside. Force-adding a gitignored directory can pull in hundreds of untracked historical files.

### 3. Update Memory Bank
- [ ] Update `memory-bank/activeContext.md`:
  - Bump version + date.
  - **Rewrite the "⚡ Next Session Kickoff" section near the top** — first action, files to open first, open questions, landmines. This is the "first 5 minutes of tomorrow" doc; keep it short.
  - Add this session to "Current Status (Last 5 Sessions)" block.
  - Remove the 6th-oldest session entry (detailed history lives in `project-history/`).
  - Update "Next Immediate Steps" list.
  - Update "Known Open Issues" if new bugs discovered.
- [ ] **Keep `activeContext.md` under ~120 lines** — replace the old Kickoff, never stack a new one on top. One or two lines per session; detail → `project-history/`.
- [ ] **New landmine or "how this feature behaves" rule** → the matching section of `memory-bank/feature-rules.md`, not activeContext.
- [ ] **Do NOT edit `Chris Notes/AA frequently used files/Notes for next session.md`** — that's Chris's personal notes file. (Changed in S321; was previously step #3.) **But DO include it in the commit if `git status` shows it modified** — both machines sync it through git (S324).
- [ ] **Auto-memory → claude-rules:** scan auto-memories saved this session; promote any that came from an incident or will matter on the other machine to `memory-bank/claude-rules.md` (auto-memory doesn't sync between machines).
- [ ] **Leftover working files:** decide on purpose — delete or keep — e.g. drafts files in `memory-bank/`, one-off scripts. Scratchpad files can be ignored. Don't leave untracked files piling up.

### 4. Create Project History File
- [ ] Create `project-history/YYYY-MM-DD-session-XXX-description.md`
  - Accomplishments, logic decisions, rejected alternatives, major learnings.
  - This is where the nuance that doesn't fit in activeContext goes.
  - **Size target: ~150 lines / 5 KB**, matching neighbors in `project-history/`. If you're writing a design doc, you've gone too far — trim.

### 5. Update Feature Overview (if applicable)
- [ ] If a new user-facing feature shipped: add an entry to `Chris Notes/Forge app documentation/Forge-Feature-Overview.md`. Written with launch-publicity / user-manual framing in mind.

### 6. Verify Production Build ⚠️ BEFORE BACKUP
- [ ] Execute: `npm run build` (plain, no pipe) — runs the same lint + type-check pass Vercel uses. Continue only if the tool reports success; a cut-down `| tail`/`| grep` output once showed "Compiled successfully" while the type check failed (S416). Catches `prefer-const`, unused vars, type errors, etc. that `next dev` skips silently.
- If errors: fix them, re-run, **do not proceed** until clean. (Session 326 incident: an S325 `let`/`const` warning blocked Vercel deploy for two pushes because nobody ran `npm run build` before pushing.)
- Warnings are OK to defer (they don't block Vercel) but worth noting in activeContext if they accumulate.

### 7. Run Database Backup ⚠️ BEFORE GIT
- [ ] Execute: `npm run backup` (plain, no pipe) — check the last lines say "ALL BACKUPS COMPLETED SUCCESSFULLY".
- Auto-discovers all public tables via `get_public_tables()` RPC (Session 95), so the schema list stays current automatically.
- **Backups are local-only restore points.** `backups/` is in `.gitignore` — do NOT force-add it. The JSON files exist on disk as a safety net; restore via `scripts/restore-from-backup.ts` if needed.

### 8. Stage Changes (Deliberate, Not Blanket)
- [ ] Prefer named-file staging: `git add path/to/file1 path/to/file2 ...`
- [ ] `git add .` only after an explicit `git status` review — never as a reflex.
- [ ] Never stage `.env*`, credentials, large binaries, or anything in `/tmp`.
- [ ] **If splitting commits:** stage + commit each group back-to-back in a single message's tool calls when possible, instead of `status → stage → commit → status → stage → commit`. Each `git status` between commits re-dumps the file list — adds up fast.

### 9. Commit
Use the session-prefix pattern from recent git log:

```
<type>(session-XXX): <short subject>

<optional body>

<current model's attribution line, as given in the session's system reminder>
```

- `<type>`: `feat` | `fix` | `refactor` | `docs` | `chore` | `test`
- `XXX`: current session number (check activeContext version or last commit).
- Subject: imperative mood, specific (*what* changed and *why*, briefly).

### 10. Push
```bash
git push
```

---

## Verification Checklist

- [ ] activeContext **Next Session Kickoff** section rewritten (points to tomorrow's first action)
- [ ] activeContext memory bank updated (version bumped, Last 5 Sessions, Next Immediate Steps)
- [ ] Project history file created
- [ ] Feature overview updated (if applicable)
- [ ] **Production build passes** (`npm run build` clean — no Vercel surprises)
- [ ] Backup completed successfully
- [ ] Commit message follows `type(session-XXX):` pattern
- [ ] All changes committed (backups stay local — never committed)
- [ ] Chris's Notes file included if modified; auto-memories reviewed for claude-rules; leftover working files dealt with
- [ ] Pushed to GitHub
- [ ] Both accounts synced (if working across Mimi/Chris accounts)

---

## Common Mistakes to Avoid

- ❌ **Pushing without `npm run build` first** — `next dev` skips the production lint pass; Vercel will fail on `prefer-const`, unused vars, etc. (Session 326 incident).
- ❌ **Committing before backup** — the backup is the restore point for everything this session changed in the DB; take it first.
- ❌ **Closing without the cue** — only on "close session" (S448).
- ❌ **Skipping project history** — nuance gets lost in activeContext's 5-session window.
- ❌ **Generic commit messages** — no session number, no specifics.
- ❌ **Bloating activeContext.md** — keep only last 5 sessions; older detail → `project-history/`.
- ❌ **Reflex `git add .`** — review `git status` first; silent bulk stages have bitten before (Session 240 incident).
- ❌ **Force-adding gitignored directories** without checking scope first — `git add -f backups/` pulls in every untracked file under it, often hundreds (Session 304 incident).
- ❌ **Writing a design doc in `project-history/`** — target ~150 lines / 5 KB, match neighbors.
- ❌ **Multiple commits by default** — prefer one commit unless there's a clear reason to split. Each extra commit costs an extra status+stage round-trip.
- ❌ **Running this checklist at 70%+ context** — use `handoff-prompt.md` instead; the memory-bank update is too expensive in a bloated session.
