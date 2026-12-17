# Outcome labelling

<!-- toc: none -->

Read by a `standard`-tier subagent, one per earlier run folder (`meta-review-<TICKET>-<slug>-<SHA>-<N>/`, or the older
`meta-review-<SHA>-<N>/`). The
subagent is dispatched only on the user's request or approval: from `SKILL.md`'s "Labelling an
earlier run's outcome" section, or from step 6's own-commit case. Nothing in a meta-review run dispatches it
automatically. The subagent skips any folder whose `outcome.md` reads `Status: abandoned`. The main thread
does not read this file. The pass finds out which of the run's comments were later fixed, so that
`judge-scoring.md` can score judges by what their comments achieved.

## Boundaries

You may write two files in your run folder: `outcome.md`, and `remedies.md` (section 4). Edit nothing
else, and run only read-only git
commands (`log`, `diff`, `show`, `cherry`, `rev-parse`, `cat-file`, `blame`). Do not fetch, check out,
reset, create worktrees, or change any ref, except fetching a run's own `refs/meta-review/` refs from
its `commits.bundle` (below). If a command would change git state otherwise, do not run it.

Your brief gives the run folder, its run name, today's date and the version of the meta-review plugin
doing the labelling (`SKILL.md` step 1, the `**Meta-review:**` line), and may also give a landing point, defects found
after the change landed, or an instruction to mark the run abandoned. Take the reviewed SHA and the
fixed point from the judge files' `**SHA:**` lines. In a first round the SHA is also the last hex part
before the round number in the folder name. In a later round the judges reviewed a synthetic squash
commit and the folder is named after the branch `HEAD` it was built from: `meta-review.md` and
`triage.md` carry a **Reviewed as** block giving both, and the local refs
`refs/meta-review/<run folder name>/squash` and `.../head` that keep them. If the refs are missing,
fetch them from the run folder's `commits.bundle` as the block says; that adds refs, so it is the one
ref change you may make. Compare code against the synthetic commit; its tree is the reviewed tree.

**Comment numbers are links** to the anchor synthesis writes above each cluster heading:
`[C01](aggregate-by-priority.md#C01)`, or whichever aggregate file the run has. A comment from another
round links into that round's folder: `[round 1's C04](../<other run folder>/aggregate-by-priority.md#C04)`.
After writing `outcome.md` or `remedies.md`, let the script make the links, and check them, with
`${CLAUDE_PLUGIN_ROOT}` replaced by the folder two levels above this skill's folder. `--only` keeps
it to the two files you may write:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs links <run folder> --only outcome.md,remedies.md
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs links <run folder> --only outcome.md,remedies.md --check
```

A number the check still lists has no anchor in the aggregate: leave it plain and say so in your
reply. Adding the anchor is not yours to do, because you may not edit the aggregate.

**The version lines.** Every `outcome.md`, whatever its status, has these lines under the title, before
`Status:`. The first is the version of the meta-review that made the run being labelled: copy the
value of the `**Meta-review:**` line in the run's `meta-review.md`, or write `not recorded` when the
file has none. The second is needed only when the plugin doing the labelling differs from that
version, and says which is which:

```markdown
**Meta-review:** 0.1.0 (abc1234def)

**Labelled with meta-review:** 0.2.0
```

`**Meta-review:**` is the run's version and `**Labelled with meta-review:**` the labelling pass's own.
Leave the second line out when the two values are the same. When the labelling pass updates an
existing `Status: pending` file, it keeps these lines current in the same way.

**The front matter.** Every `outcome.md` starts with a YAML front matter block that repeats the body's
values ([`run-files.md`](run-files.md)); write it in the same write as the body, and replace it whenever you
update the file. Every string is double-quoted. A `pending` or `abandoned` file has `null` for
`landed`, `verdicts`, `escaped`, `fixes_no_judge_raised` and `tokens`:

```markdown
---
schema: "meta-review-outcome/1"
run: "<run folder name>"
status: "pending"
checked: "<YYYY-MM-DD>"
landed: null
verdicts: null
escaped: null
fixes_no_judge_raised: null
meta_review:
  version: "0.1.0"
  commit: "abc1234def"
  uncommitted: false
labelled_with:
  version: "0.2.0"
  commit: null
  uncommitted: null
tokens: null
---
```

`meta_review` is the `**Meta-review:**` line as a value, or `null` for `not recorded`;
`labelled_with` is the `**Labelled with meta-review:**` line, or `null` when that line is left out.

**An abandoned run.** If the brief says the run was abandoned, write `outcome.md` containing only the
form below and stop. Nothing else in this file applies, and no later pass checks the run again.

```markdown
# Outcome — <RUN_NAME>

<version lines, as in "The version lines" below>

Status: abandoned
Checked: <YYYY-MM-DD>
Reason: <one line, from the brief>
```

## 1. Where did the reviewed change end up?

Reviewed SHA `<sha>`, fixed point `<fp>` (the `<sha>^` the judges diffed against, from the judge
files).

**A landing point in the brief.** The main thread may give one or more landing points: a merge or
squash commit SHA, or the commits of the reviews that replaced the run's change. Skip the search
below and use them, but still confirm that the subject, author and stat match the reviewed commit,
or, for several commits, that together they cover it. If they do not match, write `Status: pending`
with that as the reason. The review that supplied the landing point was used only to find it: judge
fixes by the code, as step 2 says.

Check merged first. An amend or rebase can land the change under a different SHA, so use both:

```bash
git cherry origin/<main branch> <sha> <fp>         # "-" means an equivalent commit is already upstream
git log --oneline origin/<main branch> | rg -F "<subject line of the reviewed commit>"
```

- **Merged:** the landing point is the matching commit on `origin/<main branch>`. Confirm that its subject,
  author and stat match the reviewed commit before relying on it.
- **Not merged:** the landing point is the tip of the branch that held the commit. Find it with
  `git branch -a --contains <sha>` or, after an amend, a subject-line search of the branch's `git log`.
  If no branch contains the commit, search the reflog-reachable branches by subject.

**Stop with `Status: pending` when the outcome cannot be settled yet:** the branch tip is still `<sha>`
with no later commit, the commit cannot be found anywhere, or the change is not merged and the branch
has not moved. Write `outcome.md` containing only:

```markdown
# Outcome — <RUN_NAME>

<version lines, as in "The version lines" below>

Status: pending
Checked: <YYYY-MM-DD>
Reason: <one line>
```

Then stop. A later run of the pass will check again.

## 2. Mark every cluster

List the run's clusters. Take them from `aggregate-by-*.md` if the folder has one: its `C` headings,
file:line and judge lines. Otherwise take them from the other documents (`meta-review.md`'s cluster
table, `everything`, `index`) or, with no summary document, by reading the judge files. For
clusters you build yourself from judge files, number them `C01`, `C02`, … in the order you meet them
and say so in `outcome.md`.

**`triage.md`, if the run folder has one, is a set of claims, not facts.** The session that triaged
the run wrote down what it meant to do with each comment: fixed in a given commit, passed for a given
reason, sent to separate work. Use a row to know where to look — which commit, which branch — and
then judge the cluster by the code, as below. A row saying `fixed` is not a verdict, and a row saying
`passed` does not stop you marking the cluster `fixed` if the code shows it was. Note in the
cluster's Reason when your verdict differs from the row.

For each cluster, read the code at its file:line in the reviewed commit and the diff from the reviewed
SHA to the landing point (`git diff <sha> <landing> -- <file>`). Follow the code if the file was
renamed or the lines moved. Mark it:

- `fixed` — the change clearly addresses what the comment asked for.
- `not fixed` — the code the comment was about is unchanged, or changed without addressing it.
- `unclear` — anything else. A nearby line can change for unrelated reasons; use `unclear` when the
  change does not clearly address the comment. A comment about code the landing point deleted
  entirely is `unclear` unless the deletion plainly is the fix.

**Groups.** Each judge file's `**Group:**` line says whether the judge reviews the `message`, the
`code`, or is a `lint` judge. A run that predates the line has none; take `review-commit-message`,
`check-commit-message` and `commit-message` as `message`, a linter or formatter such as
`markdown-lint` as `lint`, and every other judge as `code`. Record the group in the per-judge table.

**Lint clusters are not labelled.** A cluster raised only by `lint` judges gets the verdict
`excluded (lint)` and no severity: those judges run only when the user asks, and what they report is
mechanical. A cluster that a `lint` judge raised alongside other judges is labelled as usual.

**Each cluster has a kind**, `message` or `code`: what the comment is about, whichever judge raised
it. Judges are scored only against clusters of their own group's kind.

**Commit-message clusters** (kind `message`) are those about the message's wording, subject or body,
or about what it says or leaves out. Judge them by comparing the reviewed commit's message
(`git log -1 --format=%B <reviewed-sha>`) with the landed commit's message, or, when the change was
split, the messages of the commits it was split into. Do not use the code diff. `fixed` means the
landed message addresses the comment.

**Praise is excluded.** A cluster whose conventional-comment prefix is `praise`, or that is plainly
praise with no requested change, is not marked `fixed`, `not fixed` or `unclear`. Give it the verdict
`excluded (praise)` and leave it out of every per-judge count.

Resolved GitLab threads are not evidence of a fix. A thread can be resolved because the author
disagreed, or by mistake. Judge only by the code.

**Severity.** Give every cluster except praise a severity, from what the code at the reviewed SHA
would have done had the comment been ignored, not from the judge's own label:

- `major` — wrong behaviour a user could meet, data loss or exposure, a security weakness, a broken
  or misleading test, or a commit message that misstates what the change does.
- `minor` — everything else: structure, naming, duplication, style, missing detail in a message.

**Escaped defects.** Your brief may name defects that were found after the change landed (in
production, or by QA). For each, find the cluster that raised it, if any, and list it in the
**Escaped defects** table; with no cluster, list it with `none` in the C column. Do not look for
escaped defects yourself; only the brief can tell you about them.

**Fixes no judge raised.** Read the whole diff from the reviewed SHA to the landing point. List each
change that corrects a defect or a problem in the reviewed code and that no cluster asked for, in
the **Fixes no judge raised** table, with a severity. Leave out changes that only add the work of a
later ticket, follow from a cluster's fix, or rename or reformat. For a commit message, list a
correction to what the reviewed message said that no cluster asked for.

## 3. Write `outcome.md`

The figures in this example are invented. In the front matter, `verdicts` counts the Per cluster
table's Verdict column, `escaped` the Escaped defects rows (`0` when the table is left out),
`fixes_no_judge_raised` the Fixes no judge raised rows other than `none`, and `tokens` the sum of
the Per judge and Support tables' Tokens, or `null` when any is missing or annotated.

```markdown
---
schema: "meta-review-outcome/1"
run: "<run folder name>"
status: "settled"
checked: "<YYYY-MM-DD>"
landed: "<sha>"
verdicts:
  fixed: 1
  not_fixed: 0
  unclear: 0
  excluded_praise: 0
  excluded_lint: 0
escaped: 1
fixes_no_judge_raised: 1
meta_review:
  version: "0.1.0"
  commit: "abc1234def"
  uncommitted: false
labelled_with: null
tokens: 168000
---

# Outcome — <RUN_NAME>

**Meta-review:** 0.1.0 (abc1234def)

Status: settled
Checked: <YYYY-MM-DD>
Landed: `<sha>` (merged into origin/<main branch> | branch tip of `<branch>`)

## Per judge

| Judge         | J   | Kind     | Group | Brief version                                    | Model                             |  Tokens | Clusters raised | Fixed | Not fixed | Unclear |
| ------------- | --- | -------- | ----- | ------------------------------------------------ | --------------------------------- | ------: | --------------: | ----: | --------: | ------: |
| `code-review` | J1  | built-in | code  | `briefs/code-review.md @ 3f2a9c1, claude 2.1.70` | Opus 5 (`claude-opus-5`) [strong] | 160,000 |               8 |     3 |         4 |       1 |

## Support

| Serves | Agent               | Tokens |
| ------ | ------------------- | -----: |
| J3     | ticket fetch for J3 |  8,000 |

## Per cluster

| C                                   | File:line     | Judges                    | Kind | Severity | Verdict | Reason                                                           |
| ----------------------------------- | ------------- | ------------------------- | ---- | -------- | ------- | ---------------------------------------------------------------- |
| [C01](aggregate-by-priority.md#C01) | `src/a.ts:42` | `code-review`, `coupling` | code | major    | fixed   | The guard on line 40 now covers the null case the comment named. |

## Escaped defects

| C                                   | Found                  | Defect                                            |
| ----------------------------------- | ---------------------- | ------------------------------------------------- |
| [C01](aggregate-by-priority.md#C01) | production, 2026-10-02 | A list screen requested every page on each visit. |

## Fixes no judge raised

| File:line     | Severity | Change                                          |
| ------------- | -------- | ----------------------------------------------- |
| `src/b.ts:17` | major    | The off-by-one in the page count was corrected. |
```

Omit the Escaped defects table when the brief names none. Keep the Fixes no judge raised table
with a single row reading `none` when you find none, so a reader can tell the check was made.

- **Judge** is the general name (`code-review`, `coupling`), without run suffixes. **J** is the J number,
  for cross-reference only. Keep one row per J number, re-runs and killed attempts included.
  [`judge-scoring.md`](judge-scoring.md) combines the rows that share a general name; do not combine them here.
- A support agent's tokens are not added to a judge's row. Below the per-judge table, add a
  **Support** table with one row per support agent in the run's spend table: the J number it served,
  and its Tokens as recorded, with `—` for **Serves** when the agent served the whole run (the
  panel, search and recorder subagents). Omit the table when the run had no support agent.
  `score-judges.mjs` lists those rows in `notes.runSupport` and adds their tokens to no judge.
- **Brief version** is the path and hash, the prompt hash, or the built-in version, as the run recorded
  it. Write "not recorded" for a run that predates the `**Brief:**` line.
- **Model** is the name, exact ID and requested tier. **Tokens** is the figure the run recorded. Write
  "not recorded" where either is absent.
- **Clusters raised** counts the clusters whose Judges cell names this judge, excluding clusters
  with verdict `excluded (praise)` or `excluded (lint)`. **Fixed**, **Not fixed** and **Unclear** split that count by
  verdict, so the three add up to it.
- Praise clusters stay in the per-cluster table, so the numbering stays complete.
- In the per-cluster table, **Judges** lists every judge that raised the cluster, by general name.
  Every judge in a fixed cluster gets credit for it, whether or not its wording survived into the
  aggregate.
- **Reason** is one line, naming what you saw in the code.

## 4. Learning point 2

Once `outcome.md` is written with `Status: settled`, look for cheaper ways to catch what the run
missed or passed. Skip this section for a `pending` or `abandoned` outcome. Take three sources:

- **Escaped defects** — every row of the Escaped defects table.
- **Fixes no judge raised** — every row of that table except `none`.
- **Passed comments fixed anyway** — clusters marked `fixed` that the aggregate marked 🙈, or that
  `triage.md` records as passed.

For each, propose a remedy where one would work, of one of these kinds, in this order of cost per
future run: lint rule or build config; local instruction or skill rule; `settled.md` entry;
`blind-spots.md` entry; issue on the meta-review repository. For a passed comment fixed anyway, also
consider whether a `settled.md` entry should be corrected or removed, and whether synthesis should
have recommended it.

Before proposing, read the `remedies.md` files of the other run folders under the same root, and do
not propose anything already declined there.

Write the proposals to `remedies.md` in the run folder, in the form
[`after-review.md`](after-review.md) section 7 gives: add rows after any learning point 1 already wrote,
continuing the `L` numbers, with Point `2`, sorted by cost per future run among the new rows, and
Decision `pending`. Create the file in that form if the run has none, front matter included, and
update the front matter's `decisions.pending` for the rows you add. You apply nothing and draft
nothing: the main session puts each row to the user, one by one.

With nothing to propose, write no rows and say so in the reply.

## 5. Runs that predate the current format

Older runs may lack the per-judge table, the cluster table or the `**Brief:**` line. Work with what
exists:

- General judge names come from the judge file names (`J2-coupling.md` → `coupling`) and their
  header lines.
- Kind, model and tokens come from the judge files' front matter or header lines and from whatever spend table the run's
  documents carry.
- Judges per cluster come from the aggregate's judge lines, or from the judge files themselves.

Write "not recorded" for anything missing. Never infer or invent a value, including a model you
believe was the default at the time.

## Your reply

Before reporting `outcome.md` as written, confirm the file exists at the expected path (in
PowerShell, `Test-Path <run folder>\outcome.md`). If the write was blocked or the file is absent, say
so in the reply and do not claim the file was written.

Reply with one line: the run folder, `settled`, `pending` or `abandoned`, and the counts of fixed,
not fixed and unclear clusters (none for `pending` or `abandoned`). If the pass could not complete,
say why in one sentence and leave `outcome.md` unwritten.

For a settled run, end the reply with the **Learning table**: one row per new `remedies.md` row,
sorted by cost per future run, for the main session to put to the user one by one.

```markdown
| #   | Source         | Kind                   | Proposal                                                          | Cost per future run | Effectiveness                |
| --- | -------------- | ---------------------- | ----------------------------------------------------------------- | ------------------- | ---------------------------- |
| L03 | escaped defect | `blind-spots.md` entry | Check callers outside the diff when a hook's return type changes. | one check per run   | changes to shared hooks only |
```

With no new rows, write "Learning: nothing to propose" instead.
