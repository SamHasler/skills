# Meta-review

- [What it does](#what-it-does) · [Requirements](#requirements) · [Markers](#markers)
- [The flow](#the-flow) · [1. Pin a commit](#1-pin-a-commit) · [2. Pick your judges, documents and model](#2-pick-your-judges-documents-and-model) · [3. The panel runs](#3-the-panel-runs) · [4. Triage, fixes and handover](#4-triage-fixes-and-handover)
- [Skipping the back-and-forth](#skipping-the-back-and-forth)
- [Auto mode](#auto-mode) · [A minimal standing instruction](#a-minimal-standing-instruction) · [A fuller standing instruction](#a-fuller-standing-instruction) · [Variants](#variants)
- [Re-reviews and the synthetic squash commit](#re-reviews-and-the-synthetic-squash-commit)
- [Front matter in run files](#front-matter-in-run-files)
- [Settings](#settings)
- [Quick selection and run history](#quick-selection-and-run-history) · [Outcome labelling](#outcome-labelling) · [The outcome summary](#the-outcome-summary)
- [Adding a judge for one run](#adding-a-judge-for-one-run)
- [Making a custom judge a standing option](#making-a-custom-judge-a-standing-option)
- [Appending judges to a run you already did](#appending-judges-to-a-run-you-already-did)
- [Finding more reviewers](#finding-more-reviewers)
- [Creating your repo's blind spots file](#creating-your-repos-blind-spots-file)
- [Recording settled comments](#recording-settled-comments)
- [The commit-message judge](#the-commit-message-judge)
- [Design decisions](#design-decisions) · [What runs in subagents](#what-runs-in-subagents) · [What stays in the main session](#what-stays-in-the-main-session) · [Why child sessions are optional](#why-child-sessions-are-optional) · [Why a recorder writes the run files](#why-a-recorder-writes-the-run-files) · [Why each `triage.md` holds only its own round block](#why-each-triagemd-holds-only-its-own-round-block) · [Why a second message-only round ends the loop](#why-a-second-message-only-round-ends-the-loop) · [Why auto mode throttles itself](#why-auto-mode-throttles-itself) · [Why triage uses verifiers](#why-triage-uses-verifiers)
- [Why these defaults](#why-these-defaults) · [Running a fan-out reviewer's parts separately](#running-a-fan-out-reviewers-parts-separately) · [What a judge can read](#what-a-judge-can-read)
- [Why the pinning rules exist](#why-the-pinning-rules-exist) · [Why `git stash create`](#why-git-stash-create) · [Why check for a superseded commit](#why-check-for-a-superseded-commit)

This skill runs several reviewers — "judges" — over the same commit in parallel, then compares what
each one actually found. The point isn't the review itself; it's finding out which reviewers are
worth their tokens and which ones you could drop.

## What it does

You point it at a commit. The skill fans a handful of reviewers out over that exact same diff — real review
skills, if you have any installed, plus a few bare prompts — and has each one write its full review to
disk. Once they're all back, a synthesis step clusters their findings, flags where they disagreed, and
produces a `meta-review.md` that shows cost per judge, what overlapped, and what each judge uniquely
caught. From there you can also get a posting-ready set of comments, everything unabridged, just the
disagreements, or a one-line index — whichever you actually need.

Two runs are never comparable unless every judge saw the same commit and range, so a lot of the
skill's care goes into pinning that down before anything is spent.

## Requirements

- **git**, run from a POSIX shell: bash, zsh, or Git Bash on Windows. The skill's commands use
  `cut`, `tail` and pipes.
- **ripgrep** (`rg`), for the searches the skill and its subagents run.
- **Node 18 or later**, for the scripts in [`scripts/`](scripts/).
- A harness that can start subagents. Claude Code is the one the skill was built in; the parts that
  rely on it are labelled "Claude Code:" in the skill's files, each with what to do elsewhere.

## Markers

The skill uses four markers of its own, the same in chat and in every file it writes:

- 🙋‍♂️ — a comment recommended for posting, or for acting on;
- 🙈 — a comment passed, praise included;
- ⏩ — a judge in the Quick set, and the "quick" reply;
- 🔁 — a round block in auto mode.

## The flow

### 1. Pin a commit

Everything downstream depends on this. If the branch has already moved on, or the change is still
uncommitted, the skill puts it somewhere stable first — for uncommitted work it uses `git stash
create` to get a real SHA without touching your working tree or the shared stash.

The skill then names the run, so every document says which piece of work the SHA belongs to. The run
name is `<TICKET> — <SLUG> — <SHA>`, for example `PROJ-123 — MR2 B — abc1234def`. The slug comes from
the branch name, without your user prefix and the ticket prefix. If your branches carry a merge
request slug such as `mr2-b`, it is shown as `MR2 B`; the convention is optional. A branch with no
such slug adds its short description only when the ticket already has more than one branch, or an
earlier run was made from a different branch; otherwise the name is the ticket and SHA. With no
ticket, the slug is the short description. The run folder is the name made safe for a path, with the
round number added: `meta-review-PROJ-123-mr2-b-abc1234def-1`. The first line of the confirmation
question shows the proposed name for you to correct. Folders from before this scheme, named
`meta-review-<SHA>-<N>`, still count as runs.

Before any judge is dispatched, the skill writes a probe file into the run folder with the Write
tool, the tool the judges write with, and deletes it. If the write fails, it stops and gives you the
path and the error. A script is not used for the probe, because a guard on the Write tool would not
stop a script, and a script probe could pass while every judge's write failed.

### 2. Pick your judges, documents and model

The question is one round, not three — judges, the documents you want, their grouping, and the synthesis
model are all asked together, before anything is dispatched.

You'll see a table like this:

| #   | Run | Model  | Judge                   | Description                         |
| --- | :-: | ------ | ----------------------- | ----------------------------------- |
| 1   | ✅  | Haiku  | `review-commit-message` | the message against the diff        |
| 2   | ✅  | Sonnet | `code-review`           | correctness of the diff             |
| 3   | ✅  | Sonnet | `blind-spots`           | this diff against past panel misses |
| ... |     |        |                         |                                     |
| 15  | ❌  | Haiku  | `markdown-lint`         | link/anchor/table structure         |

`Run` is whether that row is included by default — you can override any of them in your reply.
`Model` is a default suggestion, also overridable per row. Rows are grouped: commit-related first,
then skills that review the diff against something external, then a set of one-concern prompt judges
(readability, coupling, and so on), then linting judges last.

**Linting judges are never on by default.** If you do pick one alongside other judges, it runs
_first_, as a gate — before any of the expensive judges are dispatched. If it fails, you're asked once
whether to stop there or carry on into the full panel anyway. That way a change that doesn't even lint
clean doesn't also burn a full review. Once past that gate (or if there was none), the rest of the
panel doesn't all fan out at once either — judges are batched and run cheapest-model-first, one tier
at a time, so a usage limit hit mid-run loses as little already-finished work as possible.

Straight after the judges table, in the same message, comes a second table for **"Which summary
documents should this run produce?"**:

| #   | Name           | Output | Grouping                      | Description                                                        |
| --- | -------------- | :----: | ----------------------------- | ------------------------------------------------------------------ |
| S1  | `meta-review`  |   ✅   | —                             | which judge found problems worth the tokens it used, and the spend |
| S2  | `aggregate`    |   ✅   | by priority (or by file/line) | reworded, posting-ready comments                                   |
| S3  | `everything`   |   ❌   | by priority (or by file/line) | every judge's full text, unabridged                                |
| S4  | `adjudication` |   ❌   | by priority (or by file/line) | only the clusters judges disagreed on                              |
| S5  | `index`        |   ❌   | by priority (or by file/line) | one line per cluster, no body                                      |

`S1` and `S2` are the defaults: just saying "yes" produces those two files. If you deselect `S1`, the
spend tables it would have carried go at the end of whichever other document is written. `S3`'s text
isn't literally verbatim throughout — a judge's own cross-references get rewritten to the finding
number they now mean — but is otherwise untouched.

A third, one-row table gives the model for synthesis:

| Model  | Task                                                 |
| ------ | ---------------------------------------------------- |
| Sonnet | Synthesis subagent that writes all summary documents |

The tables always show familiar model names such as Sonnet or Haiku. Behind the scenes the skill
works in four size classes (most capable, strong, standard, cheapest) and maps each to the newest
model of that class your tool offers, so the skill keeps working as new models arrive. The mapping
lives in one table, in `SKILL.md`'s "Models" section, and every subagent the skill starts is given
its model explicitly. The run uses the newest version of each named model unless you name a version
in your reply.

Reply with something like "go" to accept every default across all three tables at once — judges,
documents, grouping and the synthesis model together. Examples of overriding just one part:
"go, call it MR2 D" (the run name's slug, shown on the question's first line), "all but 3" or
"1-2, 5" (judge rows), "go but opus for row 3" (one judge's model), "go but sonnet 4.6
for row 7" (an exact version), "go plus S3" or "go but just S2 and S4" (which documents), "go but opus
for synthesis" (the synthesis model). The skill reads these generously and will read back what it
understood if your reply is ambiguous.

The files record what actually ran. Each judge's file, the meta-review and the spend table give the
model's name, its exact ID and the size class that was asked for, for example Sonnet 5
(`claude-sonnet-5`) [standard]. Each agent reports its own ID, because the run's notifications give
token counts only. If an agent cannot say, the file reads "not reported", and if the model that ran
differs from the one requested, the meta-review points it out. `meta-review.md` also has a
**Decisions** section: the run name, the panel, each model, the documents and the settled decisions
passed to judges, each with who decided it — you, the main session (named with its model, such as
`main session (Opus 5.5)`), judge scoring or synthesis.

**Why tables instead of a menu:** a multi-select prompt caps at four options per question, which a
panel routinely exceeds, and it can't pre-tick a recommendation — so the recommended set would have to
be spelled out in the option labels anyway. A table has no cap on rows, copes fine with odd
combinations like "go plus 15", and leaves the whole slate visible while you decide.

In auto mode there is no question: the skill picks the panel itself (Quick by default, or the
commit-message judges alone for a small refactor or rename) and says which and why.

### 3. The panel runs

Once the run folder is known to be writable, the main session hands the run to one
`meta-review:meta-review-panel` subagent. The panel runs judge scoring in auto mode, starts the judges as
`meta-review:meta-review-judge` subagents in parallel, checks each judge's transcript, and starts one synthesis
subagent to write the documents. The panel returns only the run folder, the paths of `meta-review.md` and
the aggregate, a line of counts and synthesis's report. The main session saves the report as
`report.md` in the run folder and posts it from there. Claude Code: a subagent's Write of a file
named `report.md` or `summary.md` is refused, which is why the main session writes it. A fresh panel
subagent runs every round, so it always reads the skill's current files.

### 4. Triage, fixes and handover

In manual mode the run ends with the report, unless you ask for triage. Triage then writes
`triage.md` and lists the fix it proposes for each comment, and makes no fix commit until you say
which to apply; the next round is proposed, not started. In auto mode the main session carries on,
following [`after-review.md`](after-review.md):

- The main session triages every comment except praise as fixed, partly fixed, separate work, passed, or for you.
  Each comment's claim goes to its own `verifier` subagent, in parallel, which reads the cited lines
  and returns CONFIRMED or REFUTED; the main session decides from that verdict. A pass that rests on
  an agreement needs a written source; without one it becomes a question for you. Each round's
  dispositions go in `triage.md` in the run folder, with who decided each, written by a fresh
  recorder subagent from the main session's decisions.
- The main session makes fixes as `fixup!` or `amend!` commits and re-runs your gates after each.
- The main session re-reviews until the last reviewed tree and message are what would be pushed. Each re-review
  reviews a synthetic squash commit (see
  [Re-reviews and the synthetic squash commit](#re-reviews-and-the-synthetic-squash-commit)), with
  the commit-message judges, plus `code-review` when files changed; the final round runs the full
  Quick panel, unless only the commit message has changed since code judges last ran. A second
  message-only round is not followed by a third: its fixes are applied and the handover says the
  last reword was not reviewed by a judge. Each round ends with a short round block in chat. Rounds
  stop at 5 unless you set another cap.
- Where a tool reports your plan's usage limits, auto mode throttles itself against them (see
  [Why auto mode throttles itself](#why-auto-mode-throttles-itself)). Before each round after the
  first, it adds the round's estimated cost to each limit's usage. Past 50%, if that total is more
  than the share of the limit's window that has passed, it posts a message starting
  `⏸️ Pausing meta-review` with the time it will resume, and waits. If you write to the session
  while it waits, it stays paused until you ask it to resume. Start a run with `no throttling` to
  turn throttling off. If your standing instructions turn it off, `with throttling` turns it back on
  for one run.
- The main session asks you nothing until the handover, except when the run folder cannot be written, the round cap
  is reached, a fix would change behaviour beyond what a comment asked for, a gate still fails
  after a fix that cannot be reverted cleanly, or a pause would last more than 5 hours.
- The handover shows the comment table, your questions, any separate work, proposals for cheaper
  checks (the Learning table, from `remedies.md`), and four commands to view the original commit, the
  fix commits, both together as they would be pushed, and the change to the message. Squashing and
  pushing wait for your approval. Your answers at the handover are recorded in `triage.md`.

Comment numbers in `triage.md`, `remedies.md` and `outcome.md` are links to the comment in the
aggregate, through an anchor synthesis writes above each heading.
[`scripts/link-comments.mjs`](scripts/link-comments.mjs) adds any anchor synthesis left out, turns
plain numbers and references such as "round 1's C04" into those links, fills the Judge column of the
Comments table in `triage.md` with the judges that raised each comment, and with `--check` lists any
it could not link or fill.

## Skipping the back-and-forth

If you already know what you want, just say it all up front and the skill will go straight to
running it instead of walking you through the table. For example:

> "Meta-review \<sha\> using code-review, review-commit-message and blind-spots, all sonnet, just the
> aggregate by priority"

Anything you didn't specify still gets asked about normally — so if you leave out the model, or don't
say which documents you want, expect a question about just that part.

## Auto mode

`meta-review auto` runs the whole loop from choosing the panel to the handover with no questions
along the way (see [4. Triage, fixes and handover](#4-triage-fixes-and-handover)). Anything can
invoke it: you, a standing instruction, or another skill. `meta-review.md` records that the run was
automatic and what invoked it.

The companion skill `auto-meta-review` sets a standing trigger for the rest of a session: when to run
`meta-review auto`, and with what round cap. The trigger skill reviews nothing itself and costs almost no context
until a review is due. Invoke it at the start of a session, or have a standing instruction do so.

Auto mode starts from a commit that already exists. Auto mode assumes nothing about your gates, your
branch names, your worktrees or which commit-message skill you use; those come from your own
instructions. The examples below are standing instructions you can copy into your instructions file
(a `CLAUDE.md`, or your harness's equivalent) and adapt. Replace the names in angle brackets with your
own.

### A minimal standing instruction

For someone with only `meta-review` and a commit-message skill installed:

```markdown
## Reviewing commits

At the start of every session, invoke the `auto-meta-review` skill.

Write every commit message with the `<commit-message skill>` skill. Commit locally, and never push
without my approval.
```

### A fuller standing instruction

The practice the skill was built from, stated generically:

```markdown
## Committing and reviewing

At the start of every session, invoke the `auto-meta-review` skill.

Before committing, run the gates: the type check, the linter and the tests the change touches. Run
each from the directory the project says to, with the project's own scripts rather than calling the
tools directly.

Write the commit message with `<commit-message skill>`, and check it against its content criteria.
Commit locally. Never push without my approval.

The auto-mode review then runs before you hand the commit to me:

- Panel: quick by default. For a small refactor or rename — usually one split out of a larger
  commit, or found in an earlier review and given its own merge request — the commit-message judges
  only. Say which, and why.
- Triage every comment except praise. Check each concern is real in the code before fixing it.
- Make each fix as a separate fix commit (`fixup!`, or `amend!` when the message changes), and re-run
  the gates after each. Squash them with autosquash before pushing, and re-run the gates once more.
- Before a re-review in which the message changed, redo the writing steps of `<commit-message skill>`.
- Separate work goes on its own branch, in its own worktree, and runs this same loop. A subagent
  takes it, or a child session if I agree for that item.
- Do not review a commit while a merge request below it in the stack could still change it.
- At handover, give the four commands: the original commit, the fix commits, both together, and the
  diff of the two messages.

Run the auto-mode review again after my review asks for changes, and after human reviewers' comments
on the merge request have been addressed, before pushing.
```

### Variants

**Review after the user, not before.** The default ordering is: implement, run auto mode, then hand
over. To see the commit first, and have auto mode run on your go signal:

```markdown
At the start of every session, invoke the `auto-meta-review` skill with "after user review": hand me
each commit before reviewing it, and run the auto-mode review when I say go, then hand over again.
```

**A different round cap, for the session:**

```markdown
At the start of every session, invoke the `auto-meta-review` skill with "cap=8".
```

**A different round cap, for one run:** ask for `meta-review auto cap=8`. With no cap set, auto mode
stops after 5 rounds and asks whether to continue.

**Run once, with no trigger:** ask for `meta-review auto` after committing.

## Re-reviews and the synthetic squash commit

After fix commits, nothing on the branch is the commit you would push: that only exists once the
`fixup!` and `amend!` commits are squashed, and the skill does not squash until you approve. So every
round after the first builds the squash without touching the branch:
`git commit-tree HEAD^{tree} -p <fixed point> -F squash-message.txt`, where `squash-message.txt` holds
the message squashing would produce — the latest `amend!` commit's replacement message, or the
original message. Judges review that synthetic commit with the same commands as any first-round
commit, so no judge needs to know about fix commits, and a message judge never sees an `amend!`
wrapper. The fix commits stay on the branch as the record of what each fix contained.

The run is named after the branch `HEAD`, so its folder sits with a commit that exists. Its
`meta-review.md` and `triage.md` carry a **Reviewed as** block: the synthetic SHA, its tree and
parent, the `HEAD` it was built from, each squashed commit, and how to rebuild it. The run folder
keeps `squash-message.txt` and a `commits.bundle` holding both commits.

Earlier passes reach synthesis, not the judges. In a round after the first, the panel is given the
earlier rounds' `triage.md` files for synthesis only: a cluster that matches a passed row is held (🙈) as
"passed in round N", and triage keeps that pass without a verifier unless the diff since that round
touches lines the comment cites. Judges get only the settled decisions, because a fix can make a passed
comment valid again, a list of things not to raise draws attention to them, and judges told what to skip
cannot be scored against each other.

Two local refs keep the synthetic commit and its `HEAD` from garbage collection:
`refs/meta-review/<run folder>/squash` and `refs/meta-review/<run folder>/head`. **They are local:
never push them.** Remove them with the run folder (`git update-ref -d` on each); the bundle restores
them in a fresh clone.

The handover rule follows from this: the skill hands over only when the last reviewed tree and
message equal what would be pushed.

## Front matter in run files

`meta-review.md`, each judge file, `triage.md`, `outcome.md` and `remedies.md` start with YAML front
matter: the run's ids, SHAs, dates, models, token counts and comment counts as typed values, so a
script can read a run without parsing its tables and prose. Each block only repeats values the body
states, is written by the agent that writes the body, and holds `null` for anything not yet known.
[`schema.md`](schema.md) lists every field, and [`schemas/`](schemas/) holds a JSON Schema for each
file. `score-judges.mjs` reads the front matter first and falls back to the body.
[`scripts/add-front-matter.mjs`](scripts/add-front-matter.mjs) adds front matter to runs made before
the skill wrote it, putting in only what it can parse exactly from each body; run it with `--dry-run`
first to see what it would write.
[`scripts/validate-front-matter.mjs`](scripts/validate-front-matter.mjs) checks the front matter of run
files against those schemas, for any run files or run folders it is given, and exits 1 when one is
invalid. A tool that reads runs should read the front matter, not the body: `schema.md` says which
parts are versioned and which few body features stay fixed.

## Settings

Three files under `<project-root>/.claude/meta-review/` change the skill's defaults for one project.
Your own instructions win where the two differ.

- **`config.md`** — `# Meta-review settings`, then bullets:
  - `- Artefact root: <path>` — where run folders go. Default: `working/` under the main worktree
    root, so run folders outlive any linked worktree.
  - `- Outcome summary: <offer | always | never>` — when the skill writes `outcome-summary.md`.
    Default `offer`: offered after outcome labelling.
- **`quick.md`** — the project's Quick panel (see below).
- **`blind-spots.md`** and **`settled.md`** — content, not settings; see their sections below.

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

History adds to the set but never removes from it. At the start of each run a light-tier subagent
follows [`judge-scoring.md`](judge-scoring.md) and runs [`scripts/score-judges.mjs`](scripts/score-judges.mjs), which
does all the arithmetic. The script reads the settled `outcome.md` files already on disk, dispatches nothing,
and ranks judges by credited fixes per 100k tokens (a fixed cluster raised by k judges credits each
1/k), over runs whose panel went beyond the default set. A judge needs at least two such runs to be
ranked. Up to three of the top-ranked judges not already in the default set are added to it. When
fewer than three local runs qualify, it adds the project's `outcome-summary.md`, then the anonymised
seed shipped with the skill, [`outcome-summary.seed.md`](outcome-summary.seed.md). With fewer than
three qualifying runs after that, it keeps the default set and says so. The "quick" line in the table
then shows the default judges and any additions with their figures, followed by one sentence of
provenance, such as "Based on 5 outcome reports from 9 previous meta-reviews." The rule for when
history may also remove a default judge, for example once each has a minimum number of runs, is to be
decided as more outcome reports accumulate.

### Outcome labelling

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
[`outcome-labelling.md`](outcome-labelling.md): it finds where the reviewed change ended up, marks
each cluster fixed, not fixed or unclear, and records the result per judge, with the brief version and
model that judge ran under. A run's `triage.md` tells it where to look, but it judges each comment by
the code, not by what the session said it did. The subagent then looks at escaped defects, fixes no judge raised
and passed comments that were fixed anyway, proposes cheaper checks for them in `remedies.md`, and ends
its report with a Learning table for you to approve row by row.

### The outcome summary

`outcome-summary.md` sits beside `blind-spots.md` in `<project-root>/.claude/meta-review/` and is meant
to be committed. The file keeps the figures from the project's settled runs — no comment text, file names or
code — so judge scoring has history in a fresh clone, a new worktree, or for a teammate with an empty
artefact root. `score-judges.mjs summary` writes it from the local `outcome.md` files, merged with the
rows already in it by run id, in three tables: **Runs** (one row per judge per run), **Judges** (one
row per judge and model) and **Head to head** (one judge on one diff under two models).
[`judge-scoring.md`](judge-scoring.md) gives the columns. By default the skill offers to write it after
outcome labelling; the "Outcome summary" setting changes that.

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

## Finding more reviewers

Whatever's already on your machine may not be all that's worth trying. `known-review-skills.md` in
this folder catalogues real, installable review skills and plugins beyond that — check there before
assuming the default panel is all there is.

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
seen. The template `settled.md` in this folder shows the shape. If the file is absent the skill
carries on without it and does not offer to create it: entries are meant to come from learning
points, with the user's approval, not from a first run.

## The commit-message judge

The judges table and the examples above use `review-commit-message`, which checks a commit message
against its diff. It is a separate skill, and it needs `commit-message-criteria` installed beside it.
Without it, use your own commit-message-versus-diff skill in that row, or drop the row.

## Design decisions

### What runs in subagents

Judge scoring, every judge, synthesis, the triage verifiers, the recorder and the panel that runs the
judges are subagents. The reason is the main session's context: judge files, transcript checks, the scoring
rules, the synthesis method and the code each comment cites would otherwise fill it on every round.
The main session sees only what it needs to act on — the run folder, two document paths, a line of
counts, the report and each verifier's verdict. The panel is a fresh subagent each round for a second
reason: it reads the skill's files from disk every time, so a later round cannot run from an
out-of-date copy of the instructions loaded for an earlier one.

### What stays in the main session

Triage decisions, fixes, the handover and the learning points stay in the main session, in
[`after-review.md`](after-review.md), which is loaded only when the panel returns. A subagent cannot
ask the user anything, and triage sometimes has to. Only the main session knows why the change was
made, which decisions were taken earlier, and what the user said — the sources a pass needs, and what
tells a real concern from a settled one.

### Why child sessions are optional

Separate work is listed in the handover by default. Where the harness can start sessions that can ask
the user questions, the handover asks for each item whether to start one; it never happens
automatically. A child session costs a full system prompt and set of instructions, so it is used only
for separate work, which needs its own branch, its own review loop and possibly its own questions.
The panel needs neither questions nor conversation, so it stays a subagent.

### Why a recorder writes the run files

The main session decides every disposition, fix, pass and remedy, then hands the decisions to a fresh
recorder subagent, which writes `triage.md`, `remedies.md` and `outcome.md`, runs the link script and
its check, and validates the front matter. Main sessions writing `triage.md` themselves skipped steps:
they worked from `after-review.md` as read once, early in a long session, and left out the link
script or wrote the table in an older form. The panel never had that problem, because it is a fresh
subagent that reads `panel.md` from disk every round; the recorder does the same with the format
sections of `after-review.md`. It also keeps the formats, the script output and the front matter out
of the main session's context. As a backstop, each round's panel checks the previous round's links
and repairs them when the check fails.

### Why each `triage.md` holds only its own round block

Each round's `triage.md` once carried every earlier round's block, copied from the previous file. The
copies made late-round files about a third longer, needed each copied Result link rewritten to resolve
from the later folder, and drifted: recorders got the links wrong or left an old block out of date.
Now a file's Rounds section holds only that round's block, and the header gains a
`**Previous round:**` line beside `**Next round:**`. The two links chain every round in both
directions, so the history stays reachable from any one file after the session ends, and
`link-comments.mjs` follows them to resolve "round 1's C04" in a round-3 file. Older run files keep
their copied blocks and still resolve; nothing was backfilled.

### Why a second message-only round ends the loop

A round whose fixes changed only the commit message is followed by a message-group round, which found
a real wording defect in 7 of 11 measured runs, some introduced by the reword itself. When a second
message-only round followed, it fixed at most one small thing. So the loop runs one message-group
round after a message-only fix, and when that round's fixes also change only the message, applies them
and hands over without another. The handover says the last reword was not reviewed by a judge. The
user approves every message before it is pushed, which is the check that remains.

### Why auto mode throttles itself

A long auto-mode run can use most of a plan's 5-hour or weekly limit, which leaves the user nothing
for their own work until the limit resets. Stopping at a fixed percentage would leave tokens unused
while the user is away. The throttling rule instead lets auto mode use the plan freely up to 50%, then only
as fast as the window passes, so the share left for the user is never smaller than the share of the
window left. The check adds the next round's estimated cost, because one round can take several per
cent of the 5-hour limit, and a round that starts just inside the pace could otherwise finish well
outside it. A round is the smallest unit auto mode can stop: once a panel has started, its judges run
to the end.

Waiting in a background command ends the turn, so the session uses nothing while paused. A message
from the user during the pause keeps it paused, because the user is then using the plan. A wait of
more than 5 hours can only come from a weekly limit, and a review that resumes the next day without
warning is harder to follow than a question, so auto mode asks instead.

### Why triage uses verifiers

Checking a comment means reading the code it cites and what calls it. Done in the main session, that
reading accumulates over every comment of every round. One verifier per comment, in parallel, returns
only CONFIRMED or REFUTED and the lines it read, which is all the main session needs to decide. A
synthesis document calling a comment "verified" is not the check; a verifier verdict is.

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

- **Before the run**, [`scripts/check-references.mjs`](scripts/check-references.mjs) lists any file a
  brief or dependency points to that does not exist, and the confirmation question names it.
- **After each judge**, [`scripts/check-judge-transcript.mjs`](scripts/check-judge-transcript.mjs)
  reads the judge's transcript. A skill or agent invoked, a read in another skill's folder or a read
  of another judge's file means the judge is re-run. A call to a blocked tool with side effects,
  such as a chip, is reported rather than re-run, since it means the agent definition did not take
  effect. A file it failed to open (a failed read) and a Write or Edit call that returned an error (a
  failed write) are reported and noted in the meta-review, not treated as breaches. Claude Code: the
  script reads Claude Code's transcript format. Elsewhere the check is optional, and the meta-review
  records it as "unverified".

## Why the pinning rules exist

`SKILL.md` step 1 carries only the rules for pinning a commit. The reasons are here, and the runs
behind them are in [`evidence.md`](evidence.md).

### Why `git stash create`

`git stash create` is the safer option regardless of your repo's own rules: a bare `git stash`/`git stash pop` mutates a stash stack that's often shared across worktrees or sessions (some repos document exactly this and ban it outright) — `git stash create` sidesteps the question entirely, because it never touches the shared stash ref at all.

### Why check for a superseded commit

A review of a commit that has already been replaced, or merged under another SHA, spends real tokens
on defects that may already be fixed, addressed to a review nobody can still amend. Two such runs are
in [`evidence.md`](evidence.md); the check costs two git commands.
