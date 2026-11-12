---
schema: "meta-review-triage/1"
run: "meta-review-DEMO-1-add-widget-abc1234def-1"
round: 1
cap: 5
meta_review:
  version: "0.1.0"
  commit: "fedcba9876"
  uncommitted: true
dispositions:
  fixed: 2
  partly_fixed: 0
  separate: 0
  passed: 1
  for_user: 0
fix_commits:
  - "def5678abc"
next_round: null
handed_over: true
---

# Triage — DEMO-1 — Add widget — abc1234def

- **Reviewed:** `abc1234def`
- **Pushed SHA:** `abc1234def`
- **Next round:** none
- **Written by:** the main session, at the user's request
- **Meta-review:** 0.1.0 (fedcba9876, uncommitted changes)

## Rounds

🔁 Round 1 of 5 — DEMO-1 — Add widget — abc1234def

- Why: first review of the commit
- Panel: two judges
- Result: 3 comments, 2 recommended, 1 passed — [triage.md](triage.md)
- Next: one fix commit, then handover

## Comments

| Comment                             | Disposition | Commit, or branch and merge request | Reason and source                          | Decided by   |
| ----------------------------------- | ----------- | ----------------------------------- | ------------------------------------------ | ------------ |
| [C01](aggregate-by-priority.md#C01) | fixed       | `def5678abc` (`fixup!`)             | The empty list now returns early.          | main session |
| [C02](aggregate-by-priority.md#C02) | fixed       | `def5678abc` (`fixup!`)             | The helper moved next to its caller.       | main session |
| [C03](aggregate-by-priority.md#C03) | passed      | —                                   | Verifier: REFUTED; the order is stable.    | main session |
