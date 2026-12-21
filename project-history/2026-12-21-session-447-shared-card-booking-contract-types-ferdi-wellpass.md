# Session 447 — Shared 10-card booking, contract types, Ferdi's Wellpass (2026-12-21, Opus 5.5, Mac)

| Commit | What |
|:---|:---|
| `2c0272f` | Shared 10-card between two adult logins: holder read with the service role |
| `56c2aa8` | Coach-editable contract types, incl. "6 months (paid upfront)" |

Housekeeping: phone boards through 19.12 pulled, merged branch `ccr-f32f7783-ra6i81` deleted.

## 1. "10-card holder not found" (Torben Stoffer)
Torben shares Gloria's card through "Share a card…" (S415). The link was correct (Gloria 8/10). `/api/bookings/create` looked the holder up with the **booker's own login**, and the `members` read rule only shows a login its own row and its family members. Gloria is a separate adult account, so the lookup came back empty.

- S415 only covered the coach side (picker, chip, counting). Self-booking across two adult logins was never tested.
- Checked all 40 sharers: only Torben affected. The rest are kids on a parent's or sibling's card under the same parent.
- Second spot, same cause: the re-read after booking would have shown an outdated number of sessions left. Fixed too.
- Balance display (`ten-card-status`) already used the service role; cancelling relies on the database trigger. No change.
- Safe because the holder id comes from the booker's own row, never from the request.
- **Not tested with a real booking.** Chris got a login link for Torben to try it.

**Correction:** I told Chris that Torben was parked and that booking would fail for that reason. Wrong: his status is `active`. I misread the activeContext line "Stoffer: parked by Chris", which was about an open question, not his member status. Line reworded.

## 2. Contract types (Admin → Memberships)
Chris needed "6 months paid upfront"; the three types were fixed in code and in a database CHECK.

SQL run by Chris (`.sql` files are gitignored, so recorded here):

```sql
CREATE TABLE gym_contract_types (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  months INTEGER NOT NULL CHECK (months BETWEEN 1 AND 60),
  display_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE gym_contract_types ENABLE ROW LEVEL SECURITY;  -- no policies: service role only
INSERT INTO gym_contract_types (key, label, months, display_order) VALUES
  ('full_year_upfront',  '1 year (paid upfront)',   12, 1),
  ('monthly_1_year',     '1 year (monthly)',        12, 2),
  ('six_months_upfront', '6 months (paid upfront)',  6, 3),
  ('monthly_6_months',   '6 months (monthly)',       6, 4);
ALTER TABLE gym_memberships DROP CONSTRAINT gym_memberships_contract_type_check;
ALTER TABLE gym_memberships ADD CONSTRAINT gym_memberships_contract_type_fkey
  FOREIGN KEY (contract_type) REFERENCES gym_contract_types(key);
```

Decisions:
- **Length can't be edited after adding** — it would contradict the end dates of existing contracts.
- **Deleting a type in use is refused by the foreign key**, so old contracts keep their label (expired and cancelled ones count too).
- New types get a `custom_<uuid>` key and sort after the built-in ones.

New: `app/api/coach/contract-types/` (list, add, rename, delete), `components/coach/admin/ContractTypesModal.tsx`. The list and the "Memberships Due" banner take the label from the joined row. I didn't click through the screens. The closing backup held 3 memberships, up from 2 before the change.

**Known edge, not changed (existed before):** a start date at the end of a month can roll over (31 Aug + 6 months → 2 March, not 28 Feb).

## 3. Ferdi Karaaslan's Wellpass
The 17.12 sync had already created his own Wellpass entry and linked him by name. The manual link to Anna's pass (S436) stayed next to it, so he was on both. Removed that one link; each now has only their own. Neither is blocked or gets flagged (under 4 weeks of data in the window, so in grace).

**Learning:** the sync adds a member's own Wellpass but never removes a manual link. When someone with a manual link gets their own pass, the old link must be removed by hand.

## Next
Exercise descriptions: Core, Abs & Isometric Holds (95). Ask once whether Torben's booking worked. Wellpass comparison script still to run.
