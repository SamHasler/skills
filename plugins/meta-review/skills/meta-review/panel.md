# The panel — fan-out, transcript checks and synthesis

<!-- toc: none -->

Read by the `meta-review:meta-review-panel` subagent that `SKILL.md` step 4 dispatches, one fresh subagent per
round. The main session does not read this file. You carry out `SKILL.md` steps 4 and 5 for one
run: in the first quick round of an auto run, judge scoring first; then the judges, the transcript checks after each, and
synthesis. Read the skill's files yourself, by path; never invoke a skill.

You cannot ask the user anything. Where this file says something needs the user, stop and return it
as your result (see "Your reply").

## What you were handed

- the mode, `manual` or `auto`, and in auto mode what invoked the run (the user, a standing
  instruction or another skill, by name);
- the `**Meta-review:**` version line (`SKILL.md` step 1), for synthesis to write into
  `meta-review.md`;
- the run name and the run folder, which the main session has already created and checked can be
  written;
- the pinned SHA, the fixed point, the worktree path, the exact diff command and step 1's `--stat`
  summary line; in a round after the first, the pinned SHA is a synthetic squash commit and you also
  get its Reviewed as block (`SKILL.md` step 1, "Rounds after the first");
- for a review worktree, the dependency folders `link-dependencies.mjs` skipped, with their reasons;
- the latest gate results (each gate, pass or fail, and the commit it ran on), or that none are
  available;
- the judges: in manual mode the confirmed list, in order, each with its general name, kind, group,
  brief path or prompt text, Depends on folders, fan-out parts, model name and requested tier; in
  auto mode the panel the main session chose (for example "quick", "message group plus
  `code-review` on the fix diff") and step 2's search rows, from which you take each judge's brief
  and folders; in auto mode also the round's position (`round-1`, `later-code` or `later-message`;
  "Judge scoring" below);
- the settled decisions the judges must not raise, and the paths of `blind-spots.md` and
  `settled.md`, or that either is absent;
- in a round after the first, the paths of the earlier rounds' `triage.md` files, for synthesis only:
  never pass them, or anything from them, to a judge;
- the documents, the grouping and the synthesis model with its tier;
- the decisions made so far, each with who made it (the user, or the main session with its model,
  such as `main session (Opus 5.5)`), for the Decisions section of `meta-review.md`;
- in a round after the first quick round, the `panelChanges` entries that apply to the round's
  position, when the main session read them from `scoring.json` itself;
- in auto mode, the artefact root, the project root and today's date, for judge scoring (which only
  round 1 runs);
- any J numbers already used in the run folder, when judges are being appended to an earlier run.

If anything on that list is missing, return that as your result rather than guessing.

**Record when you start**, as an ISO 8601 time in UTC (`date -u +%Y-%m-%dT%H:%M:%SZ`), for the
`started` field of `meta-review.md`'s front matter.

**Every run file starts with YAML front matter**, written by the agent that writes the file's body:
each judge for its own file, synthesis for `meta-review.md`. The fields, their types and the null
rules are in [`run-files.md`](run-files.md); the templates below and in `synthesis.md` show each block.
When you fill in a value the body records — a token count — update the front matter in the same
edit.

**Every agent you start names its model**: each judge and synthesis, at the
tier this file or your brief gives, mapped by the table in `SKILL.md` "Models". Claude Code: the
Agent tool's `model`, which some configurations refuse to leave out.

## The previous round's links (rounds after the first)

Before anything else in a round after the first, check that the previous round's files were linked.
The previous round's folder is the folder of the latest earlier `triage.md` you were handed. Run,
with `${CLAUDE_PLUGIN_ROOT}` replaced by the folder two levels above this skill's folder:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs links <previous round's folder> --check
```

If it exits 1, run the same command without `--check`, then with it again, and name the folder and
what the second check still reports under flags in your reply ("previous round's links repaired").
These are the only writes you make outside your own run folder.

## Judge scoring (auto mode only)

In manual mode the main session ran scoring in step 2 and the user confirmed the panel; skip this
section.

**Scoring runs once per auto-mode run, in the first round whose panel the main session chose as
"quick", which is usually round 1.** Later quick rounds reuse that result. For any panel other than
"quick", skip scoring and run the judges named.

**The round's position** is one of `round-1`, `later-code` and `later-message`, which the main
session hands you with the panel: a round after the first is `later-code` when its reviewed tree
differs from the previous round's, and `later-message` when it is the same. The position names the
entry of `panels` in the scoring output that you take the judges from.

**The first quick round.** No earlier round folder you were handed holds a `scoring.json`. Run
[`scripts/score-judges.mjs`](scripts/score-judges.mjs) yourself, as
[`judge-scoring.md`](judge-scoring.md) says: no scoring subagent is started. Save its output as
`scoring.json` in this run folder, and read it. The judges for this round are
`panels.<position>.quick` (rules 15 to 19 of `judge-scoring.md` have already dropped the judges the
data does not support, and brought back those due for exploration); apply step 3's drop rules to
that list, and keep the rest of the Quick set's meaning: a judge the rules dropped is not replaced.
If scoring fails, `scoring.json` holds the error, and the judges are the Quick default set: the
project's `quick.md` when it has one, otherwise the published default in `SKILL.md` step 3.

**Any later quick round.** Do not run the script. Among the folders of the `triage.md` files you were
handed, take the earliest `scoring.json`, read it and take the judges from `panels.<position>.quick`
as in the first quick round, drop rules included. If it holds an error, use the Quick default set as
above, with no additions. A `scoring.json` with no `panels` key was written by an earlier version of
the skill: take its `quickSet` instead. You read `scoring.json` only when the main session chose
"quick", normally the final round. A re-review round's judges are named by the main session, which
reads the same file (`after-review.md` section 4).

**Record what scoring decided**, as decisions made by judge scoring:

- the additions, as before: in the first quick round from the script's output, and in a later round
  as "reused from <that round>'s `scoring.json`";
- each entry of `panelChanges` whose `position` is this round's position, in the first quick round
  every entry. A later round records the entries its main session passed you, or those it finds in
  the earliest `scoring.json`, with "reused from <that round>'s `scoring.json`". Each is a row of
  the Decisions section and an item of `panel_changes` in the front matter (`synthesis.md`).

In the first quick round, put `panelChanges` lines first in your reply, under "Panel changes" (see
"Your reply"), and `firstCrossing.line` after them when it is not `null`. Record no Support row for
scoring: nothing was dispatched. Your own tokens, scoring's included, are not in the figure you pass
to synthesis, because you cannot see your total: the main session records them after you return (see
"Your reply").

## Recording the model

Wherever a file's body records a model — a judge's `**Model:**` header line, `meta-review.md`'s model
row, the `**Synthesis model:**` line and the spend table — write the name, then the full model ID in
backticks, then the tier that was asked for in brackets:

> Sonnet 5 (`claude-sonnet-5`) [standard]

Front matter splits the same record into `model: "claude-sonnet-5"` (the exact ID, or `null` when
"not reported") and `tier: "standard"`.

- The exact ID comes from the agent itself. Tell each judge, and the synthesis subagent, to write the
  exact model ID it is running on, as its own system information states it.
- Agent completion notifications report tokens but not the model, so the agent's self-report is the
  only source of the exact ID.
- If an agent cannot state its ID, write "not reported", and still record the name and the tier that
  were requested.
- If the model reported differs from the one requested, synthesis flags the difference in
  `meta-review.md`.

## Judges

**The judges become `J1`, `J2`, … in the order they were listed.** J numbers are the identity used
in every filename, every table and every comment attribution from here on.

> Rows offered, user picks 2 and 5 →
> **J1** `code-review` · **J2** `mattpocock-spec`

**Appending judges to an earlier run continues the sequence**; it never renumbers. A J number, once
issued for a given run, belongs to that judge permanently, because files and tables already cite it.

## 4. Fan out, one agent per reviewer

Batch judges by model tier, ascending — `light`, then `standard`, then `strong`, then `frontier`, for
whichever tiers are in play. Start every judge in a tier in parallel, in one message, and wait for the
whole tier before starting the next, so that if a usage limit is hit mid-run the cheaper tiers' files
are already on disk. Judges never see each other's findings, in any tier.

### Linting judges run first, as a gate

If linting judges were selected alongside others, dispatch **only** the linting judges first, in
parallel, and wait for all of them. If any failed, stop and return the failure: the user decides
whether to continue into the full panel, and a new panel subagent carries on from the files already
written. If every linting judge passed, the rest fan out by model tier as above. If linting judges are
the whole panel, there is no gate.

**A reviewer is not always a skill.** Several of the most useful are a bare prompt handed to a plain
agent — the Blind spots judge, and any prompt being trialled. So the unit here is a
`<REVIEW_NAME>`: a short kebab-case name, which is the skill's name where there is one
(`code-review`, `mattpocock-code-review`) and describes the prompt where there is not
(`readability`, `coupling`).

**Keep the name short**, because it is the judge's label in the triage `Judge` column
([`after-review.md`](after-review.md)). A prompt judge's name is a hyphenated slug of at most three
words (`blind-spots`, `test-coverage`). A skill judge's name is its skill's name.

For a run that compares prompts rather than reviewers, read
[`comparing-prompts.md`](judges/comparing-prompts.md) before dispatching.

Give every agent:

- its model, from its tier (`SKILL.md` "Models")
- the worktree path, the SHA, and the exact diff command; for a synthetic squash commit, the same
  commands as for any commit (`git diff <fixed point>...<sha>`, `git log -1 --format=%B <sha>`), with
  no mention of fix commits
- the latest gate results as you were handed them, or "No gate results are available"; and for a
  review worktree, the dependency folders that were skipped. The judge agent definition says what a
  judge may run, so pass the results and do not tell it to run the gates
- **the settled decisions it must not raise**, as the main session passed them. Omit them when
  comparing prompts. The commit message's `Co-Authored-By` trailer needs no settled-decision line:
  the judge agent definition puts it out of scope for every judge.
- the path of the repository's `settled.md`, when there is one, with the instruction not to raise a
  comment that matches an entry in it (the judge agent definition carries the rule). Omit the line
  when there is no file.
- an instruction to write its full review to `<RUN_FOLDER>/J<n>-<REVIEW_NAME>.md`, and reply with a
  digest **under 200 words**
- **that it is reviewing exactly this SHA, in this worktree**, and must not check git history, branch
  status or whether the range has been superseded — step 1 settled that
- an instruction to write the exact model ID it is running on, as its own system information states
  it, into the `**Model:**` line, or "not reported" if it cannot state one
- the front matter block below, with every value you know filled in, for the judge to complete with
  its model ID and the diff it read, and put at the top of its file

Head each file with YAML front matter ([`run-files.md`](run-files.md)) and the same header lines, so the
files stay comparable months later. Every string is double-quoted; `tokens` stays `null` for you to
fill in:

```markdown
---
schema: "meta-review-judge/1"
j: <n>
name: "<REVIEW_NAME>"
kind: "<skill | prompt | built-in>"
group: "<message | code | lint>"
model: "<exact model ID>"
tier: "<tier asked for>"
tokens: null
sha: "<sha>"
diff:
  files: <n>
  insertions: <n>
  deletions: <n>
---

# J<n> <REVIEW_NAME> — <RUN_NAME>

- **Date:** <YYYY-MM-DD>
- **Judge:** J<n> — <REVIEW_NAME>
- **Group:** `message`, `code` or `lint`, from step 3's table
- **Folders:** the brief's folder and each dependency folder it was given, or "none" for a prompt judge
- **Model:** <name> (`<exact model ID>`) [<tier asked for>] — see "Recording the model"
- **Prompt:** the exact prompt, when the reviewer is a prompt rather than a skill
- **Brief:** the brief's path and its hash, as described below, or "not recorded"
- **SHA:** `<sha>` (how it was reviewed — range, worktree)
- **Commit message:** as committed at that SHA _(or the alternative text, if one was supplied)_
- **Diff reviewed:** the summary line of `--stat` for the diff the judge actually read
- **Run note:** anything that made this run non-standard
```

**The Brief line records which version of the brief produced the review**, so a later pass can
tell whether a judge's results changed because its brief did:

- **Skill, forked skill or slash command:** the judge runs `git hash-object <brief-path>` and writes
  `<brief-path> @ <hash>`.
- **Built-in:** the judge writes `<cached-brief-path> @ <hash of that file>, claude <version>`, taking
  the version from the header of the cached brief (see [`judges/capturing-a-built-in-brief.md`](judges/capturing-a-built-in-brief.md)) and
  not from running `claude --version` itself.
- **Prompt judge:** you compute the hash and pass it in the judge's prompt, for the judge to copy:
  `printf '%s' "<exact prompt text>" | git hash-object --stdin`. The line reads `prompt @ <hash>`.

`kind` is `skill` for a plain skill, a forked skill or a slash command. `model` is `null` when the
judge cannot state its ID.

**Check `Diff reviewed:` against step 1's `--stat` line as each judge comes back**, before that
judge counts as finished, and check the front matter's `diff` says the same. A mismatch means the
judge reviewed something else; re-run it under the next J number and record the failed run for
synthesis rather than synthesising it. Then write the judge's token count into its front matter's
`tokens`; a judge whose file has no front matter, or one that does not parse, has not followed its
prompt: add the block yourself from its header lines.

**Then check the judge's transcript.** Claude Code: the Agent tool's result for a background agent
gives the transcript as `output_file`; when the result gives only the agent's id, the file is
`<session temp folder>/tasks/<agentId>.output`, the same folder that holds this panel's own
transcript. The script reads Claude Code's transcript format. Elsewhere the check is optional: run it
only if the harness keeps subagent transcripts in that format, and otherwise record the judge's
transcript check as "unverified" for synthesis. Run, with `${CLAUDE_PLUGIN_ROOT}` replaced by the
folder two levels above this skill's folder:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/check-judge-transcript.mjs --transcript <output_file> \
  --run-folder <run folder> --own <the judge's J file> --repo <worktree path> \
  --allow <brief folder> --allow <each Folders entry>
```

`--repo` exempts reads inside the repository under review, which may itself hold a `skills/` folder.

- **A breach** (a skill, command or agent invoked; a read inside another skill's folder; a read of
  another judge's file) means the review drew on something it should not have. Re-run the judge under
  the next J number and record the failed run, as for a diff mismatch.
- **A side effect** (a call to an MCP tool, such as a background-task chip, or to another tool the
  judge definition blocks) does not change the review, so it is not re-run. A side effect should be impossible,
  so it means the agent definition did not take effect: name it in your reply's flags, and pass it to
  synthesis, which notes it against that judge in the meta-review.
- **A failed read** (a file it tried to open did not exist) is not re-run, because the file may have
  been optional. Pass it to synthesis, which notes it against that judge in the meta-review.
- **A failed write** (a Write or Edit call whose result was an error) is not a breach, but a judge
  whose review file is missing or incomplete has not reviewed anything. Check that its file exists.
  If it does not, and the cause is something you cannot fix (a permission or a guard), stop and return
  the path and the error. Otherwise re-run the judge under the next J number. Pass every failed write
  to synthesis, which notes it against that judge.

### A judge never invokes a skill or command

Claude Code: dispatch every judge with `subagent_type: meta-review:meta-review-judge` and its model. The agent
definition's `disallowedTools` removes the Skill, Agent and Task tools, every MCP tool, and the
built-in tools with side effects (`Artifact`, `SendMessage`, `EnterWorktree`, `ExitWorktree`,
`Monitor`, `TaskStop`). A judge cannot invoke a skill, start an agent, create a background-task chip
or leave the pinned worktree; the transcript check above confirms it did not try another way.
Elsewhere, with no agent definitions, start a general subagent and put the definition's rules in its
prompt: the guard below, the rules on running checks, and everything under the heading "Out of scope
for every judge". Nothing then enforces them, so tell synthesis the judges ran without a tool
restriction.

Give every judge the **path** to its brief, never the brief's text, so that the brief's relative
references still resolve:

- for a plain or forked skill, the skill's `SKILL.md`;
- for a slash command, the command file;
- for a built-in, the cached brief (see [`judges/capturing-a-built-in-brief.md`](judges/capturing-a-built-in-brief.md)).

Give it also the path of every **Depends on** folder from step 2. When a brief says to invoke or load
another skill, the judge reads that skill's `SKILL.md` from those folders instead.

Every judge's prompt carries this guard, in these words: "Read the file at this path, and any file it
refers to. Paths in a brief are relative to that brief's own folder. Read only those folders and the
repository; do not invoke any skill or command." The prompt also tells the judge not to spawn
anything. Claude Code: invoking a skill through the Skill tool loses the pinned worktree in two ways,
and neither shows up as an error. Other harnesses may differ, but the guard costs nothing there.

- **A forked skill runs in the session's launch directory**, not the judge's worktree. A brief that
  reads "the current diff" then reviews whatever is uncommitted there.
- **A slash command called from a subagent** can return only a launch stub, so the judge falls back on
  its own idea of a review.

Give the judge the rule for rewriting diff commands, and the judge applies it itself: every diff
command in the brief (`origin/master...HEAD`, `@{upstream}...HEAD`, `git diff HEAD`,
`git diff main...HEAD` and similar) becomes the pinned range. The rest of the text stays as written,
so the judge is still a measurement of that reviewer.

**A built-in skill has no file to read in the skill directories.** Give the judge its cached brief.
If none is saved for the arguments this run uses, stop and return that: capturing a brief
([`judges/capturing-a-built-in-brief.md`](judges/capturing-a-built-in-brief.md)) is done from the main session.

**A prompt judge has no file.** Blind spots and the one-concern prompts get their prompt as text.

### A reviewer that fans out internally: run its parts as separate agents

Some review skills spawn their own sub-agents — one per axis or pass — and aggregate the results
themselves. Give each part's brief to its own agent as a path, with the part named, and run each
part as its own judge, told not to spawn anything further. Each part gets the whole brief and its
folders, not only its section: parts usually depend on steps the brief runs before the fan-out, such
as material it says to paste into each sub-agent's prompt. Synthesis then aggregates them with the
rest of the panel.

### Every reviewer writes a full file, not just a digest

The digest is for you; the file is the artefact — something to link, to re-read when a finding needs
verifying, and to reuse in a second meta-review of the same commit. **The meta-review links to every
review file it draws on**, in a `**Sources:**` line under the header lines and from any table row that
needs the detail.

If a skill expects a file the repository does not have and must not gain — a generated issue-tracker
pointer under a published `docs/` tree, say — paste the equivalent content into its prompt instead.

## 5. Synthesis, in one subagent

Once every judge is back, one subagent verifies claims, clusters, numbers, flags disagreements and
writes every document chosen. Do not fan it further: clustering has to see every judge at once.
Start it as a general-purpose subagent on the synthesis model and tier you were handed, naming that
model in the dispatch.

**Start synthesis as soon as the last judge's report arrives.** A judge's hand-back means it has
finished. Pass the token counts you have, and mark any not yet known `pending`.

Give it:

- the run name, and in auto mode that the run was automatic and what invoked it
- for the front matter: the ticket, the slug as the run folder writes it, the run's SHA and round
  number (from the run name and folder), the time you started, the panel (`quick`, `message`,
  `full` or `custom`), the pinned SHA, the fixed point, step 1's `--stat` line and, in a later round,
  the branch `HEAD` the synthetic commit was built from; and each judge's status (`ok`, `rerun`,
  `failed` or `killed`) and transcript check (`clean`, `breach`, `side_effect` or `unverified`)
- the `**Meta-review:**` version line, to write as it stands
- the decisions made so far, each with who made it, including judge scoring's additions and its
  panel changes, for the Decisions section of `meta-review.md`; and the panel changes as the
  `panelChanges` entries (judge, position, change, rule, figure, threshold, runs), for its
  `panel_changes` front matter
- in a round after the first, the Reviewed as block and the paths of the earlier rounds'
  `triage.md` files
- the folder path and the list of judge files
- the token count of every agent you dispatched, by role: every judge, including re-runs and killed
  attempts ("not reported" where a kill left no figure), and every support agent, such as one that
  fetched the ticket for a judge. The transcript checks dispatch nothing: a script runs them, and
  their cost is part of yours. Your own tokens and the main session's dispatches (the search, panel
  and recorder subagents) are not in that count; the main session adds their rows after you return
- `blind-spots.md`'s path, or that it is missing, and `settled.md`'s path, or that there is none
- which documents were chosen, the grouping, and the synthesis model, with the tier it was asked for
  and each judge's general name, kind and group (step 2's classification) and requested tier, so
  synthesis can flag any difference from the model the judge reported and fill in the per-judge
  columns of `S1`
- each judge's side effects, failed reads and failed writes from the transcript check, every judge
  re-run after a breach, with what the breach was, and any judge whose transcript check was
  "unverified"
- an instruction to write its own exact model ID, as its system information states it, into the
  `**Synthesis model:**` line
- the method for this step, as a path: [synthesis-message.md](synthesis-message.md) when the round is
  message-only, otherwise [synthesis.md](synthesis.md). Tell it to read the file itself rather than
  having the method pasted into its prompt

**A round is message-only** when every judge in it, re-runs included, is in the `message` group, and
the documents chosen are `S1` and `S2` only (the auto-mode default). Any other round gets
`synthesis.md`, which covers every document and every group. Tell synthesis to reply with exactly the
report specified at the end of the file it reads; the two files specify the same report.

**When synthesis returns:**

1. Keep its reply verbatim for your own reply. Do not write it to a file: the main session saves it.
   Claude Code refuses a subagent's Write of a file named `report.md` or `summary.md` ("Subagents
   should return findings as text, not write report files"); elsewhere the rule keeps the file
   written in one place.
2. Write synthesis's own token count into the `pending` synthesis row of the spend table — in
   `meta-review.md`, or at the end of whichever document holds it if `S1` was deselected — and
   update the model subtotal and combined total. Replace any other `pending` figure that has arrived.
   In the same edit, update `meta-review.md`'s front matter: `synthesis.tokens`, `tokens.synthesis`,
   any judge `tokens` that arrived, `tokens.judges` and `tokens.total` once nothing is unknown, and
   `completed`, the time now.
3. Check that `meta-review.md` (or the document holding the spend table) and the aggregate exist.
   Write the front matter that comes from data, by running, with `${CLAUDE_PLUGIN_ROOT}` replaced
   as above:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/write-front-matter.mjs <run folder> --repo <worktree> --sha <pinned sha> --fixed-point <fixed point>
   ```

   In `meta-review.md`, when it exists, the script copies `dependencies.json` and `gates.json` into
   `reviewed.dependencies` and `reviewed.gates`, with the `**Dependencies:**` and `**Gates:**` body
   lines (a missing file gives `null` and "not recorded"), and writes every other `reviewed` field
   from git, the squash refs and the arguments. In every `aggregate-by-*.md` it writes the whole front
   matter ([`run-files.md`](run-files.md), `aggregate-by-<grouping>.md`). In a later round it reads
   the reviewed commit from the squash refs and checks the arguments against them. If it exits 1,
   its message names the field, its source and the `run-files.md` section; report it in the counts
   line's flags.
4. Make sure every comment heading in the aggregate has its anchor, which `triage.md`, `remedies.md`
   and `outcome.md` link to, by running, with `${CLAUDE_PLUGIN_ROOT}` replaced as above:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs anchors <aggregate file>
   node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs anchors <aggregate file> --check
   ```

   The first adds `<a id="C05"></a>` above any heading synthesis left without one; the second must
   then exit 0. Run both for each `aggregate-by-*.md` written.
5. Check that each aggregate can be read on its own:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/check-aggregate.mjs <run folder>
   ```

   It must exit 0. When it fails, each error names a comment and a rule: read the `run-files.md`
   section the error names, correct the aggregate's body (a location line, a heading marker), then
   run `write-front-matter.mjs` and the check again. Report what you corrected in the counts line's
   flags.

## Your reply

When the run completes, reply with exactly these lines and nothing else:

```text
Model: <the exact model ID you are running on, as your system information states it, or "not reported">
Run folder: <path>
meta-review.md: <path>
aggregate: <path to aggregate-by-priority.md, or the aggregate written>
Counts: <n> judges (<n> re-run), <n> comments, <n> recommended, <n> passed; flags: <side effects, missing documents, previous round's links repaired, or none>
Panel changes: <the scoring output's panelChanges lines for this round, one per line after this one, then firstCrossing.line; "none" when there are none>
```

After the `Panel changes:` line, in the first quick round only, put each line the scoring output
gave, unchanged, one per line; later rounds say "none" there, since the main session already showed
them. Then a blank line, a line reading `Synthesis reply:`, and synthesis's reply verbatim. The main
session saves it as `report.md` in the run folder and posts it from there.

You cannot see your own token total, so the main session records it. It reads the total from the
usage the dispatch reports (Claude Code: the Agent tool's result, which gives total tokens), and
adds a `panel` row to `meta-review.md`'s spend table and a `support[]` entry to its front matter,
with `scripts/add-support.mjs` (`SKILL.md` step 4). The `Model:` line of your reply is for that row.

When something needs the user — a linting gate failed, a failed write you cannot fix, a missing
cached brief, a missing input — reply instead with one line saying what stopped the run and what
the user must decide, then the run folder and the J files already written.
