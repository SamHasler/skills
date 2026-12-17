# Choosing judges

- [Quick selection and run history](#quick-selection-and-run-history)
- [Adding a judge for one run](#adding-a-judge-for-one-run)
- [Making a custom judge a standing option](#making-a-custom-judge-a-standing-option)
- [Appending judges to a run you already did](#appending-judges-to-a-run-you-already-did)
- [Comparing a judge under different models](#comparing-a-judge-under-different-models)
- [Finding more reviewers](#finding-more-reviewers)
- [The commit-message judge](#the-commit-message-judge)
- [Why these defaults](#why-these-defaults) · [Running a fan-out reviewer's parts separately](#running-a-fan-out-reviewers-parts-separately) · [What a judge can read](#what-a-judge-can-read)

## Quick selection and run history

Reply "quick" to the table to run a reduced panel. Documents and the synthesis model are the same as
for "go".

**The Quick default.** With no `quick.md` in the project, Quick is `code-review`, `cohesion` and
`complexity`, plus `blind-spots` when the project has a `blind-spots.md`. Treat it as a starting
point, not a measurement: [`evidence.md`](evidence.md) says where it came from. A project lists its
own default in `<project-root>/.claude/meta-review/quick.md`, which replaces the published one:

```markdown
# Quick panel

The judges a quick review runs in this project.

- `code-review`
- `review-commit-message`
- `cohesion`
```

When you run a quick review with other judges and the project has no `quick.md`, the skill offers
once to save that panel as `quick.md`: in the confirmation read-back in manual mode, at the handover
in auto mode.

The skill drops every commit-message judge when the change is uncommitted, `blind-spots` when the
project has no `blind-spots.md`, and any judge the search did not find. Quick does not backfill: it
runs whatever remains, and the read-back names each dropped judge and why.

The confirmation question marks the Quick set with ⏩, in its own column of the Judges table and on
the "quick" reply line, and estimates the cost of "go" and "quick" from earlier runs: typical (the sum
of each judge's median tokens per run) and high (the sum of the 90th percentiles).

History chooses the panel at every round position, from your own runs. At the start of each run,
whoever is already running follows [`judge-scoring.md`](../skills/meta-review/judge-scoring.md) and
runs [`scripts/score-judges.mjs`](../skills/meta-review/scripts/score-judges.mjs), which does all
the arithmetic: the search subagent in manual mode, the panel subagent in the first quick round of
an auto run, with no separate scoring subagent. Later rounds of an auto run reuse its result, saved
as `scoring.json` in its run folder. The script dispatches nothing, and does two things.

**The script ranks judges for round 1 from settled outcomes.** The script reads the settled
`outcome.md` files already on disk and ranks judges by credited fixes per 100k tokens (a fixed
cluster raised by k judges credits each 1/k), over runs whose panel went beyond the default set. A
judge needs at least two such runs to be ranked. Up to three of the top-ranked judges not already in
the default set are added to it. When fewer than three local runs qualify, it adds the project's
`outcome-summary.md`, then the anonymised seed shipped with the skill,
[`outcome-summary.seed.md`](../skills/meta-review/data/outcome-summary.seed.md). With fewer than
three qualifying runs after that, it keeps the default set and says so. The "quick" line in the table
then shows the default judges and any additions with their figures, followed by one sentence of
provenance, such as "Based on 5 outcome reports from 9 previous meta-reviews."

**The script chooses the judges for every round position from all your runs.** Outcome labelling is
rarely done, but every auto-mode run has a `triage.md` that records what happened to each comment,
so the script reads a run's triage when the run has no settled outcome. A comment that was fixed or
partly fixed counts as a fix, weighted by its priority: an issue 3, a suggestion, question or
commit-message comment 1, a nitpick 0.5. The script scores each judge separately in round 1, in
later rounds whose fix changed the code, and in later rounds that changed only the message, telling
them apart by the reviewed tree. Then:

- **At a later position, a judge is dropped** when its weighted fixes per 100k tokens fall below 40%
  of its own round-1 score, once it has at least 5 runs there. Round 1 is left alone.
- **At any position, round 1 included, a judge is dropped** when, over at least 30 runs there, a
  cautious estimate of its weighted sole fixes per 100k tokens (fixes no other judge in the round
  raised) stays below half the position's median. Below 30 runs the rule does nothing.
- **Every panel keeps at least one message judge**, and a panel that reviews code keeps at least one
  code judge.
- **A dropped judge runs again about one run in five** at that position, so its score stays current.

The script lists each judge added to or dropped from a position since your last run, with the rule,
the figures and the threshold. The skill shows those lines in chat when the round starts, repeats
them in the round's Panel line, and records them in `meta-review.md`. The first time any judge
crosses the removal threshold, the output says so and asks you to backtest the rule on your own data
before relying on it. The reasons for the numbers are in [Why the panel is chosen from the
data](design-decisions.md#why-the-panel-is-chosen-from-the-data).

## Adding a judge for one run

A judge doesn't have to be an installed skill — it can be any prompt handed to a plain agent. If you
ask for "also run a judge that checks X", that becomes another row in the table and its own J-number
for this run, written to its own file exactly like every other judge.

## Making a custom judge a standing option

The above is one-off — it only exists for the run you asked for it in. If you want a prompt offered by
default on every future run instead, add it to `SKILL.md`'s own "Prompt judges" list rather than
asking for it each time.

## Appending judges to a run you already did

Point the skill at the same run's folder — same commit, same run number — and name the extra judge(s)
you want. They get appended as the next J number; nothing gets renumbered, and none of the existing
judge files are touched or re-run.

If instead you want to compare a genuinely different panel, or the same panel at a different model,
that's a new run number, not an addition — it's a separate comparison, not more judges added to this
one.

## Comparing a judge under different models

Each judge's model is a default you can change in your reply to the confirmation question, for
example "go but opus for row 3" (see
[2. Pick your judges, documents and model](how-it-works.md#2-pick-your-judges-documents-and-model)).
Every judge's file and the spend table record the model that actually ran.

To compare one judge under two models, review the same commit again as a new run, with only that
judge's model changed. Both runs saw the same commit and range, so their results can be compared
directly. Once outcome labelling has settled both runs, the
[outcome summary](learning-from-runs.md#the-outcome-summary) records the comparison: its Judges
table has one row per judge and model, and its Head to head table has one row for each judge run on
one diff under two models.

## Finding more reviewers

Whatever's already on your machine may not be all that's worth trying. [`known-review-skills.md`](../skills/meta-review/judges/known-review-skills.md) in
the skill's `judges/` folder catalogues real, installable review skills and plugins beyond that — check there before
assuming the default panel is all there is.

## The commit-message judge

The judges table and the examples above use `review-commit-message`, which checks a commit message
against its diff. It is a separate skill, and it needs `commit-message-criteria` installed beside it.
Without it, use your own commit-message-versus-diff skill in that row, or drop the row.

## Why these defaults

The panel's defaults — the Quick set, the four standing prompt judges, running a fan-out reviewer's
parts separately — are a starting point. The measured figures and the runs behind them are in
[`evidence.md`](evidence.md), so `SKILL.md` doesn't carry them on every run. Your own outcome reports
replace them as they accumulate.

### Running a fan-out reviewer's parts separately

When a review skill fans out into its own sub-agents internally (one per axis, say), the skill has you
give each part the skill's brief by path, with its part named, and run each part as its own top-level
agent, aggregating the results yourself, rather than invoking the skill's own fan-out from the main
session. Token cost is about the same either way. The reasons:

- **Main-thread context.** Invoking the skill loads its whole body into the main session before any
  agent starts. Passing the brief by path keeps every word of it out.
- **Run and re-run each part independently.** One axis can be skipped, or retried alone, and a part
  that dies on a rate limit does not take the other part's finished file with it.
- **The parts survive the session.** Each writes its own file, so a later meta-review can cite them.

### What a judge can read

Claude Code: judges run as the `meta-review:meta-review-judge` agent, whose `disallowedTools` stop it invoking
skills, starting agents, using any MCP tool (so no background-task chips), publishing artifacts,
messaging other agents or changing worktree. Elsewhere, the same rules go in each judge's prompt, and
nothing enforces them. Each judge is given its brief's path and the folders of any skill the brief
depends on (`review-commit-message` depends on `commit-message-criteria`), and reads those as files.
Passing paths rather than pasted text keeps a brief's references to its own files working. Two
scripts check the arrangement:

- **Before the run**, [`scripts/check-references.mjs`](../skills/meta-review/scripts/check-references.mjs) lists any file a
  brief or dependency points to that does not exist, and the confirmation question names it.
- **After each judge**, [`scripts/check-judge-transcript.mjs`](../skills/meta-review/scripts/check-judge-transcript.mjs)
  reads the judge's transcript. A skill or agent invoked, a read in another skill's folder or a read
  of another judge's file means the judge is re-run. A call to a blocked tool with side effects,
  such as a chip, is reported rather than re-run, since it means the agent definition did not take
  effect. A file it failed to open (a failed read) and a Write or Edit call that returned an error (a
  failed write) are reported and noted in the meta-review, not treated as breaches. Claude Code: the
  script reads Claude Code's transcript format. Elsewhere the check is optional, and the meta-review
  records it as "unverified".
