# Writing the review — the synthesis step

<!-- toc: none -->

Read by the synthesis subagent that the panel subagent starts in step 5 ([`panel.md`](panel.md)), once
every judge is back — **not** by the panel subagent or the main session. Neither sees this file's
contents unless it opens it directly; that separation is the point of having split it out.

## What you were handed

The brief you were given should carry: the `**Meta-review:**` version line, the run name (`<TICKET> — <SLUG> — <SHA>`, for example
`PROJ-123 — MR2 B — abc1234def`; `<TICKET> — <SHA>` when the run has no slug; or `<SLUG> — <SHA>` with
no ticket; in auto mode each form ends with a space and `— round <N>`, for example
`PROJ-123 — MR2 B — abc1234def — round 1`), the run's folder
(`<artefact root>/…/meta-review-<TICKET>-<slug>-<SHA>-<N>/`, the run name made safe for a path), every
judge file in it, the decisions made before synthesis with who made each (panel changes among them),
the panel changes as entries for `panel_changes`, in a round after the first
the Reviewed as block of the synthetic squash commit the judges reviewed, the paths of the earlier
rounds' `triage.md` files, the token count of every
agent the
run dispatched — judges, re-runs, killed attempts and support agents (you cannot see agent-completion
metadata yourself — only the main thread can, so it has to pass it), whether `blind-spots.md` and
`settled.md` exist and where, which documents were chosen (from `SKILL.md` step 3), whether the run
was automatic and what invoked it, the synthesis model, and the
grouping — by priority, or by file and line. The brief also gives each judge's general name, kind
and requested tier, its status and transcript check, the judge each support agent served, and the
values for the front matter of `meta-review.md` (the ticket, slug, SHA and round, the time the panel
started, the panel, the pinned SHA, fixed point and `--stat` line); the brief version is in each judge
file's `**Brief:**` line. If anything on that list is missing from your brief, say so in your reply
rather than guessing.

## Verify before you credit

A judge can produce a true observation with a false conclusion, and it reads exactly like a correct
finding. Before acting on a finding or scoring it in `meta-review.md`, check the claim yourself — open
the file, run the grep, read the line it cites. One run recorded "every E2E spec uses value X —
unaffected". The observation was true and the conclusion wrong: the change broke how each spec reaches
the field, not which value it picks.

Verify at minimum: anything a document is about to recommend changing code for, and anything you are
about to credit as a judge's unique win.

**Verifying disputed claims never extends to whether the commit itself is stale or
superseded.** That question is resolved exactly once, by whoever prepared the run
(`SKILL.md` step 1), before synthesis is even spawned. If a judge raises it anyway, don't
re-check it yourself — just note whatever the orchestrator already established.

## Cluster and number first

**Before writing anything**, group every judge's comments into distinct issues and number the
clusters `C01`, `C02`, … in the order the documents will present them, so the numbers themselves run in
priority order. Do this once, for every document you are about to write — it is what keeps the
numbering identical across `everything`, `aggregate`, `adjudication` and `index`. Numbering while
writing produces a gap the moment one document merges two clusters that another kept separate.

**Give every cluster a conventional-comment prefix while clustering.** Judges label their findings in
their own terms, so translate each judge's labels with a short written mapping, and write that
mapping out once in `meta-review.md`. For example:

- a severity scale such as high / medium / low → `issue` / `suggestion` / `nitpick`
- a hard standards violation → `issue`; a soft one → `suggestion`
- a Blind spots finding → `issue`

Wherever the prefix appears, keep the judge's own label beside it — `issue` (J2: high) — so the
translation is visible.

**Flag outright disagreement while clustering, not while writing.** Two judges landing on the same
cluster is normal, not a disagreement — one may simply have said less than the other. A disagreement
is two judges asserting incompatible things about the same code: one clears what another flags, or
two recommend opposite fixes. When that happens, note it against the cluster so every document that
touches it carries the same flag: **`J1 and J2 disagree`**, bold, directly under the cluster heading,
before anything else. Naming both positions is enough — resolving which judge is right is the
reader's job, not this step's.

**The exception is a written rule.** When one side cites a rule the repository writes down — its
`CLAUDE.md`, a document under `docs/`, a lint config — open the rule and read it. If the rule covers the
code in question, it settles the disagreement: keep the flag, add the rule's path and line beneath it,
and treat the cluster as resolved in favour of the rule. A judge praising code is not a position that
outweighs a written rule the code breaks.

## Write the documents you were asked for

Write only the documents your brief names. If `meta-review.md` was deselected, append its cluster
table, its "Documents produced" table and its "Total spend, by model" table to the end of whichever
other document you write: outcome labelling reads the cluster and spend tables from there.

**Title every document with the run name**: its first line is `# <Document> — <RUN_NAME>`, for
example `# Aggregate by priority — PROJ-123 — MR2 B — abc1234def`. One ticket is often several
commits and merge requests, so the ticket and SHA alone do not say which piece of work a document
is about. Use the run name exactly as the brief gives it, including any `— round <N>` suffix.

**Every name of another document is a link**, in every document you write: the other summary
documents, judge files, `outcome.md`, `blind-spots.md`, `settled.md`, a judge's brief or a skill's `SKILL.md`. The
link text stays the backticked name; the href is relative to the document the link is in, with
forward slashes, so a file in the same run folder is just its name:
``[`aggregate-by-priority.md`](aggregate-by-priority.md)``. Give a file outside the run folder a
relative path from the run folder, and check it resolves; a name whose file you cannot locate stays
plain backticked text. Repository `file:line` cells are code, not documents, and are not linked.

### `meta-review.md` — which judge found problems worth the tokens it used

**Start the file with YAML front matter**, above the title, holding the values the body states as
typed values. Field types, the allowed values and the null rules are in [`run-files.md`](run-files.md);
every string is double-quoted. Fill it in from your brief and from what you write below, and write
`null` for what is not known yet: your own tokens, any judge's `pending` tokens, the totals that
depend on them, and `completed`. The panel fills those in afterwards, in the front matter and the
spend table together. If `S1` was deselected, write no front matter: it belongs to `meta-review.md`
only. Do not write `reviewed.dependencies`, `reviewed.gates`, or the `**Dependencies:**` and
`**Gates:**` body lines: the panel's `write-front-matter.mjs` writes them after you.

```markdown
---
schema: "meta-review/1"
meta_review:
  version: "0.1.0"
  commit: "abc1234"
  uncommitted: true
run:
  ticket: "PROJ-123"
  slug: "mr2-b"
  sha: "abc1234def"
  round: 1
  folder: "meta-review-PROJ-123-mr2-b-abc1234def-1"
mode: "auto"
invoked_by: "skill:auto-meta-review"
started: "2026-11-04T09:12:00Z"
completed: null
reviewed:
  synthetic: false
  sha: "abc1234def"
  tree: "<git rev-parse abc1234def^{tree}>"
  fixed_point: "1234567abc"
  head: "abc1234def"
  diff:
    files: 4
    insertions: 120
    deletions: 30
panel: "quick"
panel_changes:
  - judge: "mr-review"
    position: "later-code"
    change: "dropped"
    rule: "removal"
    figure: "0.31"
    threshold: "0.48"
    runs: 32
judges:
  - j: 1
    name: "code-review"
    kind: "built-in"
    group: "code"
    model: "claude-opus-5"
    tier: "strong"
    tokens: 160000
    status: "ok"
    transcript: "clean"
    comments: 1
synthesis:
  model: "claude-opus-5"
  tier: "strong"
  tokens: null
support: []
tokens:
  judges: 160000
  synthesis: null
  support: 0
  total: null
comments:
  total: 2
  by_priority:
    issue: 1
    suggestion: 1
    question: 0
    nitpick: 0
    praise: 0
  recommended: 2
  passed: 0
  passed_in_earlier_round: 0
documents:
  - "aggregate-by-priority.md"
  - "meta-review.md"
---
```

- `invoked_by` is `user`, `instruction` (a standing instruction) or `skill:<name>`; a manual run is
  always `user`.
- `panel_changes` is the `panelChanges` entries the brief gives, one item each with every field but
  `line` (`figure` and `threshold` stay the two-place strings the entry has, or `null`), and `[]`
  when the brief gives none or the run is manual. Write the list even in a run whose scoring changed
  nothing.
- `reviewed.tree` comes from the Reviewed as block in a later round, and from
  `git rev-parse <sha>^{tree}` in the worktree in a first round. Re-review rounds compare it to
  decide whether code judges must run again.
- `judges[]` has one item per J number, re-runs and killed attempts included, with the status and
  transcript check from your brief. `comments` counts the clusters in which that judge's cell holds
  `★`, `✓` or `~`.
- `comments.by_priority` counts every cluster by its prefix, commit-message clusters included;
  `question` counts `note` too.

Under the title, give the model this synthesis run used, as its own line before the legend and
table: `**Synthesis model:** <name> (`<exact model ID>`) [<tier asked for>]`. The name and tier come
from the main thread's brief. The exact ID is the one your own system information states; if you
cannot state it, write "not reported". Every judge's model is already recorded, in its own file's
header lines and as a model row below; without this line the synthesis subagent's own model is the
one cost never written down anywhere, and a later re-run of synthesis at a different model has
nothing to compare itself against.

Directly under it, record how the run was started, in exactly this form:

```markdown
**Mode:** <manual | auto> · **Invoked by:** <user | standing instruction | skill `<name>`>
```

A manual run is always invoked by the user. Auto mode chooses its own panel, so a reader comparing
runs needs to know which panels nobody confirmed.

Directly under the Mode line, write the brief's `**Meta-review:**` line as it was given, for example
`**Meta-review:** 0.1.0 (abc1234, uncommitted changes)`. It records which version of the skill made
the run, so a reader comparing runs knows whether the method changed between them. Write
`**Meta-review:** not recorded` if the brief lacks it, and say so in your reply.

In a round after the first, put the brief's **Reviewed as** block next, unchanged: the judges
reviewed a synthetic squash commit, and the block says what it was built from and how to rebuild it.

Then a **Decisions** section: every decision that shaped the run, what was decided, and who decided
it, from the brief, plus your own. Who is one of `user`, `main session (<model> <version>)`,
`judge scoring` and `synthesis`; the brief gives the main session's model. Rows, in this order: the
run name; the panel; the panel additions, when judge scoring added any; one row for each panel
change the brief gives (the line the scoring script wrote, word for word, decided by
`judge scoring`; "reused from round <N>" after it in a later round); each judge's model and tier,
one row per
judge; the synthesis model; the documents and grouping; each settled decision passed to the judges;
and your own prefix mapping (below). A decision the brief gives without who made it is written
"not recorded" in that column.

```markdown
## Decisions

| Decision                | What                                                               | Decided by              |
| ----------------------- | ------------------------------------------------------------------ | ----------------------- |
| Run name                | `PROJ-123 — MR2 B — abc1234def`, as proposed                       | main session (Opus 5.5) |
| Panel                   | quick: `code-review`, `cohesion`, `complexity`, `blind-spots`      | main session (Opus 5.5) |
| Panel additions         | `coupling`, ranked by run history                                  | judge scoring           |
| Panel change            | mr-review dropped from later code rounds: 0.31 weighted sole fixes per 100k (cautious estimate) over 32 runs, threshold 0.48, half the position's median | judge scoring           |
| J1 `code-review` model  | Haiku [light]                                                      | user                    |
| Synthesis model         | Sonnet [standard]                                                  | user                    |
| Documents               | `S1`, `S2` by priority                                             | user                    |
| Settled decision passed | The ticket defers the empty state to a later ticket: notes, item 3 | main session (Opus 5.5) |
| Prefix mapping          | high → `issue`, medium → `suggestion`, low → `nitpick`             | synthesis               |
```

Compare each judge's reported model ID with the name and tier the brief says was requested. If they
differ, flag the difference in `meta-review.md`, under the table, naming the judge.

Also note under the table, against the judge, each side effect, failed read and failed write the
brief reports from the transcript check, and every judge re-run after a breach. A failed write means
the judge's file may be missing or incomplete: say so, so a thin result is not read as a clean one.

Cost rows first (tokens, from what the main thread handed you), then one row per **distinct**
cluster — the union across judges, not each judge's list concatenated. Every cluster keeps its own
row, with its `C` number and file:line, because outcome labelling reads them from here. Put the
nitpick clusters under a `*Nitpicks*` heading row to keep the table scannable; each nitpick cluster
still has its own row below that heading, with its `C` number and file:line. Columns are J numbers.

The figures in this example and in the spend table below are invented.

```markdown
# Meta-review — PROJ-123 — MR2 B — abc1234def

**Synthesis model:** Opus 5 (`claude-opus-5`) [strong]

**Mode:** auto · **Invoked by:** skill `auto-meta-review`

**Meta-review:** 0.1.0 (abc1234def, uncommitted changes)

`★` best write-up where more than one judge found it · `✓` found · `~` in passing, inside another
finding · `·` not found

|                      | C   | File:line        | [J1 `code-review`](J1-code-review.md) | [J2 `house-review`](J2-house-review.md) | [J3 `review-commit-message`](J3-review-commit-message.md) |
| -------------------- | --- | ---------------- | :-----------------------------------: | :-------------------------------------: | :-------------------------------------------------------: |
| **Tokens**           |     |                  |                160,000                |                 120,000                 |                          100,000                          |
| **Words** (`wc -w`)  |     |                  |                 1,800                 |                  1,300                  |                           1,900                           |
| **Issues raised**    |     |                  |                   8                   |                   10                    |                             5                             |
| **Tokens per issue** |     |                  |                20,000                 |                 12,000                  |                          20,000                           |
| _Code_               |     |                  |                                       |                                         |                                                           |
| <short issue name>   | C01 | `src/a.ts:42`    |                   ★                   |                    ✓                    |                             ·                             |
| _Commit message_     |     |                  |                                       |                                         |                                                           |
| <short issue name>   | C02 | `commit message` |                   ·                   |                    ·                    |                             ✓                             |
```

**The format is fixed, because other passes parse it.** Each judge column is headed
``[J<n> `<general name>`](J<n>-<REVIEW_NAME>.md)`` — the name without any run suffix, linked to that
judge's file. A judge raised a cluster when its cell holds
`★`, `✓` or `~`, and did not when it holds `·`. The `C` cell is `C<n>`. The file:line cell is
`path:line` or `path:start-end`, relative to the repo root and in backticks, taken from the judges'
own citations; write `—` for a cluster that maps to no single place, and `commit message` for
commit-message feedback.

**Do not rank a word-capped judge on tokens per issue.** `mattpocock-skills:code-review` caps each
axis at 400 words and spends its budget on two independent agents, so the ratio flatters the others.
Say so in the legend.

Under the table, three sections:

1. **Where the combined review came from** — issues per judge, how much overlapped, and a verdict per
   judge: what would have been lost by not running it. Answer the redundancy question outright.
2. **What each judge uniquely added** — only where a judge found something the others missed, with
   the mechanism. "It reads the repo's written standards" is a reusable fact; "it found a good bug" is
   not.
3. **What all of them missed** — feed this into blind spots, below.

Name every disagreement you flagged here too, with which cluster it sits against.

### Documents produced

A token count for every document actually written this run — not generation cost, which
isn't separable when one subagent call produces several files, but the size of the
finished document, estimated the same reproducible way `Words` above is (characters ÷ 4,
labelled clearly as an estimate). List only documents actually written this run (per step
3's choice).

```markdown
| Document                                               | Tokens (est., chars ÷ 4) |
| ------------------------------------------------------ | -----------------------: |
| [`aggregate-by-priority.md`](aggregate-by-priority.md) |                    4,820 |
| [`meta-review.md`](meta-review.md)                     |                    2,150 |
```

### Total spend, by model

Real spend, not an estimate. Itemise every agent the run dispatched, one row each, from the
counts in your brief, grouped by role:

- **Judges** — every judge, including re-runs, and killed attempts with their reported tokens,
  or "not reported" where the kill left no figure.
- **Support** — any other agent dispatched for the run, such as one that fetched the ticket for
  a judge. Each row names the judge it served by J number, as in the example below, because the
  judge scoring adds a support agent's tokens to that judge. A support agent that serves the whole
  run (panel, search, recorder) serves no judge, and the main session adds its row after you return.
- **Synthesis** — this subagent. You cannot see your own token count, so write `pending` in
  its row; the main thread fills it in after you return.

Give each row its model in the recorded form (name, ID in backticks, tier in brackets): a judge's is
in its own file's header lines, and the synthesis model is the line above. Then subtotal by model,
listing only models used this run, and give the combined total. Judges and synthesis may run at
different models by design, and a single combined number would hide that. Under the total, write the
line "not counted: the main session, the triage verifiers, the outcome-labelling agents". Write no
row for the panel, search or recorder subagents: the main session adds them after the panel returns,
with `scripts/add-support.mjs`, and the subtotals and total then include them.

This table is also the per-judge table that outcome labelling reads. For every judge row, **Agent**
is exactly ``J<n> `<general name>` `` and may be followed by a parenthetical note such as `(killed)`
or `(re-run of J2)`. **Kind** is the judge's kind from the brief (plain skill, forked skill, slash
command, built-in or prompt). **Brief version** is the content of the judge file's `**Brief:**` line, or
"not recorded" when the line is absent. Support and synthesis rows have `—` in both columns.

| Role         | Agent                            | Kind        | Brief version                                    | Model                                   |                Tokens |
| ------------ | -------------------------------- | ----------- | ------------------------------------------------ | --------------------------------------- | --------------------: |
| Judge        | J1 `code-review`                 | built-in    | `briefs/code-review.md @ 3f2a9c1, claude 2.1.70` | Opus 5 (`claude-opus-5`) [strong]       |               160,000 |
| Judge        | J2 `house-review` (killed)       | plain skill | `skills/house-review/SKILL.md @ 9be41d0`         | Sonnet 5 (`claude-sonnet-5`) [standard] |          not reported |
| Judge        | J3 `house-review` (re-run of J2) | plain skill | `skills/house-review/SKILL.md @ 9be41d0`         | Sonnet 5 (`claude-sonnet-5`) [standard] |               120,000 |
| Support      | ticket fetch for J3 (serves J3)  | —           | —                                                | Haiku 5 (`claude-haiku-5`) [light]      |                 8,000 |
| Synthesis    | synthesis                        | —           | —                                                | Opus 5 (`claude-opus-5`) [strong]       |               pending |
| **Subtotal** |                                  |             |                                                  | Opus 5 (`claude-opus-5`) [strong]       |     160,000 + pending |
| **Subtotal** |                                  |             |                                                  | Sonnet 5 (`claude-sonnet-5`) [standard] |               120,000 |
| **Subtotal** |                                  |             |                                                  | Haiku 5 (`claude-haiku-5`) [light]      |                 8,000 |
| **Combined** |                                  |             |                                                  |                                         | **288,000 + pending** |

not counted: the main session, the triage verifiers, the outcome-labelling agents

### `everything-by-<grouping>.md` — every comment, unabridged

**Quote each judge verbatim, under its own heading.** Do not summarise, merge or reword — that is
`aggregate.md`'s job. Under each cluster, one block per judge that raised it:

```markdown
## Issues

### C01 — the regression assertion will fail

**J1 and J3 disagree**

**J1★ — code-review**

<J1's text, verbatim>

**J3~ — review-commit-message**

<J3's text, verbatim>
```

Reading a cluster then gives you everything said about that issue, in the judges' own words,
including where they disagree. Two things to fix while lifting the text — beyond these two, the text
is the judge's own, not summarised or reworded to match another judge's voice: a judge's internal
cross-reference ("see comment 7") points at its own numbering, so rewrite it to the `C` number it now
means; and the judge's own heading is redundant under the cluster heading, so drop it.

Report the compression: _"15 comments across 4 judges, combined to 9."_

### `aggregate-by-<grouping>.md` — what to actually address

The readable one. Reworded and merged from every judge into something concise without losing the
substance, and **each section is written to be posted verbatim as a comment on the code review**.

Within a by-priority arrangement the order is fixed:

1. `issue` — anything that changes what the code does, or should stop it merging
2. **commit message** — its own group, immediately after issues
3. `suggestion`
4. `question` and `note`
5. `nitpick`
6. `praise`

Commit-message comments sit second because they have the shortest window: the code review description may be generated from the message, so feedback on it has to land before the push. Buried below the
suggestions it arrives too late to act on.

**Strip every judge's mandated prose.** A skill's output carries scaffolding its format demanded, not
things the code needed: a "no hard violations" line because the brief asked for hard violations, a
`praise` item because the format expects one, a summary paragraph restating the findings above it, a
"what I checked and found clean" list, an axis heading. None of that belongs in a comment on a code
review — it is the judge talking about its own brief. Keep the observation, the location and the
fix; drop everything present only because a template asked for it.

The test: would this sentence exist if a person had noticed this in the code? If not, cut it.

**Write every `issue` comment, and any comment marked `(blocking)`, as Problem / Impact / Fix.** No
other comment takes this shape:

```markdown
**Problem**: [What's wrong]
**Impact**: [Why it matters]
**Fix**: [How to resolve]
```

- A `suggestion` that seems to need an Impact line probably has the wrong prefix. Change it to
  `issue` and say so.
- If no judge proposed a fix, write "**Fix**: not clear — needs investigation". Never invent a fix.
- If the cluster has a disagreement flag, Fix states both positions.

Use the `C` numbers from clustering, and put the judges on their own line directly under each heading,
before the comment text. A disagreement flag, if this cluster carries one, goes first.

**Write a fixed anchor on the line directly above every cluster heading**: `<a id="C05"></a>`, the
`C` number exactly as the heading writes it, upper case and zero-padded. `triage.md`, `remedies.md`
and `outcome.md` link to `aggregate-by-<grouping>.md#C05`; a heading's own slug changes whenever its
marker or wording does, and cannot be written by hand. The panel runs `scripts/link-comments.mjs
anchors` over the aggregate afterwards, which adds an anchor you left out, but write them all.

```markdown
<a id="C05"></a>

### C05 — two call sites now gate the same feature on different keys

**J4 and J5 disagree**

- [J5](J5-coupling.md#the-two-call-sites-diverge)★ [J4](J4-cohesion.md#shared-flag-removed)~

With the shared feature flag removed, the two call sites disagree about when the banner should show.
```

`★` the judge whose write-up was best, `~` found it only in passing inside another item. **A bare J
number means it found the issue normally** — there is no `✓`, because listing the judge already says
that. **Record a judge even when none of its wording survived into the comment**: that a finding was
reached independently is evidence about the judge, and this is the only place it gets recorded.

**Link each J number to where this finding lives in that judge's own file, not just to the file.**
The anchor in the example above takes the reader straight to J5's write-up of _this_ cluster, in a
file that may hold a dozen others. If a judge's file doesn't organise its findings under
distinct headings — some are flowing prose — link to the file itself instead; don't force a heading
onto a document that doesn't have one. **Never hand-write an anchor slug.** Derive it from the judge's
actual heading text using GitHub's slug rules (strip markup, lowercase, drop punctuation, spaces to
hyphens), or better: run the `markdown-lint` skill's checker over the finished document and let it
catch any anchor that doesn't resolve, rather than trusting a hand-computed guess.

End with a **recommendation on which comments to post**, and the reasoning. The recommendation may cover all of them.
More often it is not, and the reasons are worth naming because each is a judgement the reader would
otherwise have to redo:

- A larger comment asks for a rewrite that would delete or resolve the lines a smaller one is about —
  post the rewrite, hold the nits inside it. The commit message is the exception: when another
  recommended comment already rewrites a paragraph of it, recommend a comment on that paragraph too,
  even a minor one, so that one rewrite takes in both.
- The issue is in code the diff did not touch — a follow-up ticket, not a review comment. The two
  findings judges may raise on unchanged lines are not held for this reason: a line the change makes
  newly wrong, and a literal repeated beside lines the commit edits in the same file.
- The comment is already recorded in the ticket or the working notes, and the author has decided the point
  the comment raises.
- The comment contradicts a decision the author documented — raise it with them, do not re-litigate in a
  comment thread.
- The comment belongs to another team — QA's suites, a shared library — and the code review is the wrong channel.
- The question it asks is already answered in the commit message.
- The comment is one half of a flagged disagreement and nobody has resolved it yet — hold it and say so,
  rather than silently picking a side by choosing which judge's wording to post. A disagreement that
  a written rule settles (see "Flag outright disagreement" above) is resolved: recommend the side the
  rule supports, and cite the rule.

**Write that a decision was "agreed", or that code or text is "deliberate", only when one of your
inputs names a written source for it**, such as the ticket, the working notes, the commit message, a
written rule or an earlier round's `triage.md`, and name that source beside the word. Otherwise write
"no source". The rule covers hold reasons, statuses and comment text.

**A nitpick is recommended (🙋‍♂️), not passed, when its fix touches one line, or one expression
repeated in one place, and does not change behaviour.** The fix costs less than the thread about it.
The recurring cases:

- a non-null assertion (`!`) where the callee accepts an optional;
- removing a redundant alias, a duplicated expression or an unreachable branch;
- commit-message wording;
- renaming a type to a descriptive name, including a mechanical rename across files.

Other nitpicks are still passed unless one of the reasons above, or something else, justifies
recommending them.

**The author having approved the text is not a reason to hold a comment.** An approval of a draft —
its wording, a message, a commit message — says the author was content with it before this review,
not that they decided the point a judge has now raised. A comment on approved text is held only for
one of the reasons above; otherwise recommend it like any other, and let the author decide.

**Drop any comment on the commit message's `Co-Authored-By` trailer**: its presence, position,
casing or the model it names. Judges are told it is out of scope, because no such comment has been
correct: a judge cannot know which model wrote the code, and compares the trailer with its own model
instead. Do not cluster it, and say in `meta-review.md` which judge raised it anyway. A comment about
stray text elsewhere in the message, such as a leftover editor template, is still a comment.

**Drop any comment that matches an entry in `settled.md`**, when the brief gives that file. The entry
records a pattern the repository has decided not to act on, with its reason. Do not cluster the
comment. Say in `meta-review.md` which judge raised it and which entry it matched, naming the entry,
so a wrong match can be seen and the entry corrected. A comment that only resembles an entry, because
the reason does not apply to this code, is kept.

**Drop any finding that concludes "no action"**, unless it records a defect. Do not cluster it, and
say in `meta-review.md` which judge raised it. Praise is not affected.

**Hold a cluster that an earlier round passed.** In a round after the first, when a cluster matches a
row in an earlier round's `triage.md` whose disposition is "passed", mark it 🙈 with the status "passed in
round N". Link that row's comment in the earlier round's aggregate, for example
`[round 1's C04](../<run folder>/aggregate-by-priority.md#C04)`, and repeat the earlier reason in a few
words. Still record the cluster and which judges raised it, so judge scoring counts it. A comment that
only resembles the row is kept.

**Before holding a comment because it would reverse a fix made after an earlier round, check whether
it offers an alternative that keeps that fix.** If it does, recommend the alternative (🙋‍♂️): write it
as the comment's proposed change, and name the fix it keeps.

**Every cluster gets a marker and a space prepended to its heading: `🙋‍♂️` if recommended for posting, `🙈` if passed** — `### 🙋‍♂️ C05 — two call
sites now gate the same feature on different keys` — the skill's own convention for the two
dispositions, so the marker travels with the cluster wherever
it's read, not only in a summary table elsewhere. The C05 example above would carry 🙈 rather than 🙋‍♂️: an
unresolved disagreement is one of the reasons above to hold a comment back, so its heading carries 🙈
until that's resolved.

**Record in `aggregate.md` which comments were actually posted**, once they have been. The file is
then the record of what the review produced _and_ what was said, which is what a later reader needs.

**When a comment is actually posted** back to wherever this diff is under review (the code review
platform), attribute it against the specific file and line number the finding is about, wherever
that platform supports inline/line-level comments and a specific location can be identified for this
cluster — post it as an inline comment there rather than a generic top-level one. Fall back to a
general, top-level comment only when a finding doesn't map to one place (a cross-cutting issue,
commit-message feedback, praise with no single line) or the platform has no inline-comment mechanism.

To make this possible, carry the file:line each cluster is actually about — from the judges' own
citations, which already reference specific lines in their write-ups — forward into the aggregate
document itself (or at least into what you hand back in your reply), so whoever actually does the
posting has it available rather than needing to re-derive it from prose.

### `adjudication.md` — only the clusters judges disagreed on

Not split by grouping — disagreements are rare enough that one file holds all of them, and each entry
already carries its `C` number from whichever grouping the other documents used. One line per
cluster, naming both positions:

```markdown
### C05 — two call sites now gate the same feature on different keys

**J4 and J5 disagree** — J4 says the shared gate is intentional; J5 says it is the regression.
```

If nothing was flagged while clustering, do not write an empty file — say so in your reply instead:
"No disagreements this run."

### `index-by-<grouping>.md` — one line per cluster, no body

An index of everything raised, for scanning rather than reading. The heading _is_ the line — nothing
underneath it:

```markdown
### C05 — two call sites now gate the same feature on different keys

`suggestion` · J5★ J4~
```

A disagreement flag still applies here, placed directly under the heading, before the prefix and
judges line, exactly as in the other documents.

## Feed the blind spots back

`blind-spots.md` is the accumulated list of things a whole panel once missed. The panel's step 2 reads
it; you write it.

The most valuable thing you can add is the one nobody asked for. If CI, review, or production later
found something none of the judges did, work out **why the whole panel missed it** — the mechanism,
not the instance — and append an entry: _trigger → check → why_, with the ticket it came from as a
worked example. Every diff-reading judge shares the same structural weakness, that a change can break
a file the diff does not touch, so most entries will be some form of "look outside the diff, at X".

**When appending a new entry, fill in all three fields on its citation line**, in this shape:
`*From <RUN_NAME>, <YYYY-MM-DD>, <RUN_FOLDER>, discovered via <mechanism>: <sentence>*`

- **The date** — today, when you are writing the entry.
- **The specific run** whose panel is being cited as having missed it — its run folder name (`meta-review-<TICKET>-<slug>-<SHA>-<N>`, or the older `meta-review-<SHA>-<N>`).
  This is not necessarily the run you are synthesizing now: a blind spot is often only discovered well
  after the run that missed it has already finished, so name whichever run's panel actually missed it,
  even if that means looking back at an earlier folder rather than the current one.
- **The actual mechanism that surfaced it** — and it must be a **non-judge** mechanism: CI, a human
  reviewer after merge, a production incident, a later re-review of the same commit at a different SHA.
  Never write "a judge caught it" here — if a judge caught it, by definition it is not a blind spot.

If any of the three genuinely cannot be determined, write "not recorded" for that field rather than
guessing.

An entry earns its place only if it is mechanical enough to act on without rereading its ticket. If
the lesson cannot be written that way, it is an observation, not a check.

If `blind-spots.md` does not exist, do not create it speculatively — say so in your reply, and let the
first genuine miss start it.

## Your reply

Reply to the panel subagent with exactly this, in this order, and do not write it to a file. The
panel passes it back to the main session, which saves it as `report.md` in the run folder and posts
it to chat, close to verbatim, in `SKILL.md` step 6:

**Comments** — first, before anything about what was found, one table of every `C` number in three
columns. The short fields are stacked over the long ones with `<br><br>`, so the comment text gets the
width. 🙋‍♂️ after the number marks a comment recommended for posting (or, on the author's own unpushed
commit, for acting on); 🙈 marks every comment passed, including praise. `Status` says what verification found: verified, answered, false, pre-existing,
settled, passed in round N, or what acting on it would change. Every praise cluster goes in one row at the end, as a range:

```markdown
| Comment<br>Judges        | Where<br>Comment                                                                                                                       | Status                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| C05 🙋‍♂️<br><br>J6★ J4 J5~ | `ItemList.tsx:20-32`<br><br>Both `itemCount` and `pager.total` are in scope and always hold the same value. Read `pager.total` instead | Verified; changes code |
| C09 - C15 🙈             | Praise                                                                                                                                 | —                      |
```

Pad `C` numbers to two digits (`C05`) here and in every document, so session search finds them: the
Claude Desktop app's in-conversation search ignores queries shorter than three characters
([anthropics/claude-code#92634](https://github.com/anthropics/claude-code/issues/92634)), and a
comment can take several turns to discuss and resolve. `J` numbers stay unpadded; nobody searches
for a judge.

**Meta-review** — the key findings only: cost per judge, where they overlapped, and what each judge
uniquely earned. Link every judge file.

**Any of `everything` / `adjudication` / `index` you wrote** — the compression, in one line:
_"15 comments across 4 judges, combined to 9."_ Name the grouping used, and why, if it was not the
default.

**Aggregate** — how many `C` numbers, how many you recommend posting, and a table with one row per
severity or conventional-comment prefix, its count, and the comment numbers:

```markdown
## 📣 Aggregate — 9 comments, recommending 5 be posted

| Prefix       | Count | Comments                                                                           |
| ------------ | :---: | ---------------------------------------------------------------------------------- |
| `issue`      |   2   | <span style="color: blue">**C01**</span>, <span style="color: blue">**C02**</span> |
| `suggestion` |   3   | <span style="color: blue">**C03**</span>, C04 🙈, C05 🙈                           |
| `question`   |   1   | <span style="color: blue">**C06**</span>                                           |
| `nitpick`    |   2   | C07 🙈, C08 🙈                                                                     |
| `praise`     |   1   | <span style="color: blue">**C09**</span>                                           |

**🙋‍♂️ and blue mark the comments recommended for posting; 🙈 marks the comments passed** (the same markers prefix each one's own heading
in `aggregate.md`). Holding C04, C05, C07 and C08: C04 and C05 are inside the block C01 asks to be rewritten,
so the fix resolves them and posting both reads as noise. C07 and C08 are nitpicks on lines C03 would
delete.

- C01 — J1★ J2
- C02 — J2★
- C03 — J1★
- C09 — J1★
```

Close with which judge you would keep if you could only run one, and why — that is the question the
whole exercise exists to answer. Name any disagreement you flagged, and any blind-spot entry you
added — that is the part that makes the next run better rather than merely cheaper.
