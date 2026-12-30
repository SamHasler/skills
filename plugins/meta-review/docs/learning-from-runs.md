# Learning from runs

- [Outcome labelling](#outcome-labelling)
- [The outcome summary](#the-outcome-summary)
- [Creating your repo's blind spots file](#creating-your-repos-blind-spots-file)
- [Recording settled comments](#recording-settled-comments)
- [Front matter in run files](#front-matter-in-run-files)

## Outcome labelling

Outcome labelling produces the `outcome.md` that judge scoring reads. It runs only when you ask for it or approve
it; no meta-review run starts one, and the confirmation round does not offer one. The skill proposes
one when it becomes useful, at the end of a run:

- For your own unpushed commit, once the recommended comments are fixed, the skill proposes
  outcome labelling as a step for you to approve. The landing point is the branch tip.
- For someone else's code review, with comments posted to it, the skill writes `outcome.md` with
  `Status: pending` and the review reference (only when no `outcome.md` exists or the existing one is
  pending; a settled or abandoned one is never overwritten), and gives you the request to paste once the review
  merges, such as "When !123 merges: `follow up meta-review-PROJ-123-mr1-<SHA>-1`".

To follow up one or more earlier runs, ask: "follow up `<run folder name>`", for example
`meta-review-PROJ-123-mr2-b-abc1234def-1`. The skill looks up the run's MR or PR with `glab` or `gh`
(read-only). An open review has not landed, so it stops. A merged one supplies the landing point. A
closed, missing or inconsistent one is put to you: which reviews replaced it, or whether the run was
abandoned, which marks it `Status: abandoned` and stops it being checked. With no host CLI, the
labelling agent searches git itself. A `standard`-tier subagent then follows
[`outcome-labelling.md`](../skills/meta-review/outcome-labelling.md): it finds where the reviewed change ended up, marks
each cluster fixed, not fixed or unclear, and records the result per judge, with the brief version and
model that judge ran under. A run's `triage.md` tells it where to look, but it judges each comment by
the code, not by what the session said it did. The subagent then looks at escaped defects, fixes no judge raised
and passed comments that were fixed anyway, proposes cheaper checks for them in `remedies.md`, and ends
its report with a Learning table for you to approve row by row.

## The outcome summary

`outcome-summary.md` sits beside `blind-spots.md` in `<project-root>/.claude/meta-review/` and is meant
to be committed. The file keeps the figures from the project's settled runs — no comment text, file names or
code — so judge scoring has history in a fresh clone, a new worktree, or for a teammate with an empty
artefact root. `score-judges.mjs summary` writes it from the local `outcome.md` files, merged with the
rows already in it by run id, in three tables: **Runs** (one row per judge per run), **Judges** (one
row per judge and model) and **Head to head** (one judge on one diff under two models).
[`judge-scoring.md`](../skills/meta-review/judge-scoring.md) gives the columns. By default the skill offers to write it after
outcome labelling; the "Outcome summary" setting changes that.

## Creating your repo's blind spots file

You don't write this by hand up front. The first time the skill needs it and your project doesn't
have one yet, it offers to copy its own template to `<project-root>/.claude/meta-review/blind-spots.md`
— that's the starting point, and it's intentionally empty of real entries.

The file grows on its own after that: whenever something the whole panel of judges missed gets caught
later — by CI, a human reviewer, or production — the synthesis step works out _why the whole panel
missed it_ (the general mechanism, not just that one instance) and appends an entry.

Nobody writes these speculatively. Every entry starts as a real miss on a real change, caught after
the fact, converted into a mechanical trigger → check → why note.

## Recording settled comments

A repository can keep `<project-root>/.claude/meta-review/settled.md`, the counterpart of the blind
spots file for comments that should stop appearing. Each entry gives a comment pattern, the
repository's norm or reason for not acting on it, and the runs that passed it. Every judge is told
the file's path and not to raise a comment that matches an entry. Synthesis drops a matching comment
and says in `meta-review.md` which judge raised it and which entry it matched, so a wrong match can be
seen. The template [`settled.md`](../skills/meta-review/templates/settled.md) in the skill's `templates/` folder shows the shape. If the file is absent the skill
carries on without it and does not offer to create it: entries are meant to come from learning
points, with the user's approval, not from a first run.

## Front matter in run files

`meta-review.md`, each judge file, `triage.md`, `outcome.md` and `remedies.md` start with YAML front
matter: the run's ids, SHAs, dates, models, token counts and comment counts as typed values, so a
script can read a run without parsing its tables and prose. Each block only repeats values the body
states, is written by the agent that writes the body, and holds `null` for anything not yet known.
[`run-files.md`](../skills/meta-review/run-files.md) lists every field, and
[`schemas/`](../skills/meta-review/schemas/) holds a JSON Schema for each file. `score-judges.mjs`
reads the front matter first and falls back to the body. `meta-review.md`'s `support[]` and `tokens`
fields count the judges, synthesis and the support agents, which include the panel, search and
recorder subagents that the main session records after each returns
([`scripts/add-support.mjs`](../skills/meta-review/scripts/add-support.mjs)); only the main session
itself, the triage verifiers and the labelling agents are left out. Judge scoring adds a support
agent's tokens to the judge it served, and a run-level row (panel, search, recorder) to no judge.
`reviewed.dependencies` and `reviewed.gates` record whether the judges had installed dependencies
linked in and which gate results they were given, written by
[`scripts/write-front-matter.mjs`](../skills/meta-review/scripts/write-front-matter.mjs), so that
runs can be compared on how they ran; `null` there means not recorded. The same script writes each
aggregate's front matter: its comment counts and what was reviewed, so a tool that shows a round's
comments needs only the aggregate. `scripts/check-aggregate.mjs` checks it.
[`scripts/add-front-matter.mjs`](../skills/meta-review/scripts/add-front-matter.mjs) adds front
matter to runs made before the skill wrote it, putting in only what it can parse exactly from each
body; run it with `--dry-run` first to see what it would write.
[`scripts/validate-front-matter.mjs`](../skills/meta-review/scripts/validate-front-matter.mjs)
checks the front matter of run files against those schemas, for any run files or run folders it is
given, and exits 1 when one is invalid. A tool that reads runs should read the front matter, not the
body: `run-files.md` says which parts are versioned and which few body features stay fixed.
