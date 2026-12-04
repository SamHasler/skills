# Changelog

## 0.1.1

### Patch Changes

- c95f520: The plugin's description now gives reviewing a commit the same weight as comparing reviewers: run several reviewers at once and get their comments in one list ordered by priority, or compare them to see which found problems worth the tokens it used.

## 0.1.0

### Minor Changes

- 291a2de: First release.

  - The `meta-review` skill runs several judges over one pinned commit in parallel, checks each judge's transcript, and writes `meta-review.md` with each judge's cost, overlap and unique findings, plus the aggregate documents chosen for the run. In auto mode it triages every comment through verifier subagents, makes fix commits, and re-reviews a synthetic squash commit until the reviewed tree and message are what would be pushed.
  - The `auto-meta-review` skill sets a standing trigger that runs `meta-review` in auto mode at a set point in the session.
  - The `meta-review:meta-review-panel` and `meta-review:meta-review-judge` agents run one round of the panel and one judge, each with the tools it must not use blocked.
  - The `meta-review:meta-review-recorder` agent writes each round's `triage.md`, and `remedies.md` or a pending `outcome.md`, from decisions the main session gives it in full, then runs `link-comments.mjs links` and `--check` and validates the front matter with `validate-front-matter.mjs`. The main session decides and the recorder writes, so the format sections are read from disk every round. A round's panel checks the previous round's links first and repairs them when the check fails.
  - A decision the main session made is recorded as `main session (<model> <version>)`, such as `main session (Opus 5.5)`, in `triage.md`'s Decided by column and `meta-review.md`'s Decisions table, so a run shows which model triaged it.
  - Judge scoring ranks judges from the project's settled runs, then its committed `outcome-summary.md`, then an anonymised seed shipped with the plugin.
  - `triage.md`'s Comments table has a Judge column naming and linking the judges that raised each comment, with the aggregate's markers. `scripts/link-comments.mjs links` adds the column and fills it from the aggregate entry, or from the coverage table when the entry lists no judges; `--check` fails on a missing or differing cell and `--dry-run` reports without writing.
  - `scripts/validate-front-matter.mjs` validates the front matter of run files or run folders against the JSON Schemas in `schemas/`, with a line per file or `--json` output, and exits 1 when any run file is invalid or lacks front matter. Its JSON Schema validator, `scripts/json-schema.mjs`, needs no dependency.
  - `triage.md`'s Disposition column takes only the five values in `after-review.md`. `scripts/dispositions.mjs` holds the values and reads the Comments table; `link-comments.mjs links --check` reports any other value as `badDispositions` and exits 1, and `validate-front-matter.mjs` rejects a `triage.md` with any other value or with `dispositions` counts that differ from the table.
  - The verifier brief in `after-review.md` also asks, for a comment describing a scenario, whether the scenario can happen, following the data back to where it is produced.
  - Each round's `triage.md` holds only its own round block, and its header has a `**Previous round:**` line beside `**Next round:**`, so the two links chain every round in both directions without the copies that lengthened late-round files and needed their Result links rewritten. `link-comments.mjs` follows Previous round lines to resolve `round N's` references, and still resolves older files that copied earlier blocks.
  - Auto mode ends the loop after a second message-only round: the fixes are applied and the handover says the last reword was not reviewed by a judge, instead of running a third round.
  - `schema.md` tells a tool that reads run files to read the front matter, whose `schema` value carries the format's version, and lists the few body features that stay fixed: aggregate names and comment anchors, `triage.md`'s Comments table and dispositions, and its Previous and Next round links.
  - An `information-hiding` one-concern prompt judge joins the panel's judges table, off by default, and the judges the published skill can offer without another skill installed.
