---
schema: "meta-review-triage/1"
run: "meta-review-DEMO-3-links-cccc222ddd-2"
round: 2
cap: 5
meta_review: null
dispositions:
  fixed: 1
  partly_fixed: 0
  separate: 0
  passed: 2
  for_user: 0
fix_commits: []
next_round: null
handed_over: false
---

# Triage — DEMO-3 — links — cccc222ddd C01

- **Reviewed:** `cccc222ddd`
- **Next round:** none

## Rounds

🔁 Round 1 of 5 — DEMO-3 — links — aaaa111bbb

- Why: first review of the commit
- Result: 4 comments, 2 recommended, 2 passed — [triage.md](../meta-review-DEMO-3-links-aaaa111bbb-1/triage.md)
- Next: fix C01, pass C04

🔁 Round 2 of 5 — DEMO-3 — links — cccc222ddd

- Why: the fix for round 1's C01
- Result: 3 comments, 2 recommended, 1 passed — [triage.md](triage.md)
- Next: handover

## Comments

| Comment       | Disposition | Commit | Reason and source                                                  | Decided by   |
| ------------- | ----------- | ------ | ------------------------------------------------------------------ | ------------ |
| C01           | fixed       | —      | Same as Round 1's C04, and see `C01` in code and "C01" in quotes. | main session |
| C03           | passed      | —      | Raised again; [C01](aggregate-by-priority.md#C01) covers it.       | main session |
| C02           | passed      | —      | Anchor missing; round 1's C09 has none either; round 7's C01 too.  | main session |

> C01 in a quotation stays as it is.

```text
C01 in a code block stays as it is.
```
