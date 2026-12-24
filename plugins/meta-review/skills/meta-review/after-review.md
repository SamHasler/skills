# After the review — triage, fixes, rounds and handover

<!-- toc: none -->

Read by the **main session**, not a subagent, when the panel subagent returns: always in auto mode,
and in manual mode when the user asks for triage. The work stays in the main session for two
reasons: a subagent cannot ask the user anything, and only the main session knows why the change was
made, which decisions were taken and what the user said.

**The main session decides; the recorder writes.** Every decision — dispositions, fixes, passes, who
decided, remedies — is the main session's. A fresh `meta-review:meta-review-recorder` subagent then
writes them into `triage.md`, `remedies.md` and `outcome.md` and runs the checks (section 2). The
main session writes nothing to those files itself, apart from a hand edit of an earlier round's file.
Read this file as the main session for the steps; the recorder reads the format sections from disk.

The panel's result gives the run folder and the paths of `meta-review.md` and the aggregate. The
comments to triage are the aggregate's `C` clusters; `report.md` in the run folder holds the comment
table.

**In manual mode** the same rules apply, with three differences: a question may be asked when it
arises instead of being collected for the handover; triage writes `triage.md` and lists the proposed
fix for each comment, but makes no fix commit until the user says which fixes to apply; and the next
round is proposed rather than started.

## Comment links

**Every comment number in `triage.md` and `remedies.md` is a link** to the comment's anchor in the
round's aggregate, which synthesis writes above each heading: `[C01](aggregate-by-priority.md#C01)`,
or whichever aggregate file the run has. A comment from another round links into that round's
folder: `[round 1's C04](../<other run folder>/aggregate-by-priority.md#C04)`.

A script makes the links. Each time the recorder writes or changes `triage.md` or `remedies.md`, it
runs, with `${CLAUDE_PLUGIN_ROOT}` replaced as `SKILL.md` "Script paths" says:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs links <run folder>
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-comments.mjs links <run folder> --check
```

The first turns every plain comment number into its link, resolving `round N's` through the Previous
round and Next round lines of the `triage.md` files. The second reports what is still not linked and
any link to an anchor that does not exist, and exits 1 if there is any. A number whose anchor is
missing stays plain: add the anchor to that round's aggregate with the script's `anchors` command,
then run `links` again.

## 1. Triage every comment

Triage every comment except praise, recommended (🙋‍♂️) and passed (🙈) alike. Before deciding
anything, **have the concern checked against the code**. The main session does not read the cited
code itself, which would fill its context with every file the panel touched. The main session
dispatches one verifier per comment, all in one message so they run in parallel, at the `standard`
tier (model from `SKILL.md` "Models"). Claude Code: `subagent_type: verifier`, `model: "sonnet"`.
Without a verifier agent, a read-only subagent given the same brief.

**A comment that synthesis marked "passed in round N" is not sent to a verifier.** It keeps that
disposition without fresh reasoning, and its `triage.md` row says "passed in round N", with the link to
the earlier round's comment and the same Decided by as the earlier row. The exception is a comment
citing a file and line range that the diff since that round touches, because a fix can make a passed
comment valid again: triage it as a new comment, with a verifier. To check, run
`git diff --stat <earlier reviewed>..<current>` for the cited files, then read the hunks that cover the
cited lines. `<earlier reviewed>` is the earlier round's Reviewed sha and `<current>` is the commit now
under review.

Each verifier gets:

- the comment's claim, in one or two sentences, as the aggregate states it;
- every `file:line` location the comment cites, with the worktree path and the reviewed tree;
- for a commit-message comment, the reviewed message (`squash-message.txt` in a later round, or
  `git log -1 --format=%B <sha>`) and the diff command;
- the instruction: read the cited lines and as much of what calls them or what they call as the claim
  needs, change nothing, and reply `CONFIRMED` or `REFUTED`, the `file:line` ranges read, and one
  sentence on what the code shows;
- when the comment describes a scenario (a missing test, an unhandled case, a defensive check), the
  instruction to also confirm the scenario can happen: follow the data back to where it is produced
  (for a frontend claim, the server code that builds the response) and reply `REFUTED` when it cannot.

A claim can be true of the code read and still describe something that never happens. A comment
asking for a frontend test of a first page that holds one item while reporting a total of two is right
that no such test exists, so a verifier reading only the frontend confirms it. The server's default
page size is far larger than two, so a first page holding one item means the total is one: the case
cannot occur, and the test would cover nothing real. Only the server code shows that.

The main session decides each disposition from the verdict. A synthesis document saying a comment is
verified is a claim, not a check; only a verifier verdict counts as the check. A refuted comment is
passed, with the cited lines and what they show as the reason. A verifier that cannot decide returns
neither verdict; dispatch one more with the gap named, or put the comment to the user.

Give each comment one disposition:

- **fixed** — a fix commit addresses the whole comment.
- **partly fixed** — a fix commit addresses part of it; the reason says which part is left and why.
- **separate work** — the fix is real but belongs in its own commit, branch or merge request: code
  the diff did not touch, a different concern, or a change large enough to review on its own. See
  section 6.
- **passed** — no change, for a reason with a source (below).
- **for the user** — a decision only the user can make, or a pass with no written source. Collected
  for the handover.

No other value is allowed in the Disposition column; praise, for one, is not triaged and has no row.
`link-comments.mjs links --check` reports every Disposition cell outside these values and exits 1.

**A pass that rests on agreement needs a written source**: the ticket, the requirements, a merge
request or pull request thread, a decision register or working notes, or the user's own words in this
session. A synthesis document's say-so is not a source, and neither is the session's memory of an
earlier conversation. With no source, the comment becomes a question for the user at handover.

A pass that rests on the code (the verifier refuted the concern, or the comment matches a
`settled.md` entry the judge missed) cites the file and line, or the entry.

While triaging and fixing, run learning point 1 (section 7).

## 2. Record it: dispatch the recorder

Record decisions as triage proceeds, not at the end: chat is lost to compaction, and `triage.md` is
the only record of which commit fixed which comment before `outcome.md` exists. Dispatch the recorder
once the round's dispositions are decided, and again whenever a later decision changes a row: a fix
commit made, an answer at the handover or an interruption, the next round's folder, the handover
shown, the squashed or pushed SHA, a remedy proposed or decided.

Start a fresh recorder each time, at the `standard` tier (model from `SKILL.md` "Models"). Claude
Code: `subagent_type: meta-review:meta-review-recorder`, `model: "sonnet"`. Elsewhere, a general
subagent told to read `agents/meta-review-recorder.md` in the plugin folder and follow it. The
recorder reads this file's format sections itself, so its brief carries decisions, never format.
Give it:

- the absolute path of the `meta-review` skill's folder, and the run folder;
- which files to write or update: `triage.md`, and `remedies.md` (section 7) or a pending
  `outcome.md` (`SKILL.md` step 6) when they are due, and, when the round has one, the earlier
  round's `triage.md` whose header gains this round's folder;
- the header values: the Reviewed SHA, the Pushed SHA or "not pushed", the next round, Written by,
  the `**Meta-review:**` line, and in a later round the Reviewed as block;
- the round's own block, with the round number and cap, and the previous round's folder for the
  header's Previous round line;
- every comment's row in full: the comment number, the disposition, the commit (or branch and merge
  request), the reason with its source — the verifier's verdict and the lines it read, or the written
  source — and Decided by;
- the main session's own model and version, stated once, for the Decided by value of every row it
  decided;
- every answer the user gave, as its own row;
- for `remedies.md`, each row's point, source, kind, proposal, cost, effectiveness, decision with its
  date, and where it went.

**When the recorder returns**, record its tokens as `SKILL.md` step 4 says, then read its five
lines. `Links` and `Front matter` must report exit 0 and valid; anything under `Not recorded` is a
gap in the brief: fill it and dispatch a new recorder.

A re-review's rows go in its own `triage.md`, in the next round's folder; the earlier file keeps its
rows, and its header gains the next round's folder. A hand edit of an earlier round's file is the one
write the main session makes itself; run `link-comments.mjs links` and `--check` on that folder
afterwards.

### The `triage.md` format

The file starts with YAML front matter ([`run-files.md`](run-files.md)), updated in the same edit as every
row added or changed: the disposition counts, one per comment by its latest row, the fix commits, the
next round's folder once it exists, and `handed_over: true` once the handover is shown. Every string
is double-quoted. Add and update rows; never delete one.

```markdown
---
schema: "meta-review-triage/1"
run: "meta-review-PROJ-123-mr1-abc1234def-1"
round: 1
cap: 5
meta_review:
  version: "0.1.0"
  commit: "abc1234def"
  uncommitted: false
dispositions:
  fixed: 1
  partly_fixed: 1
  separate: 1
  passed: 2
  for_user: 1
fix_commits:
  - "def5678abc"
next_round: null
handed_over: false
---

# Triage — <RUN_NAME>

- **Reviewed:** `<sha the panel reviewed>` — in a later round, the synthetic commit; the Reviewed as
  block below gives the rest
- **Pushed SHA:** `<sha>`, or "not pushed"
- **Previous round:** [`<previous run folder>`](../<previous run folder>/triage.md), or "none" in
  the first round
- **Next round:** [`<next run folder>`](../<next run folder>/triage.md), or "none"
- **Written by:** auto mode, invoked by <the user | a standing instruction | `<skill>`> — or "the
  main session, at the user's request"
- **Meta-review:** <the value of `meta-review.md`'s `**Meta-review:**` line, for example
  `0.1.0 (abc1234def)`>

**Reviewed as:** <the block from `SKILL.md` step 1, "Rounds after the first", in a later round;
leave the line out in the first round>

## Rounds

🔁 Round 1 of 5 — PROJ-123 — MR1 — abc1234def

- Why: first review of the commit
- Panel: quick, four judges; the change adds a component
- Result: 12 comments, 6 recommended, 5 passed, 1 praise — [triage.md](triage.md)
- Next: two fix commits, then round 2

## Comments

| Comment                                                                                | Judge | Disposition                   | Commit, or branch and merge request               | Reason and source                                                                 | Decided by   |
| -------------------------------------------------------------------------------------- | --- | ----------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- | ------------ |
| [C01](aggregate-by-priority.md#C01)                                                    | [J2 review-commit-message](J2-review-commit-message.md#wording)★<br>[J1 commit-message](J1-commit-message.md) | fixed                         | `def5678abc` (`fixup!`)                           | Verifier: CONFIRMED, `src/a.ts:40-44`. The null case now returns early.           | main session (Opus 5.5) |
| [C02](aggregate-by-priority.md#C02)                                                    | [J1 commit-message](J1-commit-message.md#comments) | partly fixed                  | `def5678abc` (`fixup!`)                           | Renamed the type; the second file is generated and left. Generator config.        | main session (Opus 5.5) |
| [C03](aggregate-by-priority.md#C03)                                                    | [J3 code-review](J3-code-review.md#comments) | separate work                 | `user/proj-123-tidy-dates`, merge request not yet | Code the diff did not touch.                                                      | main session (Opus 5.5) |
| [C04](aggregate-by-priority.md#C04)                                                    | [J3 code-review](J3-code-review.md#comments)~ | passed                        | —                                                 | Verifier: REFUTED, `src/b.ts:12-18`: the list is already sorted before this call. | main session (Opus 5.5) |
| [C05](aggregate-by-priority.md#C05)                                                    | [J2 review-commit-message](J2-review-commit-message.md#additions) | for the user                  | —                                                 | Rests on agreement with no written source.                                        | main session (Opus 5.5) |
| [round 1's C04](../meta-review-PROJ-123-mr1-abc1234def-1/aggregate-by-priority.md#C04) | [J3 code-review](../meta-review-PROJ-123-mr1-abc1234def-1/J3-code-review.md#comments) | passed                        | —                                                 | Raised again; the ticket asks for the old order: PROJ-123, "Acceptance" item 2.   | user         |
| —                                                                                      |  | continue past the cap: 2 more | —                                                 | Asked at the round 5 cap; the user's answer in this session.                      | user         |
| [C03](aggregate-by-priority.md#C03)                                                    | [J3 code-review](J3-code-review.md#comments) | separate work: child session  | `user/proj-123-tidy-dates`                        | Asked at handover; the user agreed to a child session for this item.              | user         |
```

**Judge** names every judge that raised the comment, in the aggregate entry's order, one link per
judge separated by `<br>`, with the aggregate's marker (`★`, `✓`, `~`) after each link. The link text
is the judge's ID and name, and the href is the aggregate's own link for that judge, section fragment
included. For a row citing an earlier round's comment, the judges come from that round's aggregate and
the hrefs carry the same `../<other run folder>/` prefix. The name is the judge file's front matter
`name`, else the file name after `Jn-`. When the aggregate entry lists no judges, the cell is filled
from the aggregate's coverage table instead, linked to the judge file with no fragment. A row with no
comment, and a comment no source gives judges for, has an empty cell.

**`link-comments.mjs links` fills the Judge column**, adding it (header, separator and a cell in every
row) when the table lacks it, so the recorder may leave the cells empty, or write
the table without the column. The script corrects a cell that differs from what it would write, leaves
the rest of each row as written, and reports a comment it found no judges for. `--check` exits 1 when a
cell is missing or differs, and `--dry-run` prints the rows it would change. Never edit a judge file to
make a cell fill.

**Decided by** is `user`, or `main session (<model> <version>)`: the main session's own model, as
its system information names it, such as `main session (Opus 5.5)`. The user's answers at a handover or an interruption
are rows too: continuing past the round cap, how many more rounds, and a child session per item of
separate work. Each gets its own row, with the comment it concerns, or `—` when it concerns the run.

The **Rounds** section holds this round's own block only, never an earlier round's. The Previous round
and Next round lines chain every round's `triage.md` in both directions, so the history stays reachable
from any one of them after the session ends. A row's commit cell holds the fix commit's SHA, and is
updated to the squashed SHA when the commits are squashed.

## 3. Fix commits

Make each fix as a separate commit on top of the reviewed commit, to be squashed before pushing:

- **The message does not change:** a `fixup!` commit (`git commit --fixup=<reviewed sha>`).
- **The message changes:** an `amend!` commit with a hand-written message file. Write the new message
  with the commit-message skill or process the user's instructions name, keep a copy in the run
  folder, and commit with `git commit -F <file>`. Do not use the editor that `--fixup=amend:` opens.
  The file holds, in order:

  1. `amend! <original subject>` on the first line;
  2. a blank line;
  3. the complete new message, starting with its own title line, even when only the body changes.

  `git rebase --autosquash` replaces the whole original message with everything after the blank
  line, so a replacement with no title of its own gets its first body line as the squashed commit's
  title.

Re-run the project's gates after each fix commit: the type check, lint and tests the user's
instructions or the project name, run the way they say. A gate that fails because of the fix is fixed
before anything else; if it still fails and the fix cannot be reverted cleanly, that is an
interruption (section 5). Keep the latest result of each gate — pass or fail, and the commit it ran
on — for the next round's panel, which passes the results to the judges (`SKILL.md` step 4) so that
no judge runs the gates again. Write them to `gates.json` in the next round's run folder before its
panel starts (`SKILL.md` step 4, "Record what the judges are given"), so the round's `meta-review.md`
records them.

**The user squashes and pushes by default.** The session leaves the fix commits on the branch and
hands over. When the user's standing instructions ask the session to squash and push, for example
once the user approves the handover, do it immediately before pushing:
`git rebase --autosquash <fixed point>` (git 2.44 or later; on an older git,
`git -c sequence.editor=: rebase -i --autosquash <fixed point>`). Then confirm the squashed commit is
what the last round reviewed: `git diff <last synthetic sha> HEAD` prints nothing, and
`git log -1 --format=%B HEAD` matches the last round's `squash-message.txt`. Re-run the gates. Record
the squashed SHA as the Pushed SHA once the push has happened, whoever made it.

## 4. Rounds

**Hand over only when the last reviewed tree and message equal what would be pushed**: the last
round's synthetic commit has `HEAD`'s tree (`git rev-parse HEAD^{tree}`), and its message is the
message squashing would produce now. In the first round, with no fix commits, the reviewed commit is
`HEAD` itself. Any change after a review means another round, including a change that only applies the
review's own recommended wording, with one exception: the fixes of a second message-only round
(below). Before a re-review in which the message changed, redo the writing steps of the
commit-message skill or process the user's instructions name.

**Every round after the first reviews a synthetic squash commit**, built by `SKILL.md` step 1
("Rounds after the first"): the commit that squashing would push, with its message. Judges review it
like any first-round commit, against the same fixed point, so no judge brief needs to know about fix
commits. The run name and run folder use the branch `HEAD`, the latest fix commit.

**The re-review panel:**

- the `message` group;
- plus `code-review` whenever a fix changed any file; message-only otherwise;
- less any judge the run data does not support at that position, as the earliest `scoring.json` of
  the earlier rounds says: take the judges from `panels.later-code.rereview` when a fix changed a
  file (the reviewed tree differs from the previous round's), and from
  `panels.later-message.rereview` otherwise. The file already keeps at least one message judge, and
  one code judge when code changed, and brings a dropped judge back about one run in five
  (`judge-scoring.md` rules 15 to 19). With no `scoring.json` in the run yet (the first round was
  `message`, or scoring failed), use the two bullets above unchanged;
- plus any judge from the previous round the session judges worth re-running, from the size of the
  fix and how that judge did last round. Say which and why in the round block's Panel line.

Judge scoring (`judge-scoring.md`) runs once per run, in the first round that runs the Quick panel
(usually round 1). A later quick round takes its judges from the earliest `scoring.json` of the
earlier rounds (`panels.<position>.quick`, the position being the round's own), and a re-review
round takes them from the same file as above ([`panel.md`](panel.md) "Judge scoring").

**Earlier rounds' passes go to synthesis, not to judges.** In a round after the first, the main session
gives the panel the paths of the earlier rounds' `triage.md` files, and the panel passes them to
synthesis only. Judges still get the settled decisions (the passes that rest on a written decision), as
in the first round. Judges are not told about earlier passes because a fix can make a passed comment
valid again, a list of things not to raise draws attention to them, and judges told what to skip
cannot be scored against each other.

**The final round runs the full Quick panel** (`SKILL.md` step 3) on the synthetic squash of the
whole branch, from the fixed point to `HEAD`. A round is final when it reaches the cap, or when the
session would hand over if the round raised nothing new to fix: after triage has given every comment
of the previous round a disposition, that is usually the next round. A handover always follows a
full-Quick round, with one exception: **when the tree has not changed since the last round that ran
code judges** — the fixes since then changed only the commit message — the final round, like any
other, runs the message group only. Compare the synthetic squash's tree with the tree that round
reviewed, `reviewed.tree` in the front matter of its `meta-review.md`; the code judges have already
seen this exact code.

**A second message-only round is not followed by a third.** A round whose fixes changed only the
commit message is followed by one round running the message group only, as above. When that round's
fixes also change only the commit message, apply them as an `amend!` commit, record them in the
round's `triage.md`, and hand over without another round. The handover says the last reword was not
reviewed by a judge; the user approves every message before it is pushed. The plugin's `docs/design-decisions.md`
gives the measurements behind the rule. The exception covers the message only: when any fix
since the last round that ran code judges changed a file, the next round is a full Quick round, as
the paragraph above says.

Invoke the `meta-review` skill again with `auto` for each round. Never run a round from this file or
`SKILL.md` as loaded for an earlier round. Each round has its own run folder: the round number `<N>`
goes up by one and the SHA is the new `HEAD`.

**Rounds are capped at 5 by default.** At the cap, ask the user whether to continue (section 5), and
record the answer as a row in `triage.md`. The invocation's arguments (for example `auto cap=8`) or
the user's standing instructions can set another cap; the cap shows in every round block.

### Throttling against usage limits

Throttling lets auto mode keep using the user's plan while the user is not, and always leaves some of
it for them. The check below runs before every round after the first, and only where a tool reports
the account's usage limits with each limit's percentage used and reset time. Claude Code: the desktop
app's usage tool, which reports the 5-hour limit and the weekly limits. With no such tool, skip this
section. Read the limits before the first round as well, without applying the rule, so that the
first round's block has a Usage line. Where such a tool also reports the session's own context
window, take that reading in the same call: the Usage line records it ("What the round block
records", below).

**Throttling is on unless turned off.** The user's standing instructions can turn it off. The
invocation's arguments override them: `no throttling` turns it off for the run, and
`with throttling` turns it on again where standing instructions turned it off. Pass the argument on
to every later round's invocation, as with the cap. With throttling off, still read the limits for
the Usage line, but never pause.

**The rule.** For each limit, add the next round's estimated cost to the percentage already used.

- At 50% or below, carry on.
- Above 50%, carry on only while that total is no more than the share of the limit's window that has
  passed. For a 5-hour limit that resets in 2 hours, 60% of the window has passed, so a total of 60%
  or less carries on.

Every limit the tool reports is checked, and any one of them can cause a pause.

**The estimate** is what the last round of the same kind cost each limit: a message-only round (the
message group alone) or a round with code judges. Before there has been a round of that kind, use the
last round of any kind. A round's cost is the difference between the readings taken before and after
it, which the round block's Usage line records (below). The readings include anything else the
account used in that time, so an estimate can be high; that errs towards pausing.

**Pausing.** When any limit is over its pace:

1. Work out the resume time: for each limit over its pace, the time at which the share of its window
   that has passed will equal its total; take the latest.
2. If the resume time is more than 5 hours away, hand over instead (section 5).
3. Otherwise post one message that starts `⏸️ Pausing meta-review`, and give in it the round about to
   run, each limit over its pace with its percentage used and the share of its window left, the
   estimate, and the resume time in the user's local time. For example:
   `⏸️ Pausing meta-review before round 3: the 5-hour limit is 70% used with 36% of its window left,
   and the next round should take about 4%. Resuming at 17:22.`
4. Start a background command that sleeps until the resume time, and end the turn. Claude Code: the
   Bash tool with `run_in_background: true` running `sleep <seconds>`; the session is notified when it
   exits. A foreground sleep is blocked and would hold the turn open.

**Waking.** When the background command exits:

- If the user has written to the session since the pause message, stay paused. Post one line saying
  that the review is still paused and that asking for it to resume will start the next round. The
  user is using the session, and the point of pausing is to leave the plan to them.
- Otherwise read the limits again and apply the rule. Start the round if every limit is within its
  pace; if not, pause again with a new resume time.

**After each round**, show this block in chat, in exactly this form, and give it to the recorder for
the Rounds section of the round's `triage.md`:

```text
🔁 Round 2 of 5 — PROJ-123 — MR1 — def5678abc
- Why: what changed since the last reviewed tree and message
- Panel: which judges, and why any were re-run; the panel-change lines that apply to the round
- Result: counts of comments, recommended and passed, with a link to triage.md
- Usage: 5-hour 62% → 66%, weekly 40% → 41%; main session context 118k → 131k tokens
- Next: what happens now (at the cap, a question)
```

The Panel line repeats, after the judges, each `panelChanges` line of the scoring output whose
position is the round's, word for word, and the first-crossing line when it was shown. With no
changes the line names the judges only. A judge that exploration brought back, or a floor kept, is
named as such. The recorder writes the line into the Rounds section of `triage.md` like the others.

The first line is the round number, the cap and the run name, without the `— round <N>` suffix that
auto mode adds to the run name elsewhere: the line already starts with the round number, so do not
add the suffix here. The Result link is a chat link to the round's `triage.md`. 🔁 marks a round
block wherever it appears; the marker is this skill's own convention.

### What the round block records

The block's Usage line is where an auto run records what the main session itself spends, which no
subagent's row in the spend table covers: its triage, fixes, gates and verification. It holds only
what a tool reports, and a figure is never estimated.

- **Limits.** Each limit's percentage used, before and after the round, where a tool reports the
  account's usage limits ("Throttling against usage limits", above). The readings include anything
  else the account used in that time, so the difference is an upper bound on the round's cost to the
  limit, not the session's own spend. A pause between rounds does not change the line.
- **Context.** Where the same tool reports the session's context window (Claude Code: the desktop
  app's usage tool, whose `context` entry gives tokens used), the window's size before and after the
  round, as `main session context 118k → 131k tokens`. The figure is the size of the context, not
  the tokens spent: each turn reads the whole window again, so spend is larger and no tool reports
  it. Auto-compaction inside the round makes the second figure smaller than the first; say so in the
  line, as `(compacted)`.
- **Nothing reported.** With no such tool, the line reads `- Usage: not reported`, in every round.
  Never leave the line out, and never fill it from the transcript, which is not a record of what was
  spent.

The Usage line is body text only: no front matter field repeats it, and neither the spend table
nor the handover table's Tokens column includes it. They count the subagents' rows.

## 5. When auto mode interrupts

Auto mode avoids questions. Collect every question for the handover, except these five, which stop
the loop and ask at once:

1. **The run folder cannot be written.** Nothing can be recorded, so stop (`SKILL.md` step 4).
2. **The round cap is reached.** Ask whether to run another round, and how many more.
3. **A fix would change behaviour beyond what a comment asked for** — a public API, a migration, a
   feature flag. Ask before making it.
4. **A gate still fails after a fix, and the fix cannot be reverted cleanly.** Report the gate, the
   failure and the fix commit.
5. **A pause would last more than 5 hours** ("Throttling against usage limits", section 4). Only a
   weekly limit makes a wait that long. Name the limit over its pace, its percentage used and the time it
   resets, and ask whether to run the next round anyway or stop.

A panel that stops for a gap the main session can fill — a missing input, a built-in's brief to
capture — is not an interruption: fill the gap and dispatch a new panel.

When the user's answer stops the run, remove every review worktree it made, links first (`SKILL.md`
step 1, "Dependencies in a review worktree").

## 6. Separate work and child sessions

List separate work in the handover by default: each item's comment, why it is separate, and the
branch it would go on.

**Where the harness can start sessions that can ask the user questions**, the handover asks, for each
item, whether to start a child session for it. Never start one without that answer, and record the
answer as a row in `triage.md`. Claude Code: only where the session has tools to start another
session; elsewhere, use the harness's own equivalent, or treat it as unavailable. A child session:

- runs the whole loop on its own branch (and in its own worktree, if the user's instructions say so):
  the change, the gates, the commit, auto-mode review rounds and its own handover;
- shows its own round blocks and handover to the user;
- on handing over, sends the parent session one line: the item, the branch, the last reviewed commit
  and whether it is waiting for approval.

The parent shows each such line in its next update, and records the branch and merge request in the
item's `triage.md` row.

The child's opening prompt carries the comment's text and its `C` number, the run folder it came
from, the branch to create and what it is branched from, the user's gates and commit-message
instructions, the instruction to run `meta-review` in auto mode after committing, and how to message
the parent.

**Where the harness cannot start such sessions**, the user's instructions say whether separate work
goes to a subagent or stays listed. With no instruction, it stays listed. A subagent for separate
work is dispatched at the `standard` tier unless the instructions name another (model from
`SKILL.md` "Models").

## 7. Learning point 1, and `remedies.md`

While triaging and fixing, ask of each comment:

- **Fixed or partly fixed:** what cheaper check would have caught it before review?
- **Passed:** why did the panel raise it? Would an entry stop judges raising it again, or is the
  comment right and the pass wrong?

Propose a remedy where one would work, of one of these kinds, in this order of cost per future run:

1. **lint rule or build config** — runs on every build, with no review tokens;
2. **local instruction or skill rule** — read by every session that writes such code;
3. **`settled.md` entry** — read by every judge and synthesis, and stops a comment being raised;
4. **`blind-spots.md` entry** — adds a check the Blind spots judge works through on every run;
5. **issue on the meta-review repository** — changes the skill itself, for every user.

Before proposing, read the `remedies.md` files of earlier runs under the artefact root, and do not
propose again anything already declined there.

Give the proposals, and every later decision on them, to the recorder (section 2), which writes them
to `remedies.md` in the run folder.

### The `remedies.md` format

Rows are sorted by cost per future run and numbered `L01`, `L02`, … in that order. Effectiveness is
its own column: how much of the case the remedy would catch. The YAML front matter
([`run-files.md`](run-files.md)) counts the rows by decision; update it in the same edit as any row's
Decision.

```markdown
---
schema: "meta-review-remedies/1"
run: "meta-review-PROJ-123-mr1-abc1234def-1"
decisions:
  pending: 1
  applied: 0
  drafted: 1
  declined: 1
  deferred: 0
---

# Remedies — <RUN_NAME>

| #   | Point | Source                                     | Kind                      | Proposal                                                          | Cost per future run   | Effectiveness                      | Decision            | Where it went                       |
| --- | ----- | ------------------------------------------ | ------------------------- | ----------------------------------------------------------------- | --------------------- | ---------------------------------- | ------------------- | ----------------------------------- |
| L01 | 1     | [C01](aggregate-by-priority.md#C01) fixed  | lint rule or build config | Enable `no-non-null-assertion` for `src/`.                        | none at review        | every case in linted files         | drafted 2026-11-04  | `remedy-L01.md`, lint merge request |
| L02 | 1     | [C04](aggregate-by-priority.md#C04) passed | `settled.md` entry        | Ordering of imports within a group: the formatter decides.        | a few lines per judge | every case the entry's words match | declined 2026-11-04 | —                                   |
| L03 | 2     | escaped                                    | `blind-spots.md` entry    | Check callers outside the diff when a hook's return type changes. | one check per run     | changes to shared hooks only       | pending             | —                                   |
```

- **Point** is 1 (during fixing) or 2 (after `outcome.md`, added by outcome labelling).
- **Source** names the comment, as a link, and its disposition, or the outcome finding (escaped
  defect, fix no judge raised, passed comment fixed anyway).
- **Decision** is `pending`, `applied`, `drafted`, `declined` or `deferred`, with the date.
- **Where it went** is the file changed, the draft's path, or the merge request or issue.

**Nothing is applied without approval, and rows are approved one by one.** A remedy inside the user's
own configuration (an instruction, a skill rule, a `settled.md` or `blind-spots.md` entry) is applied
when its row is approved. A lint rule that needs a merge request, and an issue on the meta-review
repository, are only drafted: write the draft to `remedy-L<nn>.md` in the run folder, and give its
path to the recorder for the row. Declined rows stay in the file, so they are not proposed again.

## 8. The handover

Hand over when the last reviewed tree and message equal what would be pushed (section 4), or when an
interruption needs the user. Before a handover that finishes the run, remove every review worktree
the run made, links first (`SKILL.md` step 1, "Dependencies in a review worktree"). The handover
holds, in this order:

1. **The rounds**: one table of the run, a row per round, printed by a script. The table is the
   default. The user can ask for the per-round comment tables instead, by an argument
   (`comment tables`) or a standing instruction. Read only the file for the format in use, and
   follow it: [`handover-table.md`](handover-table.md) for the table, or
   [`handover-comments.md`](handover-comments.md) for the comment tables. If the script fails,
   `handover-table.md` sends you to `handover-comments.md`.
2. **Questions for the user**: every comment marked for the user, every collected question, and the
   run name if it needs correcting.
3. **Separate work**: the list from section 6, and, where the harness can start child sessions, the
   question for each item.
4. **The Learning table**: the `pending` rows of `remedies.md`, with their numbers, kind, proposal,
   cost and effectiveness, for approval one by one.
5. **A Quick panel to save**, once per session: when the project has no `quick.md` and the user's
   instructions had auto mode run a Quick panel other than the default, offer to save that panel as
   `quick.md` (`SKILL.md` step 3).
6. **What is asked**: when the run is finished, say that the commit is ready to push, with the
   branch, the SHA of the last synthetic squash commit, and the merge request or pull request (or
   the run name's slug when there is none). Then ask the user to say when the push is done, unless
   something else records the Pushed SHA, so the session can record it and propose outcome
   labelling. Do not ask for approval to squash and push, and do not offer to. When an interruption needs a decision, ask for that decision. After a second
   message-only round (section 4), say here that the last reword was not reviewed by a judge.

Each answer the user gives at the handover goes to the recorder as a row for the round's `triage.md`
(section 2). The user squashes and pushes. When the user says the push is done, giving or implying the
pushed SHA, check that the pushed commit is the one the last round reviewed (below), then have the
recorder update each `triage.md` header's Pushed SHA and commit cells, and propose outcome labelling
as `SKILL.md` step 6 does for the user's own commit.

**The pushed commit is the reviewed one** when either:

1. its tree is the reviewed commit's tree: `git rev-parse <pushed>^{tree}` equals the last round's
   `reviewed.tree`; or
2. it makes the same change on a different base, as a push after `git rebase origin/<main branch>`
   does: the patch IDs of the two commits are equal. The reviewed commit is the last round's
   synthetic commit. Take each patch ID as the first field of:

   ```bash
   git --no-pager diff-tree -p --no-color <sha> | git patch-id --stable
   ```

   `diff-tree` compares the commit with its first parent and, unlike `git diff`, does not detect
   renames, so a commit that renames a file gets the same patch ID from every tool that uses this
   form. `--no-color` and `--no-pager` matter where the user's git config forces colour or a pager:
   colour codes change the patch ID, and a pager can leave `git patch-id` nothing to read, so both
   sides come out empty and appear to match.

Any edit to the change alters the patch ID, so a clean rebase passes and a changed commit does not;
a rebase that resolved a conflict also fails. An empty patch ID on either side is not a match. When
neither holds, record nothing: tell the user the pushed commit differs from the one reviewed, and ask
whether to record it anyway or to review it in another round.

A Pushed SHA cell that already holds a SHA was recorded by something else: leave it as it is, and
treat the push as recorded. When the user's standing instructions ask the session to squash and
push, do so as section 3 says once they are met.
