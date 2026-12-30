# Session 454 — password-reset emails, Edit Benchmark scrolling, old checks (2026-12-30, Opus 5.6, Mac)

| Commit | What |
|:---|:---|
| `71a979a` | Edit Benchmark box scrolls on phones when many exercises are linked |
| `5aeb1fb` | Spam-folder hint after requesting a password reset |
| `1da16a3` | Notes (29.12 scores, old checks, reset-email findings) + Chris's notes |
| `254ed7a` | `/auth/reset`: reset landing page on our own domain, works on any device |
| `46e232c` | Dropped the outdated "same browser" hint; documented the setup |

No scores, bookings or schema changed by me. Merged phone branch `ccr-f32f7783-ra6i81` deleted at session start.

## Edit Benchmark box
`BenchmarksTab.tsx` had no height limit and no scrolling, so long exercise lists (12 Days of Xmas) pushed ✕ and Update off the phone screen. Now `max-h-[90dvh] overflow-y-auto`. The Forge box already scrolled. Chris has not confirmed it on the phone yet.

## Password reset (backlog item since S297)
- Tested end to end with info@: arrives in 1 s, SPF/DKIM/DMARC PASS, login works — but it landed in spam. Hotmail: Junk too.
- Tried in turn: German text in the Supabase template, then a link on our own domain instead of `supabase.co`. **Still Junk after both.** Likely sender reputation (low volume), unproven. Repeated unopened tests to one inbox may skew the result. Stopped there; members see a spam hint.
- **`/auth/reset` is worth having anyway:** the old link depended on the requesting browser (PKCE cookie). The new one works on any device (confirmed: requested on the Mac, opened on the phone), and the token is only redeemed on click, so mail scanners can't use it up.
- On failure the page stops and does not go on to `/reset-password`, which would act on whichever account is logged in there (S297 bug).
- The email text lives only in Supabase. Chris still had line 5 (the "same browser" sentence) to replace at close.

## Checks (read-only)
- **29.12 scores:** both classes in. Neo differs from the board file (Sc2, 5 rounds) because Chris corrected it.
- **Old live checks S338–S372:** all four in place in code and data, not viewed on screen.
- **Unbooked 10-card list:** `probe-unbooked-whiteboard-athletes.ts` matches on first names only → 28 hits, probably none real: 6 birthday party 12.06, 4 trials, 16 Thursday 17:25/17:35 sessions with no bookings at all, 2 "Robert". Two questions open with Chris.
- **Videos:** 381 exercises have one; 75 can't play in the app, 30 of them YouTube Shorts. `t=2m` would be read as 122 seconds, but no exercise link uses that format.

## Next
Chris said yes to making the Shorts play in the app, in a new session. `FEATURES.md` was explained, not asked for.
