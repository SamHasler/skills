# Writing the review — synthesis for a message-only round

<!-- toc: none -->

Read by the synthesis subagent that the panel subagent starts in step 5 ([`panel.md`](panel.md)),
in place of [`synthesis.md`](synthesis.md), when every judge in the round is in the `message` group
and the documents chosen are `S1` (`meta-review.md`) and `S2` (`aggregate-by-priority.md`) only. It
holds what such a round needs. It writes the same two files, in the same form, as `synthesis.md`
does: later steps and scripts (`handover-table.mjs`, `score-judges.mjs`, outcome labelling, triage)
read them without knowing which file the method came from. Where this file says nothing, the form
in `synthesis.md` applies; read that file instead when a round does not fit this one.

## What you were handed

- the `**Meta-review:**` version line, the run name and the run folder;
- every judge file in the folder, each judge's general name, kind, group and requested tier, its
  status (`ok`, `rerun`, `failed` or `killed`) and transcript check (`clean`, `breach`,
  `side_effect` or `unverified`);
- the decisions made before synthesis, each with who made it, judge scoring's additions and panel
  changes included, and the panel changes as entries for `panel_changes`;
- in a round after the first, the Reviewed as block and the paths of the earlier rounds' `triage.md`
  files;
- the token count of every agent the run dispatched (you cannot see agent-completion metadata);
- whether `blind-spots.md` and `settled.md` exist, and where;
- the grouping (by priority), the synthesis model with its tier, and whether the run was automatic
  and what invoked it;
- each judge's side effects, failed reads and failed writes, and every judge re-run after a breach;
- the values for the front matter: the ticket, slug, SHA and round, the time the panel started, the
  panel, the pinned SHA, the fixed point and the `--stat` line.

If anything on that list is missing, say so in your reply rather than guessing.

## Verify, then cluster and number

Check a claim before you credit it: open the file or the diff line a comment cites. A comment about
the commit message is checked against the diff it describes. Whether the commit is stale or
superseded was settled before this round and is not yours to re-check.

Group every judge's comments into distinct issues, and number the clusters `C01`, `C02`, … in the
order the documents present them: issues first, then commit-message clusters, suggestions,
questions and notes, nitpicks, praise. One cluster is one issue, however many judges raised it. A
comment about the message goes in a cluster whose File:line is `commit message`.

- **Prefix:** give every cluster a conventional-comment prefix (`issue`, `suggestion`, `question`,
  `note`, `nitpick`, `praise`), keeping the judge's own label beside it, for example `issue` (J2:
  high). Write the mapping from the judges' labels once, as the Prefix mapping row of the Decisions
  table.
- **Disagreement:** two judges asserting incompatible things about the same text flag the cluster
  with **`J1 and J2 disagree`**, in bold, directly under its heading in every document. When one side
  cites a rule the repository writes down, open the rule: if it covers the text, it settles the
  disagreement; keep the flag, add the rule's path and line beneath it, and treat the cluster as
  resolved in its favour.
- **Drop, and do not cluster:** any comment on the `Co-Authored-By` trailer (name the judge in
  `meta-review.md`), and any comment matching an entry in `settled.md` (name the judge and the entry).
  A comment that only resembles an entry is kept. Drop too any finding that concludes "no action",
  unless it records a defect (name the judge); praise is not affected.
- **Hold what an earlier round passed.** When a cluster matches a row in an earlier round's
  `triage.md` whose disposition is "passed", mark it 🙈 with the status "passed in round N", link that
  row's comment in the earlier round's aggregate (for example
  `[round 1's C04](../<run folder>/aggregate-by-priority.md#C04)`), repeat the reason in a few words,
  and still record which judges raised it.
- **Before holding a comment because it would reverse a fix made after an earlier round**, check
  whether it offers an alternative that keeps that fix. If it does, recommend the alternative (🙋‍♂️):
  write it as the comment's proposed change, and name the fix it keeps.

## What both documents share

- **Title** every document `# <Document> — <RUN_NAME>`.
- **Link every name of another document** (a judge file, the other summary document, `settled.md`,
  `blind-spots.md`, a skill's `SKILL.md`) with the backticked name as the link text and a path
  relative to the document, forward slashes. A name whose file you cannot locate stays plain text.
- **Pad `C` numbers** to two digits everywhere. `J` numbers stay unpadded.

## `meta-review.md`

Start with YAML front matter above the title, every string double-quoted, `null` for what is not
known yet: your own tokens, any judge's `pending` tokens, the totals that depend on them, and
`completed`. The panel fills those in afterwards. The fields, types and null rules are in
[`run-files.md`](run-files.md). Do not write `reviewed.dependencies`, `reviewed.gates`, or the
`**Dependencies:**` and `**Gates:**` body lines: the panel's `write-front-matter.mjs` writes them
after you.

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
  round: 2
  folder: "meta-review-PROJ-123-mr2-b-abc1234def-2"
mode: "auto"
invoked_by: "skill:auto-meta-review"
started: "2026-11-04T09:12:00Z"
completed: null
reviewed:
  synthetic: true
  sha: "9f8e7d6c5b"
  tree: "<tree of the pinned commit>"
  fixed_point: "1234567abc"
  head: "abc1234def"
  diff:
    files: 4
    insertions: 120
    deletions: 30
panel: "message"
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
    name: "review-commit-message"
    kind: "plain skill"
    group: "message"
    model: "claude-sonnet-5"
    tier: "standard"
    tokens: 90000
    status: "ok"
    transcript: "clean"
    comments: 1
synthesis:
  model: "claude-sonnet-5"
  tier: "standard"
  tokens: null
support: []
tokens:
  judges: 90000
  synthesis: null
  support: 0
  total: null
comments:
  total: 1
  by_priority:
    issue: 0
    suggestion: 1
    question: 0
    nitpick: 0
    praise: 0
  recommended: 1
  passed: 0
  passed_in_earlier_round: 0
documents:
  - "aggregate-by-priority.md"
  - "meta-review.md"
---
```

- `panel_changes` is the `panelChanges` entries the brief gives, one item each with every field but
  `line` (`figure` and `threshold` stay the two-place strings the entry has, or `null`), and `[]`
  when the brief gives none or the run is manual.
- `invoked_by` is `user`, `instruction` or `skill:<name>`. `reviewed.tree` comes from the Reviewed as
  block in a later round and from `git rev-parse <sha>^{tree}` in a first round.
- `judges[]` has one item per J number, re-runs and killed attempts included. `comments` counts the
  clusters in which that judge's cell holds `★`, `✓` or `~`.
- `comments.by_priority` counts every cluster by its prefix, `note` under `question`.
- `support` lists support agents, such as one that fetched a ticket for a judge. It is `[]` with none:
  no row records judge scoring. The main session adds the `panel`, `search` and `recorder` entries
  later; write none of them.

Below the front matter, in this order:

1. the title, `# Meta-review — <RUN_NAME>`
2. the synthesis model line and the Mode line, in exactly this form (the exact ID is the one your own
   system information states, or "not reported"; name and tier come from the brief):

   ```markdown
   **Synthesis model:** Sonnet 5 (`claude-sonnet-5`) [standard]

   **Mode:** auto · **Invoked by:** skill `auto-meta-review`
   ```

   A manual run is always invoked by the user.

3. the brief's `**Meta-review:**` line as given, or `**Meta-review:** not recorded` with a note in
   your reply
4. in a round after the first, the Reviewed as block, unchanged
5. the legend: `★` best write-up where more than one judge found it · `✓` found · `~` in passing,
   inside another finding · `·` not found
6. the **Decisions** table, then the cluster table, three sections, **Documents produced** and
   **Total spend, by model**

**Decisions.** One row each, in this order, with who decided (`user`, `main session (<model>
<version>)`, `judge scoring`, `synthesis`; "not recorded" if the brief does not say): the run name;
the panel; the panel additions, when judge scoring added any; one row for each panel change the
brief gives (the line the scoring script wrote, word for word, decided by `judge scoring`; "reused
from round <N>" after it in a later round); each judge's model and tier; the
synthesis model; the documents and grouping; each settled decision passed to the judges; your prefix
mapping.

| Decision        | What                                                   | Decided by              |
| --------------- | ------------------------------------------------------ | ----------------------- |
| Run name        | `PROJ-123 — MR2 B — abc1234def`, as proposed           | main session (Opus 5.5) |
| Panel           | message group: `review-commit-message`                 | main session (Opus 5.5) |
| J1 model        | Sonnet [standard]                                      | main session (Opus 5.5) |
| Synthesis model | Sonnet [standard]                                      | main session (Opus 5.5) |
| Documents       | `S1`, `S2` by priority                                 | main session (Opus 5.5) |
| Prefix mapping  | high → `issue`, medium → `suggestion`, low → `nitpick` | synthesis               |

Compare each judge's reported model ID with the name and tier requested; flag a difference under the
table, naming the judge. Note there, against the judge, each side effect, failed read and failed
write the brief reports, and every judge re-run after a breach. A failed write means the judge's file
may be missing or incomplete: say so.

**Cluster table.** Cost rows first, then one row per distinct cluster. The format is fixed because
other passes parse it. Each judge column is headed ``[J<n> `<general name>`](J<n>-<REVIEW_NAME>.md)``,
without any run suffix. The `C` cell is `C<n>`. The File:line cell is `commit message` for message
feedback, `path:line` or `path:start-end` in backticks for a comment about a file, or `—`. Put the
nitpick clusters under a `*Nitpicks*` heading row; each keeps its own row. The figures are invented.

```markdown
|                      | C   | File:line        | [J1 `review-commit-message`](J1-review-commit-message.md) | [J2 `commit-message`](J2-commit-message.md) |
| -------------------- | --- | ---------------- | :-------------------------------------------------------: | :-----------------------------------------: |
| **Tokens**           |     |                  |                          90,000                           |                   60,000                    |
| **Words** (`wc -w`)  |     |                  |                            900                            |                     700                     |
| **Issues raised**    |     |                  |                             3                             |                      2                      |
| **Tokens per issue** |     |                  |                          30,000                           |                   30,000                    |
| _Commit message_     |     |                  |                                                           |                                             |
| <short issue name>   | C01 | `commit message` |                             ★                             |                      ✓                      |
```

`Words` is `wc -w` on the judge's file. A judge that raised a cluster has `★`, `✓` or `~` in its cell,
and `·` otherwise. Under the table, three sections: **Where the combined review came from** (issues
per judge, overlap, and a verdict per judge on what would have been lost without it);
**What each judge uniquely added** (only where a judge found what the others missed, with the
mechanism); **What all of them missed**. Name every disagreement you flagged, with its cluster.

**Documents produced.** One row for each of the two files, with its size estimated as characters ÷ 4:

```markdown
| Document                                               | Tokens (est., chars ÷ 4) |
| ------------------------------------------------------ | -----------------------: |
| [`aggregate-by-priority.md`](aggregate-by-priority.md) |                    1,800 |
| [`meta-review.md`](meta-review.md)                     |                    1,400 |
```

**Total spend, by model.** Real spend, one row per agent the run dispatched, from the counts in the
brief: Judge rows (re-runs and killed attempts included, "not reported" where a kill left no
figure), Support rows (each naming the judge it served, as `ticket fetch for J1 (serves J1)`), and
one Synthesis row with `pending` tokens, which the panel fills in. Models in the recorded form:
name, ID in backticks, tier in brackets. **Agent** for a judge is exactly ``J<n> `<general name>`
``, optionally followed by `(killed)` or `(re-run of J<n>)`. **Kind** is the judge's kind and
**Brief version** the content of the judge file's `**Brief:**` line, or "not recorded"; Support and
Synthesis rows have `—` in both. Then a Subtotal row per model used and a Combined row. Under the
total write "not counted: the main session, the triage verifiers, the outcome-labelling agents".
Write no row for the panel, search or recorder subagents: the main session adds them after the panel
returns, with `scripts/add-support.mjs`, and the subtotals and total then include them. Outcome
labelling reads this as the per-judge table.

| Role         | Agent                      | Kind        | Brief version                                     | Model                                   |               Tokens |
| ------------ | -------------------------- | ----------- | ------------------------------------------------- | --------------------------------------- | -------------------: |
| Judge        | J1 `review-commit-message` | plain skill | `skills/review-commit-message/SKILL.md @ 9be41d0` | Sonnet 5 (`claude-sonnet-5`) [standard] |               90,000 |
| Synthesis    | synthesis                  | —           | —                                                 | Sonnet 5 (`claude-sonnet-5`) [standard] |              pending |
| **Subtotal** |                            |             |                                                   | Sonnet 5 (`claude-sonnet-5`) [standard] |     90,000 + pending |
| **Combined** |                            |             |                                                   |                                         | **90,000 + pending** |

not counted: the main session, the triage verifiers, the outcome-labelling agents

## `aggregate-by-priority.md`

Reworded and merged from every judge into something concise, and each section is written to be
posted verbatim as a comment on the code review. Strip what only a judge's own format demanded: a
"no violations" line, a summary paragraph, a "what I checked" list. The test is whether a person
who had noticed this in the message would write the sentence.

**Order:** `issue`, then commit-message clusters, `suggestion`, `question` and `note`, `nitpick`,
`praise`. Use the `C` numbers from clustering.

**Each cluster** has, in this order: a fixed anchor line `<a id="C05"></a>`, a blank line, the
heading `### 🙋‍♂️ C05 — <short title>` (🙋‍♂️ recommended for posting, 🙈 passed), the disagreement flag
if any, the judges on their own line, then the comment text.

- **Judges line:** each judge as a link to where it wrote about this cluster in its own file (the
  anchor of its heading, derived by GitHub's slug rules, never hand-written; the file alone when the
  file has no distinct headings). `★` marks the best write-up, `~` a passing mention; a bare J number
  means it found the issue normally. Record a judge even when none of its wording survived.
- **`issue` clusters, and any marked `(blocking)`,** are written as **Problem** / **Impact** /
  **Fix**, one line each. A `suggestion` that seems to need an Impact line has the wrong prefix. With
  no proposed fix write "**Fix**: not clear — needs investigation"; never invent one. With a
  disagreement, Fix states both positions.
- **`<a id>` anchors** must exist for every heading; the panel adds a missing one afterwards.

```markdown
<a id="C05"></a>

### 🙋‍♂️ C05 — the subject line names a different change from the body

- [J1](J1-review-commit-message.md#subject-and-body-disagree)★ [J2](J2-commit-message.md)~

**Problem**: The subject says "Rename the helper" and the body describes a behaviour change.
**Impact**: A reader of the log reads the wrong summary.
**Fix**: Describe the behaviour change in the subject.
```

End with a **recommendation on which comments to post**, and the reasoning. Hold a comment (🙈) when:
a larger comment asks for a rewrite that removes the text a smaller one is about; the text is outside
the diff; the point is already recorded in the ticket or notes and the author decided it; it
contradicts a decision the author documented; it belongs to another team; the commit message already
answers it; or it is one half of an unresolved disagreement. A disagreement settled by a written rule
is resolved in favour of the rule.

A commit-message comment inside a rewrite is the exception to the first of those reasons: when another
recommended comment already rewrites a paragraph of the message, recommend a comment on that paragraph
too, even a minor one, so that one rewrite takes in both.

Write that a decision was "agreed", or that code or text is "deliberate", only when one of your inputs
names a written source for it, such as the ticket, the working notes, the commit message, a written
rule or an earlier round's `triage.md`, and name that source beside the word. Otherwise write "no
source". The rule covers hold reasons, statuses and comment text.

A nitpick is recommended, not passed, when its fix touches one line or one repeated expression and
changes no behaviour: commit-message wording, a redundant phrase, a typo. Other nitpicks are passed
unless a reason above recommends them. The author having approved a draft is not a reason to hold a
comment on it.

## Your reply

Reply to the panel subagent with exactly this, in this order, and write it to no file. The main
session saves it as `report.md` and posts it close to verbatim.

1. **Comments:** one table of every `C` number in three columns. 🙋‍♂️ after the number marks a comment
   recommended for posting, 🙈 a comment passed, praise included. The short fields are stacked over
   the long ones with `<br><br>`. `Status` says what verification found: verified, answered, false,
   pre-existing, settled, passed in round N, or what acting on it would change. Every praise cluster
   goes in one row at the end, as a range.

   ```markdown
   | Comment<br>Judges    | Where<br>Comment                                             | Status                 |
   | -------------------- | ------------------------------------------------------------ | ---------------------- |
   | C01 🙋‍♂️<br><br>J1★ J2 | `commit message`<br><br>The subject names a different change | Verified; changes text |
   | C02 - C03 🙈         | Praise                                                       | —                      |
   ```

2. **Meta-review:** the key findings only: cost per judge, overlap, what each judge uniquely earned,
   with a link to every judge file.
3. **Aggregate:** a heading `## 📣 Aggregate — <n> comments, recommending <m> be posted`, then a table
   with one row per prefix, its count and its comment numbers, recommended numbers blue and bold
   (`<span style="color: blue">**C01**</span>`) and passed numbers followed by 🙈, then one line per
   comment naming its judges (`- C01 — J1★ J2`), with the reason for each held comment.
4. Which judge you would keep if you could only run one, and why, and any disagreement you flagged.
