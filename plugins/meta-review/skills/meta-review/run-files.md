# Front matter of meta-review run files

<!-- toc: none -->

Every file a run writes in its run folder, except the synthesis documents other than the aggregate,
starts with a YAML front matter block. The block repeats, as typed values, what the file's body
already states, so a script can read a run without parsing prose and tables. The body stays the
record for people; the front matter is a copy of some of its values.

Each document has a JSON Schema in [`schemas/`](schemas/), and every schema draws its shared
definitions from [`schemas/common.schema.json`](schemas/common.schema.json):

| File             | `schema` value           | JSON Schema                                                  | Written by                                                |
| ---------------- | ------------------------ | ------------------------------------------------------------ | --------------------------------------------------------- |
| `meta-review.md` | `meta-review/1`          | [`meta-review.schema.json`](schemas/meta-review.schema.json) | synthesis; the panel fills in tokens                      |
| `aggregate-by-*.md` | `aggregate/1`         | [`aggregate.schema.json`](schemas/aggregate.schema.json)     | `write-front-matter.mjs`, which the panel runs            |
| `J<n>-*.md`      | `meta-review-judge/1`    | [`judge.schema.json`](schemas/judge.schema.json)             | the judge; the panel fills in tokens                      |
| `triage.md`      | `meta-review-triage/1`   | [`triage.schema.json`](schemas/triage.schema.json)           | the recorder, from the main session's decisions           |
| `outcome.md`     | `meta-review-outcome/1`  | [`outcome.schema.json`](schemas/outcome.schema.json)         | the labelling agent, or the recorder for a `pending` file |
| `remedies.md`    | `meta-review-remedies/1` | [`remedies.schema.json`](schemas/remedies.schema.json)       | the recorder, or the labelling agent for learning point 2 |

## Reading run files from another tool

Read the front matter. It is the one stable interface a run offers: the number at the end of each
`schema` value is the format's version, and a change that removes, renames or retypes a field takes
the next number. The body is written for people, following the formats in
[`after-review.md`](after-review.md) and [`synthesis.md`](synthesis.md), and those formats change
between releases with no version.

A few body features stay fixed, because the skill's own scripts depend on them:

- An aggregate is named `aggregate-by-<grouping>.md`, and every comment heading in it has an anchor,
  `<a id="C01"></a>`, so `aggregate-by-<grouping>.md#C01` links to the comment.
- Every comment in an aggregate has a location line directly under its judges line (section
  `aggregate-by-<grouping>.md` below).
- `triage.md` has one Comments table. Its first column is Comment, and its Disposition column, found
  by the header name, holds one of the five values in `after-review.md` section 1.
  `validate-front-matter.mjs` checks the values and checks the `dispositions` counts against them.
- `triage.md`'s header has Previous round and Next round lines that link the rounds of a chain.
- The first quick round of an auto run (usually round 1) also holds `scoring.json`: the output of
  `score-judges.mjs rank`, or `{ "failed": "<the error>" }`. The panel writes it, with no front
  matter, and later rounds read it instead of scoring again ([`panel.md`](panel.md)). Besides the
  ranking it holds `panels`, the judges for every round position, and `panelChanges` and
  `firstCrossing`, the changes since the last run ([`judge-scoring.md`](judge-scoring.md) rules 11
  to 20). A run folder made before these keys existed holds a `scoring.json` without them, which a
  later round reads as "no data-driven panel". Judge scoring
  runs inside the panel subagent and no separate agent is dispatched for it, so the spend table has
  no Support row for scoring; a Support row with the role `judge-scoring` in an older run is still
  read, and counted for no judge.
- The main session adds the panel, search and recorder subagents' tokens to `meta-review.md` after
  each returns, with [`scripts/add-support.mjs`](scripts/add-support.mjs) (`SKILL.md` step 4). A run
  made before the script existed has none of those entries, and is still valid and still read.

## Rules for every block

- **The same agent writes the front matter and the body**, in the same write, and changes both
  together whenever it changes a value that both state.
- **Values are well formed, never free text**: ids, enumeration values, integers, SHAs, ISO 8601
  dates and times, booleans, and lists of those. Reasons, descriptions, names of people and anything
  else in prose stay in the body. The one exception is `reviewed.squashed[].subject` and
  `reviewed.message`, which a script copies from git and `squash-message.txt` unchanged.
- **Every string is double-quoted**, including SHAs, versions, dates and enumeration values. Integers,
  `true`, `false` and `null` are not quoted. Quoting keeps every YAML parser reading a value the same
  way: unquoted, `1234e56` is a number and `2026-01-15` a date to some parsers.
- **A value not yet known is `null`**, and is filled in when it becomes known. A value the writer
  cannot find out stays `null`; never guess one. Every field is present in every block, `null` or not.
- **Block style only**: two-space indentation, one key per line, lists as `-` items, an empty list
  as `[]`. No anchors, no multi-line strings, no comments after a value.
- Integers are plain: `120000`, never `120,000`. A token count that the body annotates (for
  example "understated, rerun") is `null`.
- The block opens with `---` on the first line of the file and closes with `---`; the title heading
  follows after one blank line.

[`scripts/front-matter.mjs`](scripts/front-matter.mjs) reads and writes this form. A script that reads
run files reads the front matter first and falls back to the body for a file without it, as
[`scripts/score-judges.mjs`](scripts/score-judges.mjs) does.
[`scripts/add-front-matter.mjs`](scripts/add-front-matter.mjs) adds front matter to the files of runs
made before the skill wrote it (see "Older runs" below).

[`scripts/validate-front-matter.mjs`](scripts/validate-front-matter.mjs) checks the front matter of run
files against these schemas. The command takes run files or run folders, picks each schema from the file's
`schema` field, and prints one line per file, or JSON with `--json`. A run file with no front matter,
an unreadable block or a `schema` value that does not belong to its file is invalid; any other file in
a folder is skipped. The command exits 0 when every run file is valid, 1 when any is invalid, and 2 on a
usage error:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/validate-front-matter.mjs [--json] <run folder or file> ...
```

## Shared values

| Value       | Form                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| SHA         | lower-case hex, 7 to 40 characters, as the body writes it                                                                      |
| date        | `YYYY-MM-DD`                                                                                                                   |
| time        | `YYYY-MM-DDTHH:MM:SSZ`, or with an offset such as `+01:00`; a date alone when only the date is known                           |
| folder      | a run folder's name without its path, `meta-review-…-<N>`                                                                      |
| model       | the exact model ID the agent reported, such as `claude-sonnet-5`; `null` when it reported none                                 |
| tier        | `frontier`, `strong`, `standard` or `light` (`SKILL.md` "Models")                                                              |
| kind        | `skill` (a plain skill, a forked skill or a slash command), `prompt` or `built-in`                                             |
| group       | `message`, `code` or `lint` (`SKILL.md` step 2)                                                                                |
| count       | an integer, 0 or more                                                                                                          |
| diff        | `{files, insertions, deletions}`, the `--stat` summary line as integers; git leaves out a part that is zero, which is `0` here |
| meta_review | `{version, commit, uncommitted}`: the `**Meta-review:**` line of `SKILL.md` step 1                                             |

`meta_review.version` is the plugin version (`0.1.0`), `unknown` when `plugin.json` could not be
read, or `unversioned` for a run made before versions were recorded. `commit` is the short SHA of the
last commit that touched the plugin and `uncommitted` whether it had uncommitted changes; both are
`null` unless the plugin ran from a git checkout. `**Meta-review:** 0.1.0 (abc1234, uncommitted
changes)` is:

```yaml
meta_review:
  version: "0.1.0"
  commit: "abc1234"
  uncommitted: true
```

## `meta-review.md`

Synthesis writes the block when it writes the file. The panel then fills in `synthesis.tokens`,
`tokens.synthesis`, `tokens.total` and `completed` when it writes synthesis's token count into the
spend table (`panel.md` step 5), and any judge token count that was `pending`. The main session then
adds the `support[]` entries for the panel, search and recorder subagents, and updates
`tokens.support` and `tokens.total` with them.

[`scripts/write-front-matter.mjs`](scripts/write-front-matter.mjs) writes every `reviewed.*` field;
the panel runs it after synthesis (`panel.md` step 5). The script takes `reviewed.dependencies` and
`reviewed.gates`, and the body lines that state them, from data files the main session leaves in the
run folder, and the other fields from git, the squash refs, the run folder and, in a first round,
`--sha` and `--fixed-point`: the same values as in the aggregates. Synthesis writes `null` for
`reviewed.synthetic`, `.sha`, `.tree`, `.fixed_point`, `.head` and `.diff`, and leaves out the other
`reviewed` fields. Synthesis writes every field outside `reviewed`; the panel and the main session
fill in the later figures, as above.
Its error messages name the field and point to this section. The script is meant to write more of
the block from data over time, so that synthesis writes only the body.

| Field                              | Type                 | Value                                                                                                                                                          |
| ---------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema`                           | string               | `meta-review/1`                                                                                                                                                |
| `meta_review`                      | meta_review          | the brief's `**Meta-review:**` line                                                                                                                            |
| `run.ticket`                       | string or null       | the ticket in the run name, as its tracker writes it; `null` with no ticket                                                                                    |
| `run.slug`                         | string or null       | the slug as the run folder writes it, lower case with hyphens; `null` with no slug                                                                             |
| `run.sha`                          | SHA                  | the run name's SHA: the reviewed commit, or in a later round the branch `HEAD`                                                                                 |
| `run.round`                        | integer              | the round number `<N>`                                                                                                                                         |
| `run.folder`                       | folder               | this run folder                                                                                                                                                |
| `mode`                             | `manual` or `auto`   | the Mode line                                                                                                                                                  |
| `invoked_by`                       | string               | `user`, `instruction` (a standing instruction) or `skill:<name>`, as the Invoked by line says                                                                  |
| `started`                          | time                 | when the panel started, which the panel passes to synthesis                                                                                                    |
| `completed`                        | time or null         | `null` until the panel has filled in synthesis's tokens; then the time it did                                                                                  |
| `reviewed.synthetic`               | boolean              | whether the judges reviewed a synthetic squash commit (a later round); written by `write-front-matter.mjs` |
| `reviewed.sha`                     | SHA                  | the pinned SHA every judge reviewed, in full; written by `write-front-matter.mjs` |
| `reviewed.tree`                    | SHA                  | that commit's tree, `git rev-parse <sha>^{tree}`. Re-review rounds compare it to decide whether code judges must run again; written by `write-front-matter.mjs` |
| `reviewed.fixed_point`             | SHA                  | the fixed point the diff runs from; written by `write-front-matter.mjs` |
| `reviewed.head`                    | SHA                  | the branch `HEAD` the synthetic commit was built from; in a first round, the same as `reviewed.sha`; written by `write-front-matter.mjs` |
| `reviewed.diff`                    | diff                 | the figures of `git diff --shortstat <fixed point>...<sha>`; written by `write-front-matter.mjs` |
| `reviewed.dependencies`            | object or null, optional | whether the judges had the checkout's installed dependencies; written by `write-front-matter.mjs` from the run folder's `dependencies.json`, with the `**Dependencies:**` body line. `null` when the file is missing, which means not recorded, not "not linked". Runs made before the field existed have none, and are still valid |
| `reviewed.dependencies.where`      | enumeration          | `worktree` (a review worktree, with the links `link-dependencies.mjs` made) or `checkout` (the judges reviewed in the checkout, with its own installed packages)                    |
| `reviewed.dependencies.linked`     | list of strings or null | the lockfile folders whose `node_modules` was linked, relative to the repository root (`.` for the root); only folders that govern a file the diff changes. `null` for `checkout` |
| `reviewed.dependencies.skipped[]`  | list or null         | `{folder, reason}` for each folder the diff changes that was not linked; `reason` is one of the script's fixed phrases, such as `package-lock.json differs from <sha>`. `null` for `checkout` |
| `reviewed.gates[]`                 | list or null, optional | the latest gate results the judges were given, `{gate, result, commit}`: the gate's name, `pass` or `fail`, and the SHA it ran on; written by `write-front-matter.mjs` from `gates.json`, with the `**Gates:**` body line. `[]` when none were available; `null` when `gates.json` is missing, which means not recorded. Runs made before the field existed have none |
| `reviewed.squashed[]`              | list, optional       | in a later round, `{sha, subject}` for each commit the synthetic commit squashes, oldest first: `git log --reverse --format='%H %s' <fixed point>..<head>`; `[]` in a first round. Runs made before the field existed have none; written by `write-front-matter.mjs` |
| `reviewed.refs`                    | object or null, optional | in a later round, `{squash, head}`: `refs/meta-review/<run folder>/squash` and `/head` (`SKILL.md` "Rounds after the first"); `null` in a first round; written by `write-front-matter.mjs` |
| `reviewed.message`                 | string or null, optional | in a later round, the text of `squash-message.txt` without its final newline, the synthetic commit's message; `null` in a first round; written by `write-front-matter.mjs` |
| `panel`                            | enumeration          | `quick` (the Quick set), `message` (the message group only), `full` (every ✅ row on "go") or `custom`                                                         |
| `panel_changes[]`                  | list, optional       | one item per judge that judge scoring added to or dropped from a round position's panel since the last run; `[]` with none. Runs made before the field existed have none, and are still valid |
| `panel_changes[].judge`            | string               | the judge's general name, kebab-case                                                                                                                           |
| `panel_changes[].position`         | enumeration          | `round-1`, `later-code` or `later-message`                                                                                                                     |
| `panel_changes[].change`           | enumeration          | `added` or `dropped`                                                                                                                                           |
| `panel_changes[].rule`             | enumeration          | `rule-a`, `removal`, `exploration` or `ranking` (`judge-scoring.md` rules 15 to 20)                                                                            |
| `panel_changes[].figure`           | string or null       | the judge's figure that the rule compared, as a decimal with two places (`"0.31"`), or the runs since it last ran for `exploration`; front matter holds integers only, so a decimal is a string |
| `panel_changes[].threshold`        | string or null       | the figure it was compared with, in the same form                                                                                                              |
| `panel_changes[].runs`             | count or null        | the measured runs at the position behind the figure                                                                                                            |
| `judges[]`                         | list                 | one item per J number, re-runs and killed attempts included, in J order                                                                                        |
| `judges[].j`                       | integer              | the J number                                                                                                                                                   |
| `judges[].name`                    | string               | the general name, kebab-case, as the spend table's Agent cell gives it                                                                                         |
| `judges[].kind`, `.group`          | kind, group          | from the brief                                                                                                                                                 |
| `judges[].model`, `.tier`          | model, tier          | the model the judge reported, and the tier requested                                                                                                           |
| `judges[].tokens`                  | count or null        | the judge's tokens; `null` while `pending` or "not reported"                                                                                                   |
| `judges[].status`                  | enumeration          | `ok`; `rerun` when a later J number replaced it; `failed` when it wrote no usable review; `killed`                                                             |
| `judges[].transcript`              | enumeration          | the transcript check: `clean`, `breach`, `side_effect` or `unverified`                                                                                         |
| `judges[].comments`                | count                | the clusters the judge raised (★, ✓ or ~ in the cluster table), praise included                                                                                |
| `synthesis.model`, `.tier`         | model, tier          | the Synthesis model line                                                                                                                                       |
| `synthesis.tokens`                 | count or null        | `null` until the panel fills it in                                                                                                                             |
| `support[]`                        | list                 | one item per support agent in the spend table                                                                                                                  |
| `support[].role`                   | string               | kebab-case id of what the agent did: `ticket-fetch` (serves one judge), or `panel`, `search`, `recorder` (serve the whole run; the main session adds them). Runs made while a scoring subagent existed also have `judge-scoring` |
| `support[].model`, `.tokens`       | model, count or null | as the spend table records them; `tokens` is `null` for "not reported", and `tokens.support` and `tokens.total` are then `null` too                              |
| `tokens.judges`                    | count or null        | the sum of the judge rows; `null` while any is unknown                                                                                                         |
| `tokens.synthesis`                 | count or null        | the same as `synthesis.tokens`                                                                                                                                 |
| `tokens.support`                   | count or null        | the sum of the support rows, the main session's panel, search and recorder rows included; `0` with none; `null` while any is "not reported"                    |
| `tokens.total`                     | count or null        | the Combined row, which includes every support row; `null` while any part is unknown                                                                           |
| `comments.total`                   | count                | the `C` numbers                                                                                                                                                |
| `comments.by_priority`             | counts               | `issue`, `suggestion`, `question` (question and note), `nitpick`, `praise`: every cluster by its conventional-comment prefix, commit-message clusters included |
| `comments.recommended`             | count                | clusters marked 🙋‍♂️                                                                                                                                             |
| `comments.passed`                  | count                | clusters marked 🙈, praise included                                                                                                                            |
| `comments.passed_in_earlier_round` | count                | 🙈 clusters held as "passed in round N"                                                                                                                        |
| `documents`                        | list of strings      | the files written this run, from the "Documents produced" table                                                                                                |

The `run.*` fields are the run name's parts, not the run name itself: none of them holds the
`— round <N>` suffix that a run in auto mode adds to its run name (`SKILL.md` step 1). `run.round`
holds the round number, and `run.folder` never carries the suffix. Read the fields from the run
folder's name, which has no suffix, and accept an older run name without one.

## `aggregate-by-<grouping>.md`

Each aggregate's front matter holds what a reader needs without `meta-review.md`. Synthesis writes
only the body. `write-front-matter.mjs` writes the whole block into every `aggregate-by-*.md` in
the run folder, after synthesis (`panel.md` step 5): the counts from the aggregate's own comments,
the run from the run folder's name, and `reviewed` from git, the squash refs and the run folder. In
a first round there are no squash refs, so the panel passes the pinned SHA and the fixed point as
`--sha` and `--fixed-point`. The SHAs are full, as git gives them.

| Field      | Type     | Value                                                                                                                  |
| ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| `schema`   | string   | `aggregate/1`                                                                                                          |
| `run`      | object   | the same as `meta-review.md`'s `run.*`, read from the run folder's name                                                |
| `comments` | object   | the same fields as `meta-review.md`'s `comments.*`, counted from this aggregate's comments as described below          |
| `reviewed` | object   | the same fields as `meta-review.md`'s `reviewed.*`, every one present: `dependencies`, `gates`, `squashed`, `refs` and `message` included |

Each comment is a heading, `### 🙋‍♂️ C05 — <title>` (recommended) or `### 🙈 C05 — <title>` (passed),
then the disagreement flag if any, the judges line, and directly under the judges line the location
line: the conventional-comment prefix in backticks, the judge's own label in brackets, an em dash,
then every location, each `path:line` or `path:start-end` in backticks, comma-separated.

```markdown
`issue` (J2: high) — `src/a.ts:12`, `src/b.ts:30-34`
```

A comment on the commit message ends `— commit message`, not in backticks. A comment with no location has
the prefix and label only, with no dash. The prefix is one of `issue`, `suggestion`, `question`,
`note`, `nitpick` and `praise`; `note` counts under `question`. A passed comment whose text says
"passed in round N" counts in `passed_in_earlier_round`.

[`scripts/check-aggregate.mjs`](scripts/check-aggregate.mjs) checks a run folder's aggregates, or
the aggregate files given: that the front matter validates against the schema, that every comment
has a heading marker and a well-formed location line, and that the counts match the comments. Each
error names the comment and the rule. An aggregate with no front matter, from a run made before
aggregates had any, is skipped and reported as such. Exit 0 when none is invalid, 1 when any is, 2
on a usage error:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/check-aggregate.mjs [--json] <run folder or aggregate> ...
```

## `J<n>-*.md`

The judge writes the block when it writes its review, from the values its prompt gives it, and
leaves `tokens` `null`. When the judge returns, the panel writes the judge's tokens into `tokens`.

| Field           | Type          | Value                                                                     |
| --------------- | ------------- | ------------------------------------------------------------------------- |
| `schema`        | string        | `meta-review-judge/1`                                                     |
| `j`             | integer       | the J number                                                              |
| `name`          | string        | the `<REVIEW_NAME>` in the file name                                      |
| `kind`, `group` | kind, group   | as the prompt gives them                                                  |
| `model`         | model         | the exact model ID the judge is running on; `null` if it cannot state one |
| `tier`          | tier          | the tier requested                                                        |
| `tokens`        | count or null | `null` until the panel fills it in                                        |
| `sha`           | SHA           | the SHA reviewed, as in the `**SHA:**` line                               |
| `diff`          | diff          | the `**Diff reviewed:**` line                                             |

## `triage.md`

The recorder writes the block when it creates the file and updates it with every row it adds or
changes, from the decisions the main session gives it (`after-review.md` section 2). The block has
no token fields: the recorder's own tokens go to the round's `meta-review.md`, and the round block's
Usage line, in the body, holds the main session's readings (`after-review.md` "What the round block
records").

| Field          | Type           | Value                                                                                                                                 |
| -------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `schema`       | string         | `meta-review-triage/1`                                                                                                                |
| `run`          | folder         | this run folder                                                                                                                       |
| `round`        | integer        | the round number                                                                                                                      |
| `cap`          | integer        | the round cap in force                                                                                                                |
| `meta_review`  | meta_review    | as in `meta-review.md`                                                                                                                |
| `dispositions` | counts         | `fixed`, `partly_fixed`, `separate` (separate work), `passed`, `for_user`: one per comment, by its latest row                         |
| `fix_commits`  | list of SHAs   | the fix commits the Comments table names, in the order it first names them; updated to the squashed SHA when the commits are squashed |
| `next_round`   | folder or null | the next round's folder, once it exists                                                                                               |
| `handed_over`  | boolean        | whether the handover has been shown to the user                                                                                       |

`validate-front-matter.mjs` also reads the Comments table, found by its Disposition column header.
It reports every Disposition value outside the five in `after-review.md` section 1, and every
non-null `dispositions` count that differs from the number of comments whose latest row has that
disposition. A null count, written by older runs, is not compared.

## `outcome.md`

The labelling agent writes the block with the file (`outcome-labelling.md`). The recorder writes it
when the main session has it write a `pending` file (`SKILL.md` step 6).

| Field                   | Type                | Value                                                                                                                                  |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `schema`                | string              | `meta-review-outcome/1`                                                                                                                |
| `run`                   | folder              | the run folder labelled                                                                                                                |
| `status`                | enumeration         | `settled`, `pending` or `abandoned`                                                                                                    |
| `checked`               | date                | the Checked line                                                                                                                       |
| `landed`                | SHA or null         | the Landed line; `null` unless settled                                                                                                 |
| `verdicts`              | counts or null      | `fixed`, `not_fixed`, `unclear`, `excluded_praise`, `excluded_lint`: the Per cluster table's Verdict column; `null` unless settled     |
| `escaped`               | count or null       | rows of the Escaped defects table, `0` when the table is left out; `null` unless settled                                               |
| `fixes_no_judge_raised` | count or null       | rows of the Fixes no judge raised table other than `none`; `null` unless settled                                                       |
| `meta_review`           | meta_review or null | the run's version, from its `meta-review.md`; `null` when it recorded none                                                             |
| `labelled_with`         | meta_review or null | the labelling pass's own version when it differs from `meta_review`; `null` when the same                                              |
| `tokens`                | count or null       | the Tokens column of the Per judge and Support tables, summed; `null` unless settled, or when any row's figure is missing or annotated |

## `remedies.md`

Whoever adds a row or records a decision updates the block in the same write: the recorder for
learning point 1 and for every decision, the labelling agent for learning point 2.

| Field       | Type   | Value                                                                                    |
| ----------- | ------ | ---------------------------------------------------------------------------------------- |
| `schema`    | string | `meta-review-remedies/1`                                                                 |
| `run`       | folder | this run folder                                                                          |
| `decisions` | counts | `pending`, `applied`, `drafted`, `declined`, `deferred`: the rows by the Decision column |

## Older runs

`add-front-matter.mjs` builds the block for a file written before the skill wrote front matter. It
reads only that run folder's files, puts in a value only when the body states it in a form the
script parses exactly, and writes `null` everywhere else. It never changes a file that already has
front matter.

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/add-front-matter.mjs --dry-run <run folder> ...
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/add-front-matter.mjs --min-age 10 <run folder> ...
```

`--dry-run` prints each block it would write and its `null` fields, and writes nothing. `--min-age`
skips a file modified less than that many minutes ago, which another session may still be editing.
Both print a JSON summary with the count of `null` fields by field name.

Some fields have no source in an older run, and stay `null`: `completed`, `judges[].transcript`,
`comments.passed_in_earlier_round`, `reviewed.tree` in a first round, and `invoked_by` where the run
recorded no Invoked by. `started` is the date of the judge files' `**Date:**` lines.
