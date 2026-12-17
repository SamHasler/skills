# Judge scoring

<!-- toc: none -->

Read by whoever scores the judges; no separate scoring subagent exists. Scoring is done by the search
subagent in manual mode ([`SKILL.md`](SKILL.md) step 2), and the panel subagent in the first quick round of an auto-mode run
([`panel.md`](panel.md)). The main thread does not read this file. The scoring proposes the judges
for a "quick" run: the Quick default set, plus the judges whose comments get fixed most often for the
tokens they cost, measured from earlier runs. The scoring also estimates what the Quick set will
cost, and chooses the judges for each round position from the project's own run data (rules 11 to
20).

Scoring changes nothing, and never dispatches or requests outcome labelling. Run the script below,
which reads the settled `outcome.md` files already on disk, and report what it prints.

## What scoring needs

The artefact root that holds earlier runs, the project root, the current run folder, and today's
date. In manual mode the search subagent also gets the Quick default bullet, to write the reply's
Quick bullet in the same form.

**The Quick default set** is the project's own, listed in `<project-root>/.claude/meta-review/quick.md`
when the file exists. Otherwise it is the published default: `code-review`, `cohesion` and
`complexity`, plus `blind-spots` when the project has `<project-root>/.claude/meta-review/blind-spots.md`.
The published default is a starting point, not a measurement; the plugin's `docs/evidence.md` says where
it came from. The script reads `quick.md` itself; `--default` overrides both.

## Run the script

Do no arithmetic yourself. Earlier light-tier passes that did it by hand returned tables that did
not match the files. [`scripts/score-judges.mjs`](scripts/score-judges.mjs) implements every rule in
"The rules" below and prints JSON; rules 11 to 20 live in
[`scripts/select-panel.mjs`](scripts/select-panel.mjs), which `score-judges.mjs rank` calls. Replace
`${CLAUDE_PLUGIN_ROOT}` with the folder two levels above
this skill's folder:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/score-judges.mjs rank --root <artefact root> --project <project root> --current <current run folder>
```

Read the JSON from the script's output and follow "The rules" and "Reporting the result" below to
turn it into the Quick bullet. If the script fails, report its error and the Quick default bullet
unchanged. Do not fall back to working the ranking out by hand.

**In auto mode the result is kept for the rest of the run.** Redirect the script's output to
`scoring.json` in the run folder of that round (`... > <run folder>/scoring.json`) and read the
file. If the script fails, write `{ "failed": "<the error>" }` to the file instead. Later rounds of
the same run do not run the script again: they read the earliest `scoring.json` among the earlier rounds' folders ([`panel.md`](panel.md)).
The history it scores is the runs on disk, which does not change while an auto-mode run is in
progress, so the first result stays correct for every later round. Auto mode needs only `panels`,
`panelChanges`, `firstCrossing`, `quickSet`, `additions` and their figures from the JSON; the rest
of the file is there for anyone who wants to check the run, and a later round reads just those keys.

## Where the figures come from

1. **The local `outcome.md` files** under the artefact root, always.
2. **The project's outcome summary**, `<project-root>/.claude/meta-review/outcome-summary.md`, when
   fewer than 3 local runs qualify (rule 5): its runs that are not also local are added.
3. **The skill's seed**, [`data/outcome-summary.seed.md`](data/outcome-summary.seed.md), when the two together
   still give fewer than 3 qualifying runs: its runs are added too. The seed is anonymised and lists
   only the judges this skill can offer without another skill installed.

The JSON's `sources` gives the number of runs taken from each. Figures from the summary and the seed
carry no synthesis tokens and no "fixes no judge raised" counts, so those two come from local runs
only, and the estimate leaves synthesis out until 2 local runs record it.

## The outcome summary

`outcome-summary.md` keeps the figures from a project's settled runs in one committed file, so judge
scoring has history in a fresh clone, in a new worktree, or for a teammate whose artefact root is
empty. The script writes it; nobody edits it by hand:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/score-judges.mjs summary --root <artefact root> --project <project root>
```

The script reads every local `outcome.md`, merges the rows with those already in the summary by run
id (a local run replaces the summary's rows for that id), and writes three Markdown tables. The file holds
no comment text, file names or code:

- **Runs** — one row per judge per run: run id (the run folder name without `meta-review-`: ticket or
  slug, SHA and round), date, judge, group, model, tier, the meta-review version that made the run (read
  from the `**Meta-review:**` line of the run's `meta-review.md`, blank when the run has none, and
  without its commit details in the seed), tokens, clusters raised by kind and severity,
  fixed, credited fixes, sole fixes, passed, escaped, the run's fixed clusters of the judge's kind
  (count / weighted), the judge's weighted fixes and its sole weighted fixes (the weight of the
  fixed clusters only it raised). The last six columns let rule 6 and rule 10, and the sole-fix
  figure beside rule 6's credited one, be worked from the summary alone. A row written before the
  last column existed, and every row of the seed, shows `—` there, and the figure counts only the
  rows that have one.
- **Judges** — one row per judge and model: runs, detection rate by group (fixed clusters it raised
  over the fixed clusters of its kind in runs it was on), tokens per fix and the date last seen.
- **Head to head** — one judge on one diff under two models: the two runs, the two models, clusters
  each raised, their overlap (matched by File:line, since each run numbers its own clusters), fixed
  each raised, and tokens each.

When the skill writes it is a setting (`SKILL.md` "Settings"): by default the main session offers to
after outcome labelling. `--anonymise` writes the seed form instead: run ids replaced by `run-001`
and so on, dates cut to the month, only the judges this skill can offer, and no merge with an existing
file. The seed in this folder was written that way.

## The rules

What the script does, so its output can be read and checked. Change the rules here and in the script
together.

Rules 1 to 10 rank judges from settled outcomes, for round 1. Rules 11 to 20 choose each round's
panel from every run on disk, at each of three positions, and the output holds the result for all of
them in `panels`. [`docs/design-decisions.md`](../../docs/design-decisions.md) gives the reasons for
the numbers.

1. **Runs.** Every run folder under the root, across all tickets, other than the current one, is a
   previous run. Run folders are `meta-review-<TICKET>-<slug>-<SHA>-<N>/` (or, with no ticket,
   `meta-review-<slug>-<SHA>-<N>/`), or the older `meta-review-<SHA>-<N>/`; a folder containing judge files
   `J<n>-*.md` counts even if named differently (for example `blind-review-<SHA>-<N>`). A run is
   settled when its `outcome.md` reads `Status: settled` and has a per-judge table. Missing,
   `pending` and `abandoned` outcomes never count. The script reads a value from a file's front
   matter ([`run-files.md`](run-files.md)) when it has one — the status, the date, the meta-review version,
   synthesis's tokens and the count of fixes no judge raised — and from the body otherwise. The tables
   are always read from the body.
2. **Names.** Judges are grouped by general name. `check-commit-message` is the former name of
   `review-commit-message` and counts as it; the detection table counts the runs under the former
   name, because those were an earlier version of the skill.
3. **Groups and kinds.** Each judge is in the group its per-judge row records: `message`, `code` or
   `lint`. A row without one is `message` for `review-commit-message` and `commit-message`, `lint`
   for `markdown-lint`, and `code` otherwise. Each cluster has the kind its per-cluster row records;
   a row without one is `message` when its File:line cell starts "commit message", and `code`
   otherwise. A judge is credited only for fixed clusters of its own group's kind, and k counts only
   those judges. `lint` judges are left out entirely: no tokens, no credit, no ranking.
4. **Reused reviews are left out.** A per-judge row whose J cell says the review was reused from
   another run, such as `run 1 J5 (reused)`, is not a review that run paid for; the run it came from
   already counts it. The row adds no tokens, no qualifying run, and no credit, unless the run also
   has a row of the same name that is not reused. The row is also left out of k below.
5. **Qualifying runs** are settled runs whose panel names at least one judge outside the Quick
   default set. With fewer than 3, after the summary and seed fallbacks above, nothing is added and
   the Quick set is the default.
6. **Per judge, over the qualifying runs:**
   - **Credited fixes:** each cluster with verdict `fixed` credits each judge named in its Judges
     cell 1/k of a fix, where k is the number of distinct general names in that cell.
   - **Sole fixes:** fixed clusters where k = 1.
   - **Tokens:** every per-judge row of that name (re-runs and fan-out parts included), plus the
     Support rows that served one of its J numbers. A figure with a note in brackets counts at its
     leading number. A figure that is not a number counts as 0.
   - **Credited fixes per 100k tokens:** Credited fixes ÷ (Tokens ÷ 100,000).
7. **Ranked** judges have at least 2 qualifying runs; the others are "too few runs". A ranked judge
   averaging under 1 credited fix per qualifying run is excluded. The rest are ordered by credited
   fixes per 100k tokens.
8. **The ranking adds to the Quick default set; it never removes from it.** The additions are the
   top 3 ranked, non-excluded judges not already in the default set. The Quick set is the default
   plus the additions. Default judges are still ranked, for information.
9. **Cost estimate.** For each judge in the Quick set: its tokens per run over every settled run,
   qualifying or not. Typical is the sum of the medians; High is the sum of the 90th percentiles.
   Synthesis is included from `meta-review.md`'s `Synthesis` spend row once at least 2 runs record
   it. A judge with fewer than 2 runs with a token figure is left out of the sums and named. The
   biggest spread is named when a judge's 90th percentile is over twice its median.
10. **Detection rate, shown beside the ranking for comparison; it does not yet choose the Quick set.**
    Over every settled run: of the fixed clusters of its own group's kind in the runs where a judge
    was present, the share it raised. A run the judge was absent from counts neither way, and a judge
    with no such cluster has no rate. Each fixed cluster is weighted by
    severity: `minor` 1, `major` 3, and 20 if it is in the Escaped defects table; a cluster with no
    recorded severity weighs 1. The raw rate is unweighted. The shrunk rate adds 5 weighted clusters
    at the rate pooled across the judges of its group, so a judge seen on few clusters sits near its
    group's average.
    Weighted fixes per 100k tokens divides the judge's weighted fixes per run present by its median
    tokens per run. Escaped caught counts the clusters it raised that appear in an Escaped defects
    table, fixed or not. The script also totals the Fixes no judge raised tables, over the local runs
    that have one.

11. **Evidence.** A run's fixes come from its settled `outcome.md` when it has one, otherwise from
    its `triage.md`: a comment whose latest disposition is `fixed` or `partly fixed` is a fix, a
    `passed` comment was raised and not fixed, and any other disposition (separate work, for the
    user) is left out, since nobody decided whether the comment was right. The judges that raised a
    comment are the triage row's Judge cell. A run with neither file adds no measured run: its fixes
    are unknown, not zero. A judge's run is also left out when its tokens are not recorded.
12. **Weights.** A fix weighs what its aggregate section says: `issue` 3; `suggestion`, `question`,
    `note` and commit message 1; `nitpick` 0.5; praise 0, which leaves the comment out. Where a
    settled outcome records a severity, its weights apply instead (`major` 3, `minor` 1, and 20 for
    a cluster that escaped). A comment whose section is not recognised weighs 1.
13. **Positions.** A run is **round 1**, a **later-code** round or a **later-message** round. A
    later round is later-code when its `reviewed.tree` differs from the previous round's, and
    later-message when the tree is the same. The previous round is the one the earlier `triage.md`
    names as its next round, or the one with the same ticket and slug and the round number before.
    Without both trees the script falls back to the diff stat, then the run's panel, then the groups
    of the judges that ran. A manual run with no previous round is round 1.
14. **Figures per position.** For each judge at each position: its measured runs, its tokens, its
    **weighted credited fixes** (each fix's weight divided by k, the number of judges that raised
    the comment) and its **weighted sole fixes** (the whole weight of a fix that only it raised).
    Per 100k tokens, they are the `weightedCreditedFixesPer100k` and `weightedSoleFixesPer100k` of
    the output's `panels.<position>.judges`. Credited fixes reward a judge for fixes that others
    would also have found; sole fixes show what the panel loses without the judge, and are reported
    beside them.
15. **Rule A, at a later position.** With at least 5 measured runs at the position and at least 5 in
    round 1, a judge drops out of the position when its weighted credited fixes per 100k are below
    40% of its own round-1 figure. Round 1 has no rule A. A judge with too few runs at either
    position is not compared and stays.
16. **Removal once the data supports it, at any position, round 1 included.** With at least 30
    measured runs at the position, a judge drops out when a cautious estimate of its weighted sole
    fixes per 100k is below half the median of the same figure over the judges with at least 5 runs
    there. The cautious estimate adds 10 runs of the position's average behaviour (its average sole
    weight and tokens per run) to the judge's own, so a judge with few runs sits nearer the average,
    as rule 10's shrunk rate does. Below 30 runs the rule does nothing, so thin data cannot drop a
    judge. The rule also catches a judge that is weak in every round, which rule A cannot, since
    rule A compares a judge only with itself.
17. **Where the rules act.** `panels.round-1.quick` is the Quick set, rule 8's additions included,
    less the judges rules 15 and 16 drop. At a later position, `quick` is the Quick set less the
    dropped judges (a final round that reviews changed code), and `rereview` is the message group,
    plus `code-review` at later-code, less the dropped judges. The message group is the message
    judges of the Quick set and those seen at a later position, or `review-commit-message` when
    there are none. A later-message round runs `rereview` only.
18. **Floors.** Every panel keeps at least one message judge, and a panel that reviews code keeps at
    least one code judge. When the rules would drop every judge of a group from a panel, the
    best-scoring of them stays, and the output lists it in `keptByFloor`. A floor never adds a judge
    that the panel did not already have.
19. **Exploration.** A judge dropped at a position runs there again when it has been absent for four
    runs at that position, so about one run in five, and the run brings its figures up to date.
    `panels.<position>.exploring` lists the judges due, and the panel lists already include them.
20. **Changes since the last run.** The script chooses the panels twice: with every run, and without
    the most recent chain of rounds (the runs that share the latest run's ticket and slug, or its
    folder name without SHA and round). `panelChanges` has one entry for each judge that the rules
    dropped from a position, gave back to it, or brought back for exploration between the two, and,
    in round 1, for each judge the ranking added to or took out of the Quick set. An entry has the
    `judge`, `position`, `change` (`added` or `dropped`), `rule` (`rule-a`, `removal`, `exploration`
    or `ranking`), `figure`, `threshold` and `runs` (the figures as strings with two places), and a
    `line` for chat, for example "mr-review dropped from later code rounds: 0.31 weighted sole fixes
    per 100k (cautious estimate) over 32 runs, threshold 0.48, half the position's median".
    `firstCrossing` is `null`, except on the first run on which any judge is below rule 16's
    threshold when none was before; then it holds the judges and a `line` that asks for a backtest
    of the rule on this project's data before relying on it. The backtest is `node
    scripts/select-panel.mjs --root <artefact root> --backtest`: it replays each measured round with
    that run left out of the data, and prints the tokens the rules would have saved and the fixes
    they would have missed. A round never needs it.

## Reporting the result

In manual mode, the search subagent's reply carries the report below, which the main session uses in
step 3. In auto mode only items 1, 2, 3 and 6 are needed, and only for the panel's own notes: use
`panels` to choose the judges, put `panelChanges` and `firstCrossing` at the top of the reply, and
record the additions and the changes as decisions made by judge scoring.

From the script's JSON:

1. One line with the two counts, `settledOutcomeReports` and `previousRuns`, then `sources` (runs
   from the local files, the project's summary and the seed) and `defaultSource` (`quick.md`'s path,
   `published` or `argument`).
2. The Quick bullet, in the same form as the default bullet you were given, prefixed with ⏩:
   the judges in `panels.round-1.quick`: the default judges with their reasons unchanged, then each
   entry in `additions` with one short reason and its figures (`perHundredK`, `soleFixes`,
   `soleWeightedPerHundredK`, `qualifyingRuns`). A judge that `panels.round-1.dropped` lists is left
   out of the bullet; name it with its figures, as "left out by <rule>". If there are no
   additions, say why: `enoughHistory` false, or no judge outside the default set cleared the
   exclusion. Then name the ranked non-default judges that were excluded, as "left out, each under
   one fixed comment per run".
3. The cost line for the Quick set, copied from `quickEstimate`: `typical` and `high` rounded to one
   decimal place of a million (or to the nearest 10k below 1M), whether synthesis is included, each
   judge in `tooFew`, and `biggestSpread` if present.
4. The ranking table, one row per entry in `ranked`, in order, excluded judges marked
   "(excluded: under 1 credited fix per run)", default judges marked "(default)":

   The figures in this example and the next are invented.

   ```markdown
   | Judge                  | Qualifying runs | Credited fixes | Sole fixes |  Tokens | Credited fixes per 100k tokens | Weighted sole fixes per 100k tokens |
   | ---------------------- | --------------: | -------------: | ---------: | ------: | -----------------------------: | ----------------------------------: |
   | `complexity` (default) |               6 |           6.00 |          3 | 600,000 |                           1.00 |                                0.75 |
   ```

5. The detection table, one row per entry in `detection`, in order (grouped by `group`). Mark a
   judge with `runsUnderFormerName` over half its `runsPresent` "(mostly an earlier version)", and
   write "no rate" where `shrunkRate` is null:

   ```markdown
   | Judge         | Group | Runs present | Raised / fixed while present | Raw rate | Weighted rate | Shrunk rate | Sole fixes | Escaped caught | Weighted fixes per 100k tokens |
   | ------------- | ----- | -----------: | ---------------------------: | -------: | ------------: | ----------: | ---------: | -------------: | -----------------------------: |
   | `code-review` | code  |           10 |                      20 / 40 |     0.50 |          0.60 |        0.58 |          2 |              1 |                           3.00 |
   ```

   Then one line from `missedByAll`: fixes no judge raised, and over how many runs.

6. The `panelChanges` lines, one per entry, then `firstCrossing.line` when `firstCrossing` is not
   `null`. The main session shows these lines in chat when the round starts, so write each exactly
   as the script gave it. With no changes, give no line.
7. Under the tables, `tooFewRuns` as "too few runs" with their run counts, then one line each for
   `notes.reusedDropped`, `notes.zeroTokens`, `notes.annotatedTokens`, `notes.unmatchedSupport` and
   `notes.skipped`, and a judge with more than one entry in `briefVersions`.

   Runs made while a separate scoring subagent existed record its cost as a Support row serving no
   judge. The script lists that row in `notes.unmatchedSupport` and adds its tokens to no judge, and
   runs made since record no such row, so `notes.unmatchedSupport` is empty for them. A Support row
   for the panel, search or recorder subagent serves the whole run. The script lists it in
   `notes.runSupport` instead, and adds its tokens to no judge; give no line for it.
