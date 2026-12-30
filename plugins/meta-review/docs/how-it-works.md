# How it works

- [What a run produces](#what-a-run-produces)
- [Markers](#markers)
- [The flow](#the-flow) · [1. Pin a commit](#1-pin-a-commit) · [2. Pick your judges, documents and model](#2-pick-your-judges-documents-and-model) · [3. The panel runs](#3-the-panel-runs)
- [Skipping the back-and-forth](#skipping-the-back-and-forth)
- [Why the pinning rules exist](#why-the-pinning-rules-exist) · [Why `git stash create`](#why-git-stash-create) · [Why check for a superseded commit](#why-check-for-a-superseded-commit)

## What a run produces

You point the skill at a commit. It runs a handful of reviewers, the judges, over that exact diff in
parallel: the review skills you have installed, plus a few bare prompts. Each judge writes its full
review to disk. Once they are all back, a synthesis step clusters their comments, so a comment that
several judges raised appears once.

The main result is the review: an aggregate of every comment in priority order, each reworded ready
to post or act on, with every file and line it refers to. The aggregate's front matter holds the
comment counts and what was reviewed, so it can be read without `meta-review.md`. In auto mode the skill goes on to triage that list, fix what needs fixing and
review again.

The same run also writes `meta-review.md`, which compares the judges: what each one cost, what they
had in common, what each caught alone and where they disagreed. Over several runs that comparison
shows which judges are worth their tokens. You can also ask for every judge's text unabridged, only
the disagreements, or a one-line index.

Two runs are never comparable unless every judge saw the same commit and range, so a lot of the
skill's care goes into pinning that down before anything is spent.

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

The stable place is a detached review worktree, which starts with no installed dependencies. The
skill links each installed `node_modules` from your checkout into it, for the folders the diff
changes, where the npm, Yarn or pnpm lockfile beside it has the same content as at the reviewed
commit, so judges can read the source of the libraries the code calls. A folder whose lockfile
differs is left without packages, and the judges are told which. `meta-review.md` records what was
linked and skipped, and the gate results the judges were given, so runs can be compared. Before the
worktree is removed, the skill removes the links, so the removal cannot follow one into your
checkout.

Judges may run a targeted check, such as type-checking one file or running one test file, when it
answers a specific claim. They do not run your full type check, lint or test suite: the session
passes them the latest results of your gates instead (see
[Why judges get gate results](design-decisions.md#why-judges-get-gate-results)).

The skill then names the run, so every document says which piece of work the SHA belongs to. The run
name is `<TICKET> — <SLUG> — <SHA>`, for example `PROJ-123 — MR2 B — abc1234def`. The slug comes from
the branch name, without your user prefix and the ticket prefix. If your branches carry a merge
request slug such as `mr2-b`, it is shown as `MR2 B`; the convention is optional. A branch with no
such slug adds its short description only when the ticket already has more than one branch, or an
earlier run was made from a different branch; otherwise the name is the ticket and SHA. With no
ticket, the slug is the short description. The run folder is the name made safe for a path, with the round number added:
`meta-review-PROJ-123-mr2-b-abc1234def-1`. The first line of the confirmation question shows the
proposed name for you to correct. In auto mode the name ends with a space, an em dash and `round
<N>` (`PROJ-123 — MR2 B — abc1234def — round 1`), so the comment tables of a multi-round run have
different headings; the folder name is unchanged. Folders from before this scheme, named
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
differs from the one requested, the meta-review points it out. The spend table counts the judges,
synthesis and the panel, search and recorder subagents, whose rows the main session adds from the
usage each dispatch reports; the main session itself, the triage verifiers and the labelling agents
are not counted. `meta-review.md` also has a
**Decisions** section: the run name, the panel, each model, the documents and the settled decisions
passed to judges, each with who decided it — you, the main session (named with its model, such as
`main session (Opus 5.5)`), judge scoring or synthesis. The judges that judge scoring added to or
dropped from a position's panel since the last run are rows there, and a `panel_changes` list in the
front matter holds the same changes with their figures and thresholds.

**Why tables instead of a menu:** a multi-select prompt caps at four options per question, which a
panel routinely exceeds, and it can't pre-tick a recommendation — so the recommended set would have to
be spelled out in the option labels anyway. A table has no cap on rows, copes fine with odd
combinations like "go plus 15", and leaves the whole slate visible while you decide.

In auto mode there is no question: the skill picks the panel itself (Quick by default, or the
commit-message judges alone for a small refactor or rename) and says which and why. History shapes
the choice: the judges that your own runs show to be worth their tokens at the round's position
stay, and the others are dropped, with a chat line for each change (see
[Choosing judges](choosing-judges.md)).

### 3. The panel runs

Once the run folder is known to be writable, the main session hands the run to one
`meta-review:meta-review-panel` subagent. The panel scores the judges in the first quick round of an auto run, starts the judges as
`meta-review:meta-review-judge` subagents in parallel, checks each judge's transcript, and starts one synthesis
subagent to write the documents. A round in which every judge is in the `message` group gets a
shorter synthesis method, [`synthesis-message.md`](../skills/meta-review/synthesis-message.md), and
writes the same files. The panel returns only the run folder, the paths of `meta-review.md` and
the aggregate, a line of counts and synthesis's report. The main session saves the report as
`report.md` in the run folder and posts it from there. Claude Code: a subagent's Write of a file
named `report.md` or `summary.md` is refused, which is why the main session writes it. A fresh panel
subagent runs every round, so it always reads the skill's current files.

## Skipping the back-and-forth

If you already know what you want, just say it all up front and the skill will go straight to
running it instead of walking you through the table. For example:

> "Meta-review \<sha\> using code-review, review-commit-message and blind-spots, all sonnet, just the
> aggregate by priority"

Anything you didn't specify still gets asked about normally — so if you leave out the model, or don't
say which documents you want, expect a question about just that part.

## Why the pinning rules exist

`SKILL.md` step 1 carries only the rules for pinning a commit. The reasons are here, and the runs
behind them are in [`evidence.md`](evidence.md).

### Why `git stash create`

`git stash create` is the safer option regardless of your repo's own rules: a bare `git stash`/`git stash pop` mutates a stash stack that's often shared across worktrees or sessions (some repos document exactly this and ban it outright) — `git stash create` sidesteps the question entirely, because it never touches the shared stash ref at all.

### Why check for a superseded commit

A review of a commit that has already been replaced, or merged under another SHA, spends real tokens
on defects that may already be fixed, addressed to a review nobody can still amend. Two such runs are
in [`evidence.md`](evidence.md); the check costs two git commands.
