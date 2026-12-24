# Auto mode

- [4. Triage, fixes and handover](#4-triage-fixes-and-handover)
- [Auto mode](#auto-mode-1) · [A minimal standing instruction](#a-minimal-standing-instruction) · [A fuller standing instruction](#a-fuller-standing-instruction) · [Variants](#variants)
- [The handover](#the-handover)
- [Re-reviews and the synthetic squash commit](#re-reviews-and-the-synthetic-squash-commit)

## 4. Triage, fixes and handover

In manual mode the run ends with the report, unless you ask for triage. Triage then writes
`triage.md` and lists the fix it proposes for each comment, and makes no fix commit until you say
which to apply; the next round is proposed, not started. In auto mode the main session carries on,
following [`after-review.md`](../skills/meta-review/after-review.md):

- The main session triages every comment except praise as fixed, partly fixed, separate work, passed, or for you.
  Each comment's claim goes to its own `verifier` subagent, in parallel, which reads the cited lines
  and returns CONFIRMED or REFUTED; the main session decides from that verdict. A pass that rests on
  an agreement needs a written source; without one it becomes a question for you. Each round's
  dispositions go in `triage.md` in the run folder, with who decided each, written by a fresh
  recorder subagent from the main session's decisions.
- The main session makes fixes as `fixup!` or `amend!` commits and re-runs your gates after each.
  The next round's judges get the latest gate results and do not run the gates themselves.
- The main session re-reviews until the last reviewed tree and message are what would be pushed.
  Each re-review reviews a synthetic squash commit (see [Re-reviews and the synthetic squash
  commit](#re-reviews-and-the-synthetic-squash-commit)), with the commit-message judges, plus
  `code-review` when files changed; the final round runs the full Quick panel, unless only the
  commit message has changed since code judges last ran. A second message-only round is not followed
  by a third: its fixes are applied and the handover says the last reword was not reviewed by a
  judge. Judge scoring runs once, in the first quick round, and later rounds reuse its result; it
  also chooses each round's judges from your run data (see [Choosing judges](choosing-judges.md)),
  and the chat shows a line for each judge it adds to or drops from a round position, which the
  round's Panel line repeats and `meta-review.md` records; a
  round whose judges are all in the message group uses a shorter synthesis method. Each round ends
  with a short round block in chat, whose Usage line records what a tool reports of the main
  session's usage, or "not reported". Rounds stop at 5 unless you set another cap.
- Where a tool reports your plan's usage limits, auto mode throttles itself against them (see
  [Why auto mode throttles itself](design-decisions.md#why-auto-mode-throttles-itself)). Before each round after the
  first, it adds the round's estimated cost to each limit's usage. Past 50%, if that total is more
  than the share of the limit's window that has passed, it posts a message starting
  `⏸️ Pausing meta-review` with the time it will resume, and waits. If you write to the session
  while it waits, it stays paused until you ask it to resume. Start a run with `no throttling` to
  turn throttling off. If your standing instructions turn it off, `with throttling` turns it back on
  for one run.
- The main session asks you nothing until the handover, except when the run folder cannot be written, the round cap
  is reached, a fix would change behaviour beyond what a comment asked for, a gate still fails
  after a fix that cannot be reverted cleanly, or a pause would last more than 5 hours.
- The handover shows a table of the rounds ([the handover](#the-handover)), your questions, any
  separate work and proposals for cheaper checks (the Learning table, from `remedies.md`). It ends by saying the commit is ready to push,
  with the branch, the SHA of the last synthetic squash commit, and the merge request or pull
  request, and asks you to say when the push is done, unless something else records the pushed SHA
  in `triage.md`. The session does not ask for approval to
  squash and push: you squash and push. When you say the push is done, the session checks that the pushed
  commit has the reviewed tree, or the same patch ID after a rebase onto a newer main branch,
  records the pushed SHA in each `triage.md` and proposes outcome labelling. Your answers at the handover are recorded in `triage.md`. The
  [standing instruction examples](#variants) can restore the approval question or add commands for
  reviewing the change.

Comment numbers in `triage.md`, `remedies.md` and `outcome.md` are links to the comment in the
aggregate, through an anchor synthesis writes above each heading.
[`scripts/link-comments.mjs`](../skills/meta-review/scripts/link-comments.mjs) adds any anchor synthesis left out, turns
plain numbers and references such as "round 1's C04" into those links, fills the Judge column of the
Comments table in `triage.md` with the judges that raised each comment, and with `--check` lists any
it could not link or fill.

## Auto mode

`meta-review auto` runs the whole loop from choosing the panel to the handover with no questions
along the way (see [4. Triage, fixes and handover](#4-triage-fixes-and-handover)). Anything can
invoke it: you, a standing instruction, or another skill. `meta-review.md` records that the run was
automatic and what invoked it.

The companion skill `auto-meta-review` sets a standing trigger for the rest of a session: when to run
`meta-review auto`, and with what round cap. The trigger skill reviews nothing itself and costs almost no context
until a review is due. Invoke it at the start of a session, or have a standing instruction do so.

Auto mode throttles itself against your plan's usage limits, where a tool reports them (see
[4. Triage, fixes and handover](#4-triage-fixes-and-handover)). Add `no throttling` to the arguments
to turn throttling off for a run, for example `meta-review auto no throttling`. If your standing
instructions turn throttling off, `with throttling` turns it back on for one run. Both work the same
way through `auto-meta-review`.

The handover opens with one table of the run, a row per round. Add `comment tables` to the arguments
to get a comment table for each round instead, for example `meta-review auto comment tables`, or
ask for them in your standing instructions. Both work the same way through `auto-meta-review`.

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
  the gates after each. I squash them with autosquash before pushing.
- Before a re-review in which the message changed, redo the writing steps of `<commit-message skill>`.
- Separate work goes on its own branch, in its own worktree, and runs this same loop. A subagent
  takes it, or a child session if I agree for that item.
- Do not review a commit while a merge request below it in the stack could still change it.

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

**Squash and push on approval.** The default handover says the commit is ready to push and leaves
the squash and push to you. To have the handover ask for approval instead:

```markdown
At handover, ask me to approve squashing and pushing. When I approve, squash the fix commits with
autosquash, re-run the gates, and push.
```

The instruction restores the earlier behaviour: the session squashes and pushes only after you
approve, then records the pushed SHA.

**Show the commands for reviewing the change.** The default handover gives no git commands. To have
it show four:

```markdown
At handover, give these four commands in fenced blocks, and save the original commit message to the
run folder for the last one:

- `git show <original sha>`
- `git log -p <original sha>..HEAD`
- `git show <last synthetic sha>`
- `git diff --no-index --word-diff <original message file> <run folder>/squash-message.txt`
```

The instruction shows the original commit, the fix commits, both together as they would be pushed,
and the word diff of the two messages. Add "leave out the last command when the message did not
change" if you do not want a diff of identical files.

## The handover

The handover opens with one table of the run, printed by
[`scripts/handover-table.mjs`](../skills/meta-review/scripts/handover-table.mjs) from the run
folders, so the numbers are read from the files and not retyped. The script runs no git command: it
reads the front matter of each round's files and the message files, and prints one row per round,
oldest first, and a bold total row when there is more than one round. The example is the table for
three rounds of a made-up ticket, PROJ-123, with the links left out:

```markdown
| **Commit** |  |  |  | **Review** |  |  |  |  |  |  | **Triage** |  |  | **Cost** |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Started** | **Commit** | **Message** | **Files/Added/Removed** | **Comments** | **Issues** | **Suggestions** | **Nits** | **Questions** | **Praise** | **Judges** | **Triage** | **Passed (before)** | **Separate** | **Tokens** |
| Dec 15 09:12 | `ac4d8ea27b` | Add the widget list to the dashboard | 3  +60  −31 | 9 | 0 | 3 | 2 | 1 | 3 | 7 | 6 | 2 | 1 | 517k |
| Dec 15 09:48 | `5e17c0d9b2` | Add the widget list to the dashboard | 4  +71  −33 | 6 | 0 | 1 | 1 | 1 | 3 | 7 | 3 | 2 (1) | 0 | 640k |
| Dec 15 10:21 | `9d20f4e816` | Add the widget list to the dashboard | 4  +71  −33 | 2 | 0 | 0 | 0 | 0 | 2 | 2 | 1 | 1 (1) | 0 | 1.05M |
| **Total** |  |  |  | **17** | **0** | **4** | **3** | **2** | **8** | **16** | **10** | **5 (2)** | **1** | **2.21M** |

A blank cell means the file has not been made yet. "?" means the file exists but does not record the number. In Passed (before), the number in brackets was passed in an earlier round.
```

Each number links to a fixed section heading of that round's files: Comments and each kind to the
kind's section of `aggregate-by-priority.md`, Judges to "Where the combined review came from" in
`meta-review.md`, the Triage numbers to the Comments section of `triage.md`, and the Outcomes numbers
to Per judge in `outcome.md`, and Tokens to "Total spend, by model" in `meta-review.md`. For example, round 1's Suggestions cell is:

```markdown
[3](meta-review-PROJ-123-add-widget-ac4d8ea27b-1/aggregate-by-priority.md#suggestions)
```

A blank cell means the file the cell reads has not been made yet. A `?` means the file exists but
does not record the number, as in an `outcome.md` that is still pending. The Outcomes group
(Fixed, Not fixed, Unclear, Excluded praise and Excluded lint) appears after outcome labelling,
because it reads `outcome.md`; a group appears only when at least one round has its file. The Cost
group is the round's Tokens, from `meta-review.md`, so it is there before labelling.
In Passed (before), the number in brackets is how many of the round's passed comments were already
passed in an earlier round. A key under the table says so, as the example shows.

With `comment tables`, the handover shows instead the comment table of each round, under its own
heading. Each comment is a row, with its judges, where it applies, and what was done about it:

```markdown
# Meta Review Summary — PROJ-123-add-widget-3b6f0aa1c4-2

| Comment<br>Judges | Where<br>Comment                            | Fix                                              |
| ----------------- | ------------------------------------------- | ------------------------------------------------ |
| C01 🙋‍♂️<br><br>J3★ J4  | `WidgetList.tsx:41`<br>Empty list not shown | Fixed: the list now renders an empty-state row   |
| C02 🙈<br><br>J2        | Commit message<br>Body restates the diff    | Passed: the repository's skill asks for the body |

- [Aggregate](working/meta-review-PROJ-123-add-widget-3b6f0aa1c4-2/aggregate-by-priority.md)
- [Meta-review](working/meta-review-PROJ-123-add-widget-3b6f0aa1c4-2/meta-review.md)
- [Triage](working/meta-review-PROJ-123-add-widget-3b6f0aa1c4-2/triage.md)
```

The comment tables are also the fallback when the script fails.

## Re-reviews and the synthetic squash commit

After fix commits, nothing on the branch is the commit you would push: that only exists once the
`fixup!` and `amend!` commits are squashed, and the skill leaves the squash to you. So every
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
