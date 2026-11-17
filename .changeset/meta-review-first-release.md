---
"meta-review": minor
---

First release.

- The `meta-review` skill runs several judges over one pinned commit in parallel, checks each judge's transcript, and writes `meta-review.md` with each judge's cost, overlap and unique findings, plus the aggregate documents chosen for the run. In auto mode it triages every comment through verifier subagents, makes fix commits, and re-reviews a synthetic squash commit until the reviewed tree and message are what would be pushed.
- The `auto-meta-review` skill sets a standing trigger that runs `meta-review` in auto mode at a set point in the session.
- The `meta-review:meta-review-panel` and `meta-review:meta-review-judge` agents run one round of the panel and one judge, each with the tools it must not use blocked.
- Judge scoring ranks judges from the project's settled runs, then its committed `outcome-summary.md`, then an anonymised seed shipped with the plugin.
- `triage.md`'s Comments table has a Judge column naming and linking the judges that raised each comment, with the aggregate's markers. `scripts/link-comments.mjs links` adds the column and fills it from the aggregate entry, or from the coverage table when the entry lists no judges; `--check` fails on a missing or differing cell and `--dry-run` reports without writing.
