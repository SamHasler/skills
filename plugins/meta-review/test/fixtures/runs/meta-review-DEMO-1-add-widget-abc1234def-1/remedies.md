---
schema: "meta-review-remedies/1"
run: "meta-review-DEMO-1-add-widget-abc1234def-1"
decisions:
  pending: 1
  applied: 0
  drafted: 0
  declined: 1
  deferred: 0
---

# Remedies — DEMO-1 — Add widget — abc1234def

| #   | Point | Source                                     | Kind                      | Proposal                                  | Cost per future run   | Effectiveness              | Decision            | Where it went |
| --- | ----- | ------------------------------------------ | ------------------------- | ----------------------------------------- | --------------------- | -------------------------- | ------------------- | ------------- |
| L01 | 1     | [C01](aggregate-by-priority.md#C01) fixed  | lint rule or build config | Lint for unchecked empty lists.           | none at review        | every case in linted files | pending             | —             |
| L02 | 1     | [C03](aggregate-by-priority.md#C03) passed | `settled.md` entry        | List order: stable by construction.      | a few lines per judge | every case the entry names | declined 2026-01-20 | —             |
