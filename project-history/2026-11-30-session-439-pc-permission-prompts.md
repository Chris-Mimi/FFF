# Session 439 — PC permission prompts (2026-11-30, Opus 5.5, Windows PC)

## Shipped
| What | Commit |
|:---|:---|
| Explicit `Bash(git fetch/pull/reset/clean/diff/log/ls-tree/branch/push origin --delete:*)` allow rules in `.claude/settings.json`; claude-rules note | `c2522a9` |
| activeContext + this file | close commit |

## 1. Session start on the PC
- Local HEAD was S423 (`9fc5e9d`); working tree a stale Synology mix. Checked before resetting: `Chris Notes/AA frequently used files/` identical to origin; every untracked file already on origin. → `git reset --hard origin/main` (S438, `80f7bf5`), `git clean -fd`.
- `nul` (Windows reserved name) can't be deleted by git — harmless, ignore.
- No `ccr-*` / `claude/*` branches on origin.

## 2. Permission prompts (Chris: "4 times, never on the Mac")
- Settings verified: project `.claude/settings.json` allows blanket `Bash`; VS Code `claudeCode.initialPermissionMode: acceptEdits` still set on the PC. All commands were single (S422 rule followed).
- I can't see which calls prompted — only results. Likely the PC-only sync step (`git fetch --prune`, `git reset --hard`, `git clean -fdn`, `git clean -fd`), which never runs on the Mac.
- Fix: explicit git prefix rules. **Unverified** — if they still prompt, it's a built-in destructive-command check; then change the PC routine.
- **My mistake:** while diagnosing I read `~/.claude/settings.json`, the auto-memory file, grepped `%APPDATA%` VS Code settings and tried to grep the session log → 2 more prompts, Chris rejected the last. Rule added: never Read/Grep outside the project on the PC.

## 3. Question answered
- Exercise library Description box: `maxLength={1000}` in `components/coach/ExerciseFormModal.tsx:701`, no visible counter. (Video URL 500, name fields 100.)

## Learnings
- Diagnosing prompts by reading files outside the project creates more prompts — reason from the transcript instead, or ask Chris which commands showed the dialog.
