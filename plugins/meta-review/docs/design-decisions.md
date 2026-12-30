# Design decisions

- [What runs in subagents](#what-runs-in-subagents)
- [What the support work costs](#what-the-support-work-costs)
- [What stays in the main session](#what-stays-in-the-main-session)
- [Why child sessions are optional](#why-child-sessions-are-optional)
- [Why a recorder writes the run files](#why-a-recorder-writes-the-run-files)
- [Why each `triage.md` holds only its own round block](#why-each-triagemd-holds-only-its-own-round-block)
- [Why a second message-only round ends the loop](#why-a-second-message-only-round-ends-the-loop)
- [Why the panel is chosen from the data](#why-the-panel-is-chosen-from-the-data)
- [Why auto mode throttles itself](#why-auto-mode-throttles-itself)
- [Why triage uses verifiers](#why-triage-uses-verifiers)
- [Why a review worktree links dependencies](#why-a-review-worktree-links-dependencies)
- [Why judges get gate results](#why-judges-get-gate-results)
- [Files in the plugin](#files-in-the-plugin)

## What runs in subagents

Every judge, synthesis, the triage verifiers, the recorder and the panel that runs the
judges are subagents. The reason is the main session's context: judge files, transcript checks, the
synthesis method and the code each comment cites would otherwise fill it on every round.
The main session sees only what it needs to act on — the run folder, two document paths, a line of
counts, the report and each verifier's verdict. The panel is a fresh subagent each round for a second
reason: it reads the skill's files from disk every time, so a later round cannot run from an
out-of-date copy of the instructions loaded for an earlier one.

## What the support work costs

Over one month of one user's runs, 36% of the recorded tokens went to synthesis and judge scoring
rather than to the judges, so three rules keep that cost down without changing which judges run:

- **Judge scoring runs once per auto-mode run, in the first quick round.** The history it scores is the settled
  runs on disk, which does not change during a run, so later rounds read the earliest `scoring.json`
  instead of scoring again.
- **No subagent scores.** The panel subagent, or the search subagent in manual mode, runs
  `score-judges.mjs` itself and reads its JSON. A scoring subagent spent about 100k tokens reading
  [`judge-scoring.md`](../skills/meta-review/judge-scoring.md), running the script and writing up
  the result. The file now describes the rules and the output form, for whoever runs the script.
  Scoring has no row of its own: the panel's tokens, which include it, are recorded as the panel's
  row.
- **A round of message judges alone has a short synthesis method.**
  [`synthesis-message.md`](../skills/meta-review/synthesis-message.md) holds what such a round
  needs and writes the same two files as [`synthesis.md`](../skills/meta-review/synthesis.md). A
  round with any other judge, or any other document, reads `synthesis.md`.
- **Rules both synthesis methods apply live in one file.**
  [`recommend-or-hold.md`](../skills/meta-review/recommend-or-hold.md) holds the rules for
  disagreements, dropped comments, what an earlier round passed and which comments to recommend.
  Each method once stated them in its own words, and the copies drifted apart, so a change to one
  rule had to be made twice and could reach one method only.

**What the spend table counts.** The spend table and the `tokens` fields of `meta-review.md` once
counted only the judges, synthesis and any ticket-fetch agent, so the recorded cost of a review
understated what it spent, and a judgement of a judge's value for its tokens rested on part of the
cost. The main session now adds a row for each subagent it dispatches whose total the subagent
cannot see:

- **The panel**, **the search subagent** (manual runs, and the first round of an auto run) and
  **each recorder** are recorded by the main session, from the total the dispatch reports. The rows
  are written to the round's `meta-review.md` by `scripts/add-support.mjs`, so the spend table,
  `support[]`, `tokens.support` and `tokens.total` change together. The panel's figure includes the
  transcript checks and judge scoring, which are scripts the panel runs and dispatch nothing. A
  dispatch that reports no figure is recorded as "not reported", and the round's total is then
  unknown, as it is for a judge.
- **The handover table's Tokens column** reads `tokens.total`, so it includes these rows. A recorder
  dispatched after the table was shown is in the file and in the next table.
- **The main session itself** is recorded only as far as a tool reports it. The round block's Usage
  line holds the account's limits before and after the round and the size of the session's context
  window, or "not reported". Neither is the session's spend, and neither is added to a total.
- **Still not counted:** the main session's own spend, the triage verifiers and the
  outcome-labelling agents. The spend table says so under its total.

Judge scoring's cost estimate for a Quick panel still adds the judges and synthesis only.

## What stays in the main session

Triage decisions, fixes, the handover and the learning points stay in the main session, in
[`after-review.md`](../skills/meta-review/after-review.md), which is loaded only when the panel returns. A subagent cannot
ask the user anything, and triage sometimes has to. Only the main session knows why the change was
made, which decisions were taken earlier, and what the user said — the sources a pass needs, and what
tells a real concern from a settled one.

## Why child sessions are optional

Separate work is listed in the handover by default. Where the harness can start sessions that can ask
the user questions, the handover asks for each item whether to start one; it never happens
automatically. A child session costs a full system prompt and set of instructions, so it is used only
for separate work, which needs its own branch, its own review loop and possibly its own questions.
The panel needs neither questions nor conversation, so it stays a subagent.

## Why a recorder writes the run files

The main session decides every disposition, fix, pass and remedy, then hands the decisions to a fresh
recorder subagent, which writes `triage.md`, `remedies.md` and `outcome.md`, runs the link script and
its check, and validates the front matter. Main sessions writing `triage.md` themselves skipped steps:
they worked from `after-review.md` as read once, early in a long session, and left out the link
script or wrote the table in an older form. The panel never had that problem, because it is a fresh
subagent that reads `panel.md` from disk every round; the recorder does the same with the format
sections of `after-review.md`. It also keeps the formats, the script output and the front matter out
of the main session's context. As a backstop, each round's panel checks the previous round's links
and repairs them when the check fails.

## Why each `triage.md` holds only its own round block

Each round's `triage.md` once carried every earlier round's block, copied from the previous file. The
copies made late-round files about a third longer, needed each copied Result link rewritten to resolve
from the later folder, and drifted: recorders got the links wrong or left an old block out of date.
Now a file's Rounds section holds only that round's block, and the header gains a
`**Previous round:**` line beside `**Next round:**`. The two links chain every round in both
directions, so the history stays reachable from any one file after the session ends, and
`link-comments.mjs` follows them to resolve "round 1's C04" in a round-3 file. Older run files keep
their copied blocks and still resolve; nothing was backfilled.

## Why a second message-only round ends the loop

A round whose fixes changed only the commit message is followed by a message-group round, which found
a real wording defect in 7 of 11 measured runs, some introduced by the reword itself. When a second
message-only round followed, it fixed at most one small thing. So the loop runs one message-group
round after a message-only fix, and when that round's fixes also change only the message, applies them
and hands over without another. The handover says the last reword was not reviewed by a judge. The
user approves every message before it is pushed, which is the check that remains.

## Why the panel is chosen from the data

Judge scoring once ranked judges from settled outcomes only, and only ever added judges to the Quick
set. Over one user's month of runs it never changed a panel: outcome labelling was rarely done, a
judge was scored the same in every round although the code judges' fix rates fell from 34–58% in
round 1 to about 0–20% from round 3 on while they kept raising two to four comments a round, and
severity was shown but chose nothing. The skill now chooses the panel for each round position from
the project's own runs. Each choice below is the smallest rule that the data supports.

- **Data-driven, not a hard-coded panel.** A fixed shorter panel would be right for one user's
  repository and wrong for the next. The judges worth their tokens depend on the code, the reviewers
  installed and how the team triages, so the rules read each project's `triage.md` and
  `outcome.md` files and decide from them. A project with too little data keeps the defaults, so
  the first runs behave as before.
- **Triage counts as evidence.** Every auto-mode run records a disposition for every comment in
  `triage.md`; settled outcomes exist for few runs. A fixed or partly fixed comment counts as a fix,
  and a settled outcome wins where there is one.
- **Three positions.** Round 1, a later round whose fix changed code, and a later round that changed
  only the message behave differently, so a judge's score at one says little about the others. The
  reviewed tree tells them apart without any new field.
- **Rule A compares a judge with its own round-1 score, at 40%.** Comparing a judge with the median
  of the judges at the same position saved 1% of tokens in a backtest, because every judge's later
  score fell together. Comparing each judge with itself saved 11% and missed two of the four fixes
  that were real defects (test and behaviour problems found in later rounds), while the rules that
  saved 15% to 20% missed between two and four. At a ratio of 40% the rule drops a judge only
  when its later-round yield has fallen by more than half, and the data supports no rule that saves
  more than about 10% without missing real defects. Round 1 is left alone because the first-round
  rankings of the judges changed order between all the first rounds and those where all seven judges
  ran, so the data could not justify dropping any judge there.
- **Removal waits for 30 runs and uses a cautious estimate.** Most counts of a judge's sole fixes
  were between 1 and 4, so a judge's rank on them moves with one fix. Rule A compares a judge only
  with itself and cannot catch one that is weak in every round, which needs a comparison with the
  other judges at the position, and that is only trustworthy with enough runs. Below 30 runs at a
  position the rule does nothing, so thin data cannot drop a judge. Above it, the figure is pulled
  towards the position's average in proportion to how few runs the judge has, as the detection rate
  already is, so a lucky or unlucky streak does not decide it. Sole fixes, rather than credited
  ones, are what the panel would lose without the judge; credited fixes reward a judge for what
  others would have found too. Both are reported, side by side.
- **Floors and exploration.** A message judge in every round, and a code judge in rounds that review
  code, stop the rules emptying a panel. A dropped judge runs about one run in five, because a judge
  that never runs has a score that never changes; until there is enough data to decide, exploration
  keeps each judge measured.
- **Every change is announced.** A rule that silently removes a reviewer is not trusted, so the
  script writes one line for each judge added or dropped, with the rule, the figures and the
  threshold. The chat shows it when the round starts, the Panel line repeats it, and
  `meta-review.md` keeps it in its Decisions section and in a `panel_changes` list, so the reason
  stays with the run. The first time any judge crosses the removal threshold the output says so, as
  the prompt to backtest the rule against the data it has now reached.
- **The backtest is a script flag, not a step of a round.** `select-panel.mjs --backtest` replays
  each measured round with that run left out of the data, and prints the tokens saved and fixes
  missed, as the backtest that chose the rules did. Nothing needs it at run time.

## Why auto mode throttles itself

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

## Why triage uses verifiers

Checking a comment means reading the code it cites and what calls it. Done in the main session, that
reading accumulates over every comment of every round. One verifier per comment, in parallel, returns
only CONFIRMED or REFUTED and the lines it read, which is all the main session needs to decide. A
synthesis document calling a comment "verified" is not the check; a verifier verdict is.

## Why a review worktree links dependencies

A judge reviewing in a detached worktree once had no installed packages to read, so a claim about a
library's behaviour was marked unverified or guessed. Installing packages would cost far more than
linking them. In one monorepo, `npm ci --no-audit --no-fund --ignore-scripts` in a fresh worktree,
with a warm npm cache, took 55 to 64 seconds per app (753 packages for one), while the link script
took 2.5 seconds and its unlink 1 second, both including the scan of the tree for lockfiles.
`link-dependencies.mjs` instead links the checkout's installed `node_modules` into the worktree,
folder by folder, and only where the npm, Yarn or pnpm lockfile beside it has the same content as at
the reviewed commit: a differing lockfile means the installed versions may not be the ones the
reviewed code was written against, and a judge reading them could be misled. Only the lockfile
folders that govern a file the diff changes are linked, so the result lists what the judges needed
and nothing else. The links are removed before the worktree is, because removing a worktree with
the links in place could follow one into the checkout and delete its installed packages.

What was linked, what was skipped and why, or that the judges reviewed in the checkout, is recorded
in `meta-review.md`'s front matter as `reviewed.dependencies`, with the latest gate results as
`reviewed.gates`. A script writes both from files in the run folder, so a run with linked
dependencies can be compared with one without when an evaluation is redone.

## Why judges get gate results

Judges may run a targeted check that answers a specific claim, such as type-checking one file or
running one test file. They do not run the project's full type check, lint or test suite. The main
session already runs those gates after each fix commit, and in auto mode the first round starts only
after they pass, so it passes their latest results to the judges instead. Three costs decided it:

- A tool's output is billed to each judge that runs it, so a suite run by every judge is paid for
  once per judge.
- Several judges running a full suite in parallel make a round much slower.
- A test that fails only because the machine is loaded would read as a finding, and triage would
  spend a verifier on it.

When no gate results are available, the brief says so, and the judge reports that in its review
rather than running the gates itself.

## Files in the plugin

| File                                                                                        | Read by                        | What it holds                                                                                          |
| ------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| [`.claude-plugin/plugin.json`](../.claude-plugin/plugin.json)                               | people                         | The plugin's name and version.                                                                         |
| [`package.json`](../package.json)                                                           | people                         | The workspace entry, with the same version as `plugin.json`.                                           |
| [`CHANGELOG.md`](../CHANGELOG.md)                                                           | people                         | Release history.                                                                                       |
| [`README.md`](../README.md)                                                                 | people                         | Install, requirements, the skills and agents, the project files, and links to these pages.             |
| [`docs/how-it-works.md`](how-it-works.md)                                                   | people                         | What a run does and the first three steps of the flow.                                                 |
| [`docs/auto-mode.md`](auto-mode.md)                                                         | people                         | Triage, fixes and handover, standing instructions and re-reviews.                                      |
| [`docs/choosing-judges.md`](choosing-judges.md)                                             | people                         | The Quick panel, adding and appending judges, and why the defaults are what they are.                  |
| [`docs/learning-from-runs.md`](learning-from-runs.md)                                       | people                         | Outcome labelling, the outcome summary, the blind spots and settled files, and front matter.           |
| [`docs/design-decisions.md`](design-decisions.md)                                           | people                         | Why the skill works as it does, and this table.                                                        |
| [`docs/evidence.md`](evidence.md)                                                           | people                         | The measured figures and runs behind the defaults.                                                     |
| [`agents/meta-review-panel.md`](../agents/meta-review-panel.md)                             | the panel subagent             | The panel agent's definition: it follows `panel.md` for one round.                                     |
| [`agents/meta-review-judge.md`](../agents/meta-review-judge.md)                             | a judge                        | The judge agent's definition: what it may read and write.                                              |
| [`agents/meta-review-recorder.md`](../agents/meta-review-recorder.md)                       | the recorder                   | The recorder agent's definition: which formats to read, and what it writes.                            |
| [`skills/meta-review/SKILL.md`](../skills/meta-review/SKILL.md)                             | the main session               | The skill's steps from pinning a commit to the report, the models table and the judge lists.           |
| [`skills/auto-meta-review/SKILL.md`](../skills/auto-meta-review/SKILL.md)                   | the main session               | The standing trigger that runs `meta-review` in auto mode.                                             |
| [`skills/meta-review/after-review.md`](../skills/meta-review/after-review.md)               | the main session, the recorder | Triage, fixes, re-reviews and the handover, and the formats of `triage.md` and `remedies.md`.          |
| [`skills/meta-review/panel.md`](../skills/meta-review/panel.md)                             | the panel subagent             | How one round runs: scoring in the first quick round, the judges, the transcript checks and synthesis.                          |
| [`skills/meta-review/synthesis.md`](../skills/meta-review/synthesis.md)                     | synthesis                      | How to cluster the findings and write the summary documents.                                           |
| [`skills/meta-review/synthesis-message.md`](../skills/meta-review/synthesis-message.md)     | synthesis                      | The short method for a round of message judges alone, writing the same two documents.                  |
| [`skills/meta-review/recommend-or-hold.md`](../skills/meta-review/recommend-or-hold.md) | synthesis | The rules both synthesis methods share: disagreements, dropped comments, earlier rounds and which comments to recommend. |
| [`skills/meta-review/judge-scoring.md`](../skills/meta-review/judge-scoring.md)             | the panel subagent, the search subagent | The rules for ranking judges from earlier runs, which `score-judges.mjs` implements, and how to report them. |
| [`skills/meta-review/outcome-labelling.md`](../skills/meta-review/outcome-labelling.md)     | outcome labelling              | How to find where a reviewed change ended up and label each comment.                                   |
| [`skills/meta-review/handover-table.md`](../skills/meta-review/handover-table.md) | the main session | How to print and paste the handover's table of rounds, and what to do when the script fails. |
| [`skills/meta-review/handover-comments.md`](../skills/meta-review/handover-comments.md) | the main session | The handover's alternative format: a comment table for each round. |
| [`skills/meta-review/run-files.md`](../skills/meta-review/run-files.md)                     | the recorder, synthesis        | Every field of the front matter of the files a run writes.                                             |
| [`skills/meta-review/judges/known-review-skills.md`](../skills/meta-review/judges/known-review-skills.md) | the main session | Installable review skills and plugins beyond the ones on the machine.                                  |
| [`skills/meta-review/judges/capturing-a-built-in-brief.md`](../skills/meta-review/judges/capturing-a-built-in-brief.md) | the main session | How to save a built-in review skill's brief to the brief cache.                                        |
| [`skills/meta-review/judges/comparing-prompts.md`](../skills/meta-review/judges/comparing-prompts.md) | the panel subagent | The rules for a run that compares prompts rather than reviewers.                                       |
| [`skills/meta-review/templates/blind-spots.md`](../skills/meta-review/templates/blind-spots.md) | the main session | The template for a repository's blind spots file.                                                      |
| [`skills/meta-review/templates/settled.md`](../skills/meta-review/templates/settled.md)     | the main session               | The template for a repository's settled comments file.                                                 |
| [`skills/meta-review/scripts/select-panel.mjs`](../skills/meta-review/scripts/select-panel.mjs) | a script | The panel for each round position from the project's run data, the changes since the last run, the first-crossing flag and the backtest. |
| [`skills/meta-review/data/outcome-summary.seed.md`](../skills/meta-review/data/outcome-summary.seed.md) | a script | The anonymised per-run figures that judge scoring falls back to.                                       |
| [`skills/meta-review/scripts/`](../skills/meta-review/scripts/)                             | a script                       | The scripts that score judges, link comments, check transcripts and references, link a review worktree's dependencies, and read and write front matter. |
| [`skills/meta-review/scripts/write-front-matter.mjs`](../skills/meta-review/scripts/write-front-matter.mjs) | the panel subagent | Writes the front matter that comes from data: the `reviewed` block of `meta-review.md`, and every aggregate's whole block from its body, git and the run folder. |
| [`skills/meta-review/scripts/check-aggregate.mjs`](../skills/meta-review/scripts/check-aggregate.mjs) | the panel subagent | Checks that each aggregate's front matter validates and matches its comments, and that every comment has a well-formed location line. |
| [`skills/meta-review/schemas/`](../skills/meta-review/schemas/)                             | a script                       | A JSON Schema for each run file, checked by `validate-front-matter.mjs`; `aggregate.schema.json` is checked by `check-aggregate.mjs`. |
