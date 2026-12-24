---
name: meta-review
description: Run several reviewers — skills or bare prompts — over the same commit in parallel, store each verbatim, then compare them in a meta-review that shows at a glance which found problems worth the tokens it used. With the `auto` argument, also triages every comment, makes fix commits, re-reviews until the reviewed tree and message are what would be pushed, and hands over. Use when the user wants a change reviewed by more than one reviewer, asks to compare review skills, or asks which review skill is worth running, or when a standing trigger calls for an auto-mode review.
---

# Meta-review

<!-- toc: none -->

Several reviewers — Judges — over one commit, in parallel. Step 3 settles the judge panel and the
documents to write: by default `meta-review.md`, which judge found problems worth the tokens it
used, and a curated set of comments ready to post back to the code review; optionally every comment
unabridged, just the disagreements, or a one-line index.

The comparison is the point. A single review tells you about the code; running four tells you about
the reviewers — but only if they all saw exactly the same thing and their cost is recorded.

## Manual and auto mode

**Manual mode** is the default. The main session runs steps 1 to 3, including step 3's confirmation
question, then dispatches the `meta-review:meta-review-panel` subagent (step 4), which runs the judges, the
transcript checks and synthesis. A manual run ends with step 6's report, unless the user asks for
triage.

**Auto mode** runs when `auto` is among the skill's arguments, whoever invoked it: the user, a
standing instruction, or another skill such as `auto-meta-review`. The main session asks no step 3
question; it chooses the panel itself and says which and why. After the panel returns, it carries
on through triage, fixes, further rounds and the handover in [`after-review.md`](after-review.md).
The main session makes every triage decision; a fresh `meta-review:meta-review-recorder` subagent
writes them into `triage.md`, `remedies.md` and `outcome.md` each time (`after-review.md` section 2).
`meta-review.md` records that the run was automatic and what invoked it. Auto mode starts from an
existing commit: the gates and the commit itself belong to the user's own instructions and
commit-message skill. A round cap given in the arguments (for example `auto cap=8`) overrides the
default in `after-review.md`. `no throttling` or `with throttling` in the arguments turns throttling
against the plan's usage limits off or on for the run, overriding the user's standing instructions
(`after-review.md` "Throttling against usage limits"). `comment tables` in the arguments makes the
handover show a comment table for each round instead of the default table of rounds, for the run
(`after-review.md` section 8).

Every round is a fresh invocation of this skill and a fresh panel subagent. Never run a round from
this file's text as it was loaded for an earlier round: re-invoke the skill, so the current files are
read.

## Settings, models and harnesses

### Settings

A project can change three things, each in a file under `<project-root>/.claude/meta-review/`, or in
the user's own instructions, which win where the two differ:

- **Artefact root** — the folder under which run folders are written. Default: `working/` under the
  main worktree root (`dirname "$(git rev-parse --path-format=absolute --git-common-dir)"`), so run
  folders outlive any linked worktree. Set it in `config.md` as `- Artefact root: <path>`, relative to
  the main worktree root or absolute. Every file in this skill that says "the artefact root" means
  this folder.
- **Outcome summary** — when the skill writes `outcome-summary.md` (see
  [`judge-scoring.md`](judge-scoring.md)): `offer` (the default: offered after outcome labelling),
  `always` (written after every outcome labelling) or `never`. Set it in `config.md` as
  `- Outcome summary: <offer | always | never>`.
- **Quick panel** — the judges "quick" runs, in `quick.md` (step 3).

`config.md` is a `# Meta-review settings` heading followed by those bullets; a missing file or bullet
means the default.

### Models

The skill names models by tier, so that it keeps working when newer models are released and when a
harness other than Claude Code runs it:

| Tier       | Meaning                                   | Claude Code, 2026-11 |
| ---------- | ----------------------------------------- | -------------------- |
| `frontier` | the most capable model the harness offers | `fable`              |
| `strong`   |                                           | `opus`               |
| `standard` |                                           | `sonnet`             |
| `light`    | the smallest and cheapest                 | `haiku`              |

This table is the one place the mapping lives; every other file names a tier and refers here. The
agent running the skill maps each tier to the newest model of the matching class that its own harness
offers, and shows the user those familiar model names in tables, never the tier names. A different
harness, or a newer model line, needs its own mapping: work the tiers out afresh instead of copying
the Claude Code column. Keep the tier next to each name in your own notes, because files record it
(see "Recording the model" in [`panel.md`](panel.md)).

**Every agent dispatch names its model**, including the support agents: the search, panel,
judge, synthesis, verifier, recorder and labelling agents. Claude Code: pass the Claude Code column's value as
the Agent tool's `model`; some configurations refuse a dispatch without one. Elsewhere, use the
harness's own way of choosing a subagent's model, or note that it has none.

### What only Claude Code does

Parts of this skill rely on Claude Code mechanics. Each is labelled "Claude Code:" where it is used,
with what to do elsewhere: the agent definitions and their `disallowedTools`, subagent transcript
files and the check that reads them, the guard on a subagent writing `report.md`, a judge's use of the
Skill tool, chat links relative to the session's working directory, and child sessions.

### Script paths

Commands in this skill's files run scripts as `${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/...`.
`${CLAUDE_PLUGIN_ROOT}` is the plugin's install folder, two levels above this skill's folder. A file
read with the Read tool shows the variable unexpanded, and the shell may not set it: replace it with
that folder's absolute path before running the command. Give subagents the absolute path, never the
variable.

### Front matter in run files

Every file a run writes for scripts to read — `meta-review.md`, each judge file, `triage.md`,
`outcome.md` and `remedies.md` — starts with YAML front matter that repeats the values its body
states, as ids, enumeration values, integers, SHAs, dates and booleans, never free text. The agent
that writes a file's body writes its front matter, and a value not yet known is `null` until it is.
[`run-files.md`](run-files.md) lists every field, who writes it and when, and points to a JSON Schema for
each file.

## 1. Pin one SHA, and make it reachable

First, read the version of the meta-review plugin that is running, so every document the run writes
records it. The plugin's version is the `version` field of `.claude-plugin/plugin.json` in the plugin
folder ("Script paths" says how to find it: two levels above this skill's folder). If the plugin
folder is inside a git checkout (`git -C <plugin folder> rev-parse --show-toplevel` succeeds),
also record the last commit that touched the plugin and whether it has uncommitted changes:

```bash
git -C <plugin folder> log -1 --format=%h -- .
git -C <plugin folder> status --porcelain -- .      # any output means uncommitted changes
```

The result is one line, `**Meta-review:** <version>`, with the checkout details appended in
parentheses when there is a checkout: `**Meta-review:** 0.1.0 (abc1234, uncommitted changes)` or
`**Meta-review:** 0.1.0 (abc1234)`. An installed copy has no checkout, so it reads
`**Meta-review:** 0.1.0`. A plugin folder that is not a checkout, with no readable `plugin.json`, reads
`**Meta-review:** unknown`. Front matter records the same line as `meta_review`
([`run-files.md`](run-files.md)). Pass the line to the panel (step 4); the run's documents copy it
([`panel.md`](panel.md), [`synthesis.md`](synthesis.md), [`after-review.md`](after-review.md),
[`outcome-labelling.md`](outcome-labelling.md)).

Every reviewer must see the **same commit and the same range**. Amending or rebasing mid-review means
reviewer 4 reads different code from reviewer 1, and the table compares nothing.

```bash
git rev-parse --short <sha>         # the abbreviation git itself trusts for this repo
git rev-parse <sha>                 # resolves?
git log --oneline -1 <sha>
git rev-parse <sha>^ | cut -c1-12   # the fixed point: usually the main branch commit it sat on
git diff --stat <fixed-point>...<sha> | tail -1
```

In a round after the first, the commit to pin is a synthetic squash commit, built as described in
"Rounds after the first" below.

### Naming the run

Every document the run writes is titled with a **run name** that says which piece of work the SHA
belongs to, because one ticket or issue is often several commits and several merge requests or pull
requests:

- `<TICKET> — <SLUG> — <SHA>`, for example `PROJ-123 — MR2 B — abc1234def`;
- `<TICKET> — <SHA>` when the rule below adds no slug;
- `<SLUG> — <SHA>` when there is no ticket or issue id.

`<TICKET>` is the ticket or issue id written as its tracker writes it (`PROJ-123`, upper case).
`<SHA>` is the short SHA from above; in a later round, the branch `HEAD` the synthetic commit was
built from. Take `<SLUG>` from the branch the commit is on (the branch the request names, or
`git branch -a --contains <sha>`):

1. Drop your user prefix and the ticket prefix: `user/proj-123-mr2-b-short-description` becomes
   `mr2-b-short-description`.
2. If your branches use a merge request slug — `mr` and a number, optionally a hyphen and one letter,
   followed by a hyphen or the end (`mr2`, `mr2-b`) — and what remains starts with one, the slug is
   that part, displayed in upper case with a space in place of the hyphen: `MR2 B`. The convention is
   optional; without it, go to rule 3.
3. Otherwise the slug is the rest of the branch name (the short description), but only when the
   ticket already has more than one branch, or an earlier run folder for the ticket was made from a
   different branch. Otherwise leave the slug out and name the run by ticket and SHA alone. With no
   ticket, the short description is always the slug, because nothing else would identify the work.
4. With no branch, or several branches that give different slugs, leave the slug for the user to give
   in step 3.

In auto mode, the run name ends with a space, an em dash, another space and `round <N>`, where
`<N>` is the round number from 1 up to the round cap: `<TICKET> — <SLUG> — <SHA> — round <N>`, for
example `PROJ-123 — MR2 B — abc1234def — round 1`, and `PROJ-123 — MR2 B — def5678abc — round 2` in
the next round. A multi-round run's handover shows one comment table per round, each under a
`# Meta Review Summary — <RUN_NAME>` heading, and the SHA alone does not tell the rounds apart.
The suffix goes on the form without a slug or without a ticket too: `<TICKET> — <SHA> — round <N>`,
`<SLUG> — <SHA> — round <N>`. A run not in auto mode keeps the forms above, with no suffix. Earlier
runs, named before the suffix existed, have none either, so anything that reads a run name back
accepts both.

The **run folder** is the run name, without any `round` suffix, made safe for a path, prefixed
`meta-review-` and suffixed with the round number `<N>`: `meta-review-<TICKET>-<slug>-<SHA>-<N>`,
for example `meta-review-PROJ-123-mr2-b-abc1234def-1`. The ticket keeps its case; the slug is lower
case with hyphens. With no ticket: `meta-review-<slug>-<SHA>-<N>`. Earlier runs may still be in the
older form `meta-review-<SHA>-<N>`. Run folders go under the artefact root ("Settings").

Step 3's confirmation question shows the run name on its first line, above the Judges table, so the
user can correct it before any judge runs. In auto mode the name appears in the round block (see
[`after-review.md`](after-review.md); its first line leaves the `round` suffix off, because the line
already starts with the round number) and the user corrects it at handover. The name then goes into
every judge file's title, the synthesis brief and outcome labelling.

**If the branch has moved on since the commit was reviewed** — a later amend, a rebase — do not
review the new tip and call it the same. Put the old commit in a detached worktree and point the
reviewers there:

```bash
git worktree add --detach <worktree-dir>/<ticket>-review-<short-sha> <sha>
```

Put it wherever this repo already keeps worktrees — `git worktree list` shows the convention. A
commit that no branch points at is still reachable from the reflog for ~90 days, so this works long
after the branch has been force-pushed past it. Link its dependencies and remove it as "Dependencies
in a review worktree" below says.

### Dependencies in a review worktree

A new worktree has no installed dependencies, so a judge reviewing in one cannot read the source of
the libraries the code calls. Straight after every `git worktree add` in this skill, link the
installed `node_modules` folders of the checkout the session works in:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-dependencies.mjs link <checkout> <review worktree> \
  <fixed point> <sha> --out <run folder>/dependencies.json
```

The script considers only the lockfile folders that govern a file the diff changes: each file in
`git diff --name-only <fixed point> <sha>` belongs to the deepest folder at or above it that holds
an npm, Yarn or pnpm lockfile at `<sha>`. Of those, it links each `node_modules` whose lockfile has
the same content in the checkout as at `<sha>`, and skips the rest. Folders the diff does not touch
are neither linked nor listed. It prints JSON listing the folders linked and the folders skipped,
each with its reason, and writes the same to `dependencies.json` in the run folder, creating the
folder if step 4 has not yet; if step 3 changes the run name, move the file with the folder. Pass
the skipped folders to the panel with the worktree path (step 4), so judges know where no packages
are installed.

**When the run makes no review worktree** — the judges review in the checkout itself, because the
pinned commit is the checkout's clean `HEAD` — write `{"where":"checkout"}` to
`<run folder>/dependencies.json` when step 4 creates the run folder. The panel's
`write-front-matter.mjs` copies the file into `meta-review.md` ([`run-files.md`](run-files.md),
`reviewed.dependencies`), so that a run that linked dependencies can be told apart from one that
did not.

**Remove the links before removing the worktree**, on every path that removes one: when the
comparison is done, at the handover, when the user stops the run at an interruption, and when a
failure stops it. Keep a review worktree until then, because triage verifiers read the reviewed tree.

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/link-dependencies.mjs unlink <review worktree>
git worktree remove <review worktree>
```

`unlink` removes only the links, never the folders they point to. A worktree removed with its links
still in place could have the removal follow a link into the checkout and delete its installed
packages. If `unlink` exits 1, leave the worktree in place and report its path and the error.

### Rounds after the first: the synthetic squash commit

After fix commits (`fixup!` and `amend!`, see [`after-review.md`](after-review.md)), what would be
pushed is the squash of the reviewed commit and its fixes, not any commit on the branch. Every round
after the first reviews that squash, built without touching the branch, so judges review it exactly
as they would a first-round commit: the normal diff command and `git log -1 --format=%B <sha>` for
the message. The fix commits stay on the branch as the record of what each fix contained.

The range from the fixed point to `HEAD` must hold one original commit and its fix commits. If it
holds more than one commit that is neither `fixup!` nor `amend!`, stop and ask the user which commit
is under review; auto mode's own fixes never produce such a range.

1. **Name the run after `HEAD`** (the latest fix commit), so the run folder sits with a commit that
   exists on the branch. Create the run folder and run step 4's write check first.
2. **Write the message that squashing would produce** to `squash-message.txt` in the run folder: the
   replacement message of the latest `amend!` commit in the range — its message without the first
   line (`amend! <subject>`) and the blank line after it — or, with no `amend!` commit, the original
   commit's message. `fixup!` commits contribute nothing to the message.

   ```bash
   git log --format='%H %s' <fixed point>..HEAD      # the squashed commits
   git log -1 --format=%B <latest amend! sha> | tail -n +3 | git stripspace > <run folder>/squash-message.txt
   git log -1 --format=%B <original sha> | git stripspace > <run folder>/squash-message.txt   # with no amend!
   ```

   `git stripspace` removes the trailing blank line that `%B` adds, which `git commit-tree` would
   otherwise keep, so the message matches the one `git rebase --autosquash` produces.

3. **Build the synthetic commit, and keep it and `HEAD` reachable** with two local refs and a bundle:

   ```bash
   git commit-tree 'HEAD^{tree}' -p <fixed point> -F <run folder>/squash-message.txt   # prints the synthetic SHA
   git update-ref refs/meta-review/<run folder name>/squash <synthetic sha>
   git update-ref refs/meta-review/<run folder name>/head HEAD
   git bundle create <run folder>/commits.bundle \
     refs/meta-review/<run folder name>/squash refs/meta-review/<run folder name>/head ^<fixed point>
   ```

   The refs are local: never push them. They are removed with the run folder
   (`git update-ref -d refs/meta-review/<run folder name>/squash`, and the same for `head`).

4. **Pin the synthetic SHA.** Every judge reviews this SHA, against the same fixed point as the
   first round. Its tree is `HEAD`'s, so a clean worktree at `HEAD` serves for reading files, and
   the round's `dependencies.json` is `{"where":"checkout"}`; if the worktree has uncommitted
   changes, add a detached worktree at the synthetic SHA, and link its dependencies ("Dependencies
   in a review worktree").

5. **Record a Reviewed as block**, passed to the panel for `meta-review.md` and copied into the
   `triage.md` header:

   ```markdown
   **Reviewed as:**

   - Synthetic commit: `<synthetic sha>`, tree `<tree sha>`, parent `<fixed point>`
   - Built from `HEAD`: `<head sha>`
   - Squashed: `<sha>` <subject>; `<sha>` fixup! <subject>; `<sha>` amend! <subject>
   - Refs: `refs/meta-review/<run folder name>/squash`, `refs/meta-review/<run folder name>/head`
   - Message: [`squash-message.txt`](squash-message.txt); objects: `commits.bundle`
   - Rebuild in a fresh clone:
     `git fetch <run folder>/commits.bundle 'refs/meta-review/<run folder name>/*:refs/meta-review/<run folder name>/*'`
   ```

In the first round there is nothing to squash and no Reviewed as block: the pinned commit is the
commit on the branch.

### Reviewing uncommitted changes

`git stash create` produces a real commit SHA from the working tree and the index, without touching
either or the shared stash list. Never use `git stash push` or `git stash save` for this.

```bash
git worktree add --detach <worktree-dir>/<ticket>-review-uncommitted $(git stash create)
```

The worktree's `HEAD` keeps that commit reachable. A `git stash create` commit is otherwise dangling
— never added to the stash reflog — and eligible for garbage collection. Link the worktree's
dependencies as for any review worktree ("Dependencies in a review worktree").

### Checking for a superseded or merged commit

**If the request names an exact commit or SHA, treat it as pinned** and go straight to the worktree
and stash steps above.

**Otherwise** — "this branch", "the latest" — resolve it, then check **once, yourself**, before asking
anything else: has it already been superseded or merged under a different SHA?

```bash
git cherry origin/<main branch> <resolved-sha> <fixed-point>   # a leading "-" means already upstream
git log --oneline origin/<main branch> | rg -F "<subject line>"  # an amend or rebase can land under a different SHA entirely
```

**If the check is clean, say nothing about it** and go on to step 2.

**If it finds something** — a newer version already merged, the branch moved on — fold it into step
3's confirmation questions, in the same round. A superseded commit changes who the review is
addressed to and whether anything can still be amended. In auto mode, carry on and put it among the
handover's questions for the user.

**The check happens once, here.** No judge and no synthesis subagent repeats it: each is handed a
worktree pinned to a SHA and told not to look at git history or branch status.

## 2. Find every reviewer available

Reach for reviewers that disagree about _what a review is_. Start from the ones below, then **look for
others** — a house review skill your team already has, if any, is a common one to find this way —
this list is what was installed when the skill was written, not a closed set.

The main thread does not search or read frontmatter itself. Spawn **one subagent** at the `light`
tier (model from "Models"), give it the search commands and the classification table below as its
brief, and have it return one table row per reviewer found:

| Name | Kind | Group | Brief | Depends on | Fans out | Description |
| ---- | ---- | ----- | ----- | ---------- | -------- | ----------- |

- **Name** — the skill, command or prompt name.
- **Kind** — plain skill, forked skill, slash command, built-in or prompt.
- **Group** — what the reviewer reviews, from what it reads and does:
  - `message` — the commit message, checked against the diff;
  - `lint` — runs a linter or formatter, or applies fixed mechanical rules, with no judgement;
  - `code` — everything else.
- **Brief** — the path to the brief, or "built-in: capture needed", or "built-in: cached at `<path>`".
- **Depends on** — every folder outside the brief's own that the brief tells its reader to use: the
  folder of each skill it says to invoke or load (`review-commit-message` names
  `commit-message-criteria`), and the folder of any file it points to outside its own. "none" if
  there are none.
- **Fans out** — whether the reviewer spawns its own sub-agents, and into which parts; otherwise "no".
- **Description** — one line.

Then, for every row with a brief file, the subagent runs
[`scripts/check-references.mjs`](scripts/check-references.mjs) over the brief's folder and its
**Depends on** folders, and returns any `missingFolders` and `missing` paths with the rows. A path
under `maybeRepository` may be meant for the repository under review, so it is not reported.

The main thread builds step 3's table from those rows alone and reads no skill file in this step.

**Run history, by the same subagent.** No separate scoring subagent runs. The search subagent also
scores the judges: its brief tells it to read [`judge-scoring.md`](judge-scoring.md) itself, and gives
it the artefact root ("Settings"), the project root, the current run folder, the Quick default bullet
from step 3 and today's date. It runs [`scripts/score-judges.mjs`](scripts/score-judges.mjs), which
reads the settled `outcome.md` files already on disk, and the project's `outcome-summary.md` or the
skill's seed when those are few. The scoring dispatches nothing, requests nothing and changes
nothing, and the subagent returns, after the search rows, the Quick bullet (the Quick set less the
judges the run data does not support), the Quick set's cost estimate, two counts — the settled
outcome reports found, and the previous meta-review runs found — where the figures came from, and
the panel-change lines the script printed. Both counts, and the outcome reports ranked, cover the
same scope: every run folder under the root, across all tickets, other than the current one. Run
folders are `meta-review-<TICKET>-<slug>-<SHA>-<N>/`, or the older `meta-review-<SHA>-<N>/`; a folder that
contains judge files `J<n>-*.md` counts as a run even if named differently. If no earlier run folder
exists, the script still ranks from the summary or the seed, and both counts are 0.

**In auto mode, skip scoring here.** With no question to show, the counts and estimates have no
reader in the main session; the panel subagent runs scoring itself in the first round whose chosen panel
is "quick", and later rounds reuse that result ([`panel.md`](panel.md)). A later round in the same session may reuse the search rows from
the first round instead of searching again.

**Panel changes, in chat.** The scoring output has one line for each judge added to or dropped from
a round position's panel since the last run, and a flag line the first time any judge crosses the
removal threshold ([`judge-scoring.md`](judge-scoring.md) rule 20). Show every such line in chat
when the round starts. In manual mode, that is above step 3's question, where the Quick bullet
already leaves out a dropped judge. In auto mode the first quick round's lines arrive with the
panel's reply (its `Panel changes:` line), so show them as soon as the panel returns, before
anything else; in a later round, read the earliest `scoring.json` of the earlier rounds before
dispatching, and show the lines whose `position` is the round's position again, with the flag line
only the first time. `after-review.md` carries them into the round block's Panel line.

**The subagent's brief.** Enumerate what is actually available:

- `ListSkills`, or the available-skills list in context, for anything whose description mentions
  reviewing, critiquing, auditing, or checking a diff, a commit, a branch, or a change up for review.
- The skill directories themselves, for anything not surfaced by name:

```bash
ls .claude/skills ~/.claude/skills ~/.claude/plugins/cache/*/*/*/skills/ \
  .claude/commands ~/.claude/commands 2>/dev/null \
  | rg -i 'review|critique|audit|lint|standards'
```

Classify each reviewer by reading its frontmatter, not by guessing from the name:

| Kind          | How to recognise it                                          | Brief comes from                            |
| ------------- | ------------------------------------------------------------ | ------------------------------------------- |
| Plain skill   | `SKILL.md` with no `context: fork`                           | the path to the `SKILL.md`                  |
| Forked skill  | `SKILL.md` with `context: fork`                              | the path to the `SKILL.md`                  |
| Slash command | a `.md` under a `commands/` directory, not `skills/`         | the path to the command file                |
| Built-in      | listed as available, but no file in any directory above      | the cached brief, or a capture — see step 4 |
| Prompt        | no skill at all — Blind spots, the one-concern prompts below | the prompt itself                           |

For a built-in, look in the brief cache (see [`judges/capturing-a-built-in-brief.md`](judges/capturing-a-built-in-brief.md)) and report the
cached path if a brief exists for the arguments the run uses.

Name the kind in each row's Description in step 3, so the run list shows which judges need a
captured brief before they can run.

A skill that reviews something _adjacent_ — a skill file, security — still counts: different
yardstick, different findings. Add one as an extra row in step 3 when it applies, never as a standing
part of the default panel. Examples are in [`known-review-skills.md`](judges/known-review-skills.md).

Reviewers to start from:

| Skill                           | Reviews                                   | Watch for                                       |
| ------------------------------- | ----------------------------------------- | ----------------------------------------------- |
| `code-review`                   | the diff, for correctness                 | deepest write-ups; can bury a blocker at "low"  |
| `review-commit-message`         | the message against the diff              | zero overlap with the rest, by construction     |
| `mattpocock-skills:code-review` | the diff against _written repo standards_ | reads docs the others never open; 400-word cap  |
| **Blind spots** (below)         | the diff against past panel misses        | no skill — a plain agent given `blind-spots.md` |

Two or more is a meta-review; one is just a review. Include `review-commit-message` whenever a message
exists — it cannot duplicate the others, so it is close to free signal.

**If a listed skill is not installed**, say so once, offer its link from
[`known-review-skills.md`](judges/known-review-skills.md), and run the panel without it. Do not install it
unprompted, and do not block on the answer. Note its absence in the meta-review, so a thin panel is not
later mistaken for a clean one.

**Always include the Blind spots judge.** Its brief comes from what previous panels _failed_ to catch,
so it is the only judge that improves run to run. The judge has no skill behind it: spawn a plain agent, hand
it `blind-spots.md`, and brief it to work through every entry against this diff and report per entry —
"checked, clear" or the finding, naming the entry. An entry it cannot evaluate is itself worth
reporting.

Look for it at `<project-root>/.claude/meta-review/blind-spots.md`, or wherever the project keeps it.
The file is **content, not part of the skill**: its entries are specific to one codebase and one
team's history, so it does not travel with the skill.

- **If present**, spawn the Blind spots judge against it.
- **If absent**, offer to copy this skill's template `templates/blind-spots.md` to
  `<project-root>/.claude/meta-review/blind-spots.md`, then run this round without that judge — a fresh
  template has no entries to check. Never use another project's blind spots: entries that do not match
  the code produce confident all-clears.

**Settled comments.** Look for `<project-root>/.claude/meta-review/settled.md` in the same way, or
wherever the project keeps it. The file lists comment patterns that judges should stop raising: each
entry gives the pattern, the repository's norm or reason, and the runs that passed it. Like
`blind-spots.md` it is content for one repository, not part of the skill; the template `templates/settled.md`
in this skill's folder shows the shape. Pass its path to every judge (step 4) and to synthesis
(step 5). **If it is absent, carry on without it** and do not offer to create it: entries come only
from the learning points of a settled run, with the user's approval.

### Prompt judges

Four bare prompts, one concern each, each ending _"Categorise any feedback using conventional
comments prefixes."_:

- **readability** — "Is there anything worth commenting on in this code review from a readability
  perspective? Categorise any feedback using conventional comments prefixes."
- **maintenance** — "Is there anything worth commenting on in this code review from a maintenance
  perspective? Categorise any feedback using conventional comments prefixes."
- **coupling** — "Is there anything worth commenting on in this code review from a coupling
  perspective? Categorise any feedback using conventional comments prefixes."
- **cohesion** — "Is there anything worth commenting on in this code review from a cohesion
  perspective? Categorise any feedback using conventional comments prefixes."

Five more, added since, have not been compared the way the four above were (see
the plugin's `docs/evidence.md`):

- **commit-splitting** — "Could any part of this code review be split out into a separate, discrete
  commit? Categorise any feedback using conventional comments prefixes."
- **complexity** — "Is there anything worth commenting on in this code review from a complexity
  perspective? Categorise any feedback using conventional comments prefixes."
- **simplification** — "Is there anything worth commenting on in this code review from a
  simplification perspective? Categorise any feedback using conventional comments prefixes."
- **refactoring** — "Is there anything worth commenting on in this code review from a refactoring
  perspective? Categorise any feedback using conventional comments prefixes."
- **information-hiding** — "Is there anything worth commenting on in this code review from an
  information hiding perspective? Categorise any feedback using conventional comments prefixes."

`maintenance`, `complexity`, `refactoring` and `simplification` probably overlap heavily; untested.

List them in step 3's table, after the skills above and before any linter. Each one's default is the
`Run` mark in step 3's judges table; naming a row in the reply overrides it. The exception: **if the search
finds only one genuine review skill among the first four rows**, include all nine as part of "go",
and say so.

## 3. Confirm the run before spending anything

**In auto mode there is no question.** Skip to "Choosing the panel in auto mode" at the end of this
step. Everything else here applies to manual mode.

**Stop here and get agreement.** Four reviewers over one commit can run to several hundred thousand
tokens, and only the user knows whether the change is worth that. Never fan out on assumption.

Models are chosen by tier and shown by name, as "Models" above says.

**Check each candidate for internal fan-out before you list it, and list each axis as its own row.**
The user may want the standards pass and not the spec pass, and the table is also the run list, so
anything bundled into one row cannot be declined later.

Present the plan as one question in four headed sections, so the user can see what each table is and
what they are approving. In the Judges table, rows are ordered by group: `message`, then `code`
(skills that review the diff, code or ticket against something external, then the nine prompt
judges), then `lint`. `Run` is the default inclusion for "go" (✅/❌), `Quick` marks the Quick set with
⏩, `Group` is the search subagent's classification, and `Model` is the default model; the reply can
override all four. Every row is one agent; do not annotate each row.

Under the table, name any judge whose brief or dependency the reference check could not find, and
which path. Its row stays: the user decides whether to run it.

The `Quick` column shows the set after the drop rules below have run, so a dropped judge has no ⏩.
The ⏩ in the Quick bullet ties the bullet to the column.

**Estimated cost.** The Quick row comes from the scoring's estimate. For the "go" row, once the
search has returned, run
`node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/score-judges.mjs estimate --root <artefact root> --judges <the ✅ judges>`
and copy its `typical`, `high`, `tooFew` and `biggestSpread`. Do not work either figure out by hand.
With no figures from any source, leave the section out. When the user's reply changes the selection,
run `estimate` again for the confirmed run and give the figure in the read-back.

```markdown
**Run:** <RUN_NAME>, from step 1, for example `PROJ-123 — MR2 B — abc1234def` (a run in auto mode
ends with a space and `— round <N>` as well; folder
`meta-review-PROJ-123-mr2-b-abc1234def-<N>`) — or "<TICKET> — ? — <SHA>: what should this run be
called?" when step 1 found no slug to use

### Judges: who reviews the commit

Each row is one reviewer, run as its own agent. ✅ rows run on "go"; ⏩ rows run on "quick". You can
change any row's model.

`mattpocock-code-review` fans out internally, so its axes are listed separately.

| #   | Run | Quick | Group   | Model    | Judge                                                                     | Description                                               |
| --- | :-: | :---: | ------- | -------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | ✅  |       | message | light    | `review-commit-message`                                                   | the message against the diff                              |
| 2   | ✅  |  ⏩   | code    | light    | `code-review`                                                             | correctness of the diff                                   |
| 3   | ✅  |       | code    | standard | `<any other non-linter or formatter review skill surfaced by the search>` | —                                                         |
| 4   | ✅  |  ⏩   | code    | standard | `blind-spots`                                                             | this diff against the entries in `blind-spots.md`         |
| 5   | ✅  |       | code    | standard | `mattpocock-spec`                                                         | spec axis only                                            |
| 6   | ✅  |       | code    | standard | `mattpocock-standards`                                                    | standards axis only                                       |
| 7   | ✅  |       | code    | standard | `coupling`                                                                | one-concern prompt, coupling                              |
| 8   | ✅  |  ⏩   | code    | light    | `cohesion`                                                                | one-concern prompt, cohesion                              |
| 9   | ✅  |       | code    | light    | `maintenance`                                                             | one-concern prompt, maintenance                           |
| 10  | ✅  |       | code    | light    | `refactoring`                                                             | one-concern prompt, refactoring                           |
| 11  | ✅  |  ⏩   | code    | standard | `complexity`                                                              | one-concern prompt, complexity                            |
| 12  | ❌  |       | code    | standard | `commit-splitting`                                                        | one-concern prompt, commit splitting                      |
| 13  | ❌  |       | code    | standard | `readability`                                                             | one-concern prompt, readability                           |
| 14  | ❌  |       | code    | standard | `simplification`                                                          | one-concern prompt, simplification                        |
| 15  | ❌  |       | code    | standard | `information-hiding`                                                      | one-concern prompt, information hiding                    |
| 16  | ❌  |       | lint    | light    | `markdown-lint`                                                           | link, anchor and table structure in the changed documents |
| 17  | ❌  |       | lint    | light    | `<any other linter or formatter surfaced by the search>`                  | —                                                         |

#### Estimated cost

| Selection            | Judges |      Typical |         High |
| -------------------- | -----: | -----------: | -----------: |
| "go" (✅ rows)       |    <n> | ~<x>M tokens | ~<y>M tokens |
| ⏩ "quick" (⏩ rows) |    <n> | ~<x>M tokens | ~<y>M tokens |

Typical is the sum of each judge's median tokens per run; High uses each judge's 90th percentile.
<Whether synthesis is included. Judges left out for too few runs. The biggest spread, if any.>

### Documents: what gets written afterwards

Pick which summaries to produce from the judges' output. The **bold** grouping is the default.

| #   | Name           | Output | Grouping                               | Description                                                        |
| --- | -------------- | :----: | -------------------------------------- | ------------------------------------------------------------------ |
| S1  | `meta-review`  |   ✅   | —                                      | which judge found problems worth the tokens it used, and the spend |
| S2  | `aggregate`    |   ✅   | **by priority** / ~~by file and line~~ | reworded, posting-ready comments                                   |
| S3  | `everything`   |   ❌   | **by priority** / ~~by file and line~~ | every judge's full text, unabridged                                |
| S4  | `adjudication` |   ❌   | **by priority** / ~~by file and line~~ | only the clusters judges disagreed on                              |
| S5  | `index`        |   ❌   | **by priority** / ~~by file and line~~ | one line per cluster, no body                                      |

`S1` and `S2` are recommended — "yes" or "agreed" makes just those two files. If `S1` is
deselected, its spend tables go at the end of whichever other document is written. `S3`'s text is
not literally verbatim throughout: a judge's own cross-references are rewritten to the `C` number
they now mean, and its own heading is dropped as redundant under the cluster heading. Otherwise
untouched.

### Synthesis: who writes the documents

| Model    | Task                                                 |
| -------- | ---------------------------------------------------- |
| standard | Synthesis subagent that writes all summary documents |

The run uses the newest version of each named model, unless the reply names a specific version.

### Your reply

Say "go" to accept every ✅ row and every bolded default across the Judges, Documents and Synthesis tables above — judges,
documents, grouping and the synthesis model together, in one round, not a preview of a second
question still to come. Override any part of it in the same reply:

- Accepting everything: "go"
- Renaming the run: "go, call it MR2 D"
- Changing one judge's model: "go but opus for row 3"
- Naming an exact version: "go but sonnet 4.6 for row 7"
- Adjusting which summary documents get produced: "go plus S3" (adds `everything`), or "go but just
  S2 and S4"
- Upgrading the synthesis subagent specifically: "go but opus for synthesis"
- ⏩ A reduced panel, the ⏩ rows: "quick". With no `quick.md` in the project, that is `code-review`,
  `cohesion` and `complexity`, plus `blind-spots` when the project has a `blind-spots.md`: a starting
  point, not a measurement (see the plugin's `docs/evidence.md`). `blind-spots` checks the diff against what earlier
  panels missed, so it is the one judge whose brief improves from run to run.

Based on <N> outcome reports from <M> previous meta-reviews.
```

**The Quick bullet.** "quick" runs the judges named in the bullet and no others; the documents and the
synthesis model are the same as for "go", and `S1` stays because outcome labelling of later
runs reads it. The Quick default comes from `<project-root>/.claude/meta-review/quick.md` when the
project has one, and replaces the published default in the fence above; otherwise the bullet in the
fence is the default. Scoring (step 2) changes it in two ways: its bullet is the default plus up
to three history-ranked judges with their figures, less any judge that the removal rule drops at
round 1 (`judge-scoring.md` rule 16, which needs 30 runs at the position). Show the scoring's
bullet text in place of the default bullet, and name each judge it left out with the rule and the
figures.

`quick.md` has a fixed form, so the scoring script can read it:

```markdown
# Quick panel

The judges a quick review runs in this project.

- `code-review`
- `review-commit-message`
- `cohesion`
```

**Offering to save a Quick panel.** When the project has no `quick.md` and the user asks for a quick
review with judges other than the default — "quick plus 3", "quick but not cohesion" — offer once,
in the read-back, to save the confirmed Quick judges as `quick.md`. Write it only on a yes, and do not
offer again in the same session. In auto mode the offer is made at handover instead (see
[`after-review.md`](after-review.md)).

**Provenance.** Directly after the Quick bullet in the user-facing question, add exactly one
sentence built from the scoring's two counts: "Based on 5 outcome reports from 9 previous
meta-reviews." With no outcome reports: "No outcome reports yet from 9 previous meta-reviews, so
this is the default set." When the figures came wholly or partly from the project's
`outcome-summary.md` or the skill's seed, add that to the sentence: "Based on 2 outcome reports from
4 previous meta-reviews, and 18 runs from the skill's anonymised seed." The confirmation round
carries no prompt to run outcome labelling.

Then apply these rules to whichever set is shown:

- If the project has no `blind-spots.md`, drop `blind-spots` from the set and say so.
- When reviewing uncommitted changes there is no commit message, so drop every `message` judge.
- If the search did not find a judge in the set, drop it and say so.

Quick does not backfill. When these rules drop a judge, Quick runs whatever remains and does not add
another judge to replace it. The read-back names each dropped judge and the rule that dropped it.

Wait for the search subagent, which also scores (or its failure), before showing the question.

Every document flags an outright disagreement inline — `**J1 and J2 disagree**`, directly under the
cluster heading. `S4` pulls just those clusters out as a standalone document; it does not gate the
flag.

**Optional and linting rows default `Run` to ❌ and are never part of "go".** List every one the
search finds. CI usually runs them already, so a linting judge earns its `Run` only when the change is
_about_ what it checks: a docs restructure, a config rewrite, a change to the lint rules.

Interpret the reply generously: ranges (`1-3`), lists (`1, 4, 6`), exclusions (`all but 2`),
additions (`go plus 15`), and per-row model overrides (`go but opus for row 3`). If the user names a
reviewer you did not list, add it.

Show model names without version numbers in step 3's tables. Read back what you understood before
spawning if the reply is at all ambiguous.

**Skip whatever the initial request already answered.** If the first message named the judges, the
judge or synthesis models, the documents or the grouping, do not ask about that part again — confirm
only what is still unspecified, then spawn.

Allow for differing models when comparing judges' tokens or quality. Re-running a judge at a
different model is a new run number `<N>`, not an overwrite.

### Judges and models in the files

The rows the user keeps become Judges, numbered `J1`, `J2`, … in the order they were listed; the
panel subagent assigns the numbers and records each model by name, exact ID and tier. Both rules are
in [`panel.md`](panel.md) ("Judges" and "Recording the model"). Re-running to add judges to an earlier
run appends to its sequence and never renumbers.

### Choosing the panel in auto mode

The main session chooses, with no question, and states the panel and the reason in one line before
dispatching it (in a later round, in the round block's Panel line; see
[`after-review.md`](after-review.md)):

- **First round:** "quick", unless the user's instructions say otherwise. Judge scoring runs in the first quick round
  only; later rounds reuse its result (`panel.md`), and show the panel-change lines in chat as
  "Panel changes, in chat" in step 2 says. A small refactor or rename
  — usually one split out of a larger commit, or found in an earlier review and given its own merge
  request — gets the `message` group only. Say which, and why.
- **Later rounds:** as `after-review.md` "Rounds" says. The final round — at the cap, or the round
  that would hand over — runs the full Quick panel on the synthetic squash of the whole branch,
  unless the tree is unchanged since the last round that ran code judges; then it runs the message
  group only. A message-group round whose fixes also change only the commit message ends the loop:
  the fixes are applied and the handover follows with no further round. With throttling on, and
  where a tool reports the account's usage limits, a later round can wait first, until its cost fits
  the pace of the limits: `after-review.md` "Throttling against usage limits".
- **Documents:** `S1` and `S2`, grouped by priority. **Synthesis model:** `standard`.
- **Run name:** as step 1 proposes it, ending with `— round <N>` for the round. With no slug to use,
  name the run by ticket and SHA; the user corrects it at handover.
- Optional and linting judges are never chosen in auto mode unless the user's instructions name them.

## 4. Check the run folder, then dispatch the panel

**Before the panel is dispatched, check the run folder can be written.** Create the run folder, write
a probe file `.write-check` into it with the Write tool, then delete the file with a shell command.
If the write fails, stop and give the user the folder path and the error; in auto mode too, since
nothing could be recorded. The probe uses the Write tool because the judges write with it, and it is
not a script because a guard on the Write tool would not stop a script: a script probe could pass
while every judge's write failed.

In a round after the first, build the synthetic squash commit now (step 1, "Rounds after the first").

**Record what the judges are given**, in two files in the run folder, before the panel starts:

- `dependencies.json`: written by `link-dependencies.mjs link --out` for a review worktree, or
  `{"where":"checkout"}` when the judges review in the checkout (step 1, "Dependencies in a review
  worktree");
- `gates.json`: the latest gate results passed to the panel below, as a list of
  `{"gate": "<name>", "result": "pass" | "fail", "commit": "<sha>"}`, one per gate, for example
  `[{"gate": "type check", "result": "pass", "commit": "abc1234"}]`; or `null` when none are
  available.

The panel copies both into `meta-review.md` with `write-front-matter.mjs` ([`panel.md`](panel.md)).

Then start one panel subagent, fresh for this round, at the `standard` tier. Claude Code:
`subagent_type: meta-review:meta-review-panel`, `model: "sonnet"`; the agent definition stops it asking the user
anything or using MCP tools. Elsewhere, a general subagent given the same instructions. Tell it to
read [`panel.md`](panel.md) in this skill's folder and follow it, and give it:

- the mode, and in auto mode what invoked the run;
- the `**Meta-review:**` version line from step 1;
- the run name and the run folder's path;
- the pinned SHA, the fixed point, the worktree path, the exact diff command and step 1's `--stat`
  summary line; in a later round, the Reviewed as block;
- for a review worktree, the folders `link-dependencies.mjs` skipped, with their reasons (step 1,
  "Dependencies in a review worktree");
- **the latest gate results**: each gate the user's instructions or the project name (the type
  check, lint, tests), whether it passed, and the commit it ran on; or that none are available.
  In auto mode the first round fires after the gates pass, and `after-review.md` section 3 re-runs
  them after each fix commit, so the results are those of the latest run. Judges are given these
  results instead of running the gates themselves. Write the same results to `gates.json` (above);
- in manual mode, the confirmed judges in order, each with its general name, kind, group, brief path
  or prompt text, Depends on folders, fan-out parts, model name and requested tier; in auto mode, the
  panel chosen above and step 2's search rows;
- **the settled decisions the judges must not raise** — committed working-notes files, deferrals
  recorded in the notes, conventions the team has already decided against. Name them explicitly, or
  judges re-litigate them every run. Omit them when comparing prompts. The user approving text — the
  wording of a message, a comment or the commit message — is not a settled decision: do not pass it
  as one, or judges stop reviewing exactly what they were run to review;
- **in a round after the first, the paths of the earlier rounds' `triage.md` files**, for synthesis
  only. Judges are never given them (reason in [`after-review.md`](after-review.md), "Rounds");
- the paths of `blind-spots.md` and `settled.md`, or that either is absent;
- the documents, grouping and synthesis model with its tier;
- **the decisions so far, each with who made it**, for the Decisions section of `meta-review.md`: the
  run name (proposed by the main session, or corrected by the user), the panel (confirmed by the user,
  or chosen by the main session in auto mode), each judge's model and tier, the synthesis model, the
  documents, and each settled decision passed. "Who" is one of: the user, the main session with
  your own model and version as your system information names them (`main session (Opus 5.5)`),
  judge scoring, synthesis;
- in auto mode, the artefact root, the project root and today's date, for judge scoring in the first
  quick round, and the round's position (`round-1`, `later-code` or `later-message`; the reviewed
  tree against the previous round's), which names the judges' entry in the scoring output;
- in a later auto-mode round, the `panelChanges` entries whose position is the round's, read from
  the earliest `scoring.json`, for the Decisions section and `panel_changes`;
- the J numbers already in the run folder, when judges are being appended to an earlier run.

The panel shows nothing while it runs. In manual mode, end the turn while it runs only if nothing
else is due; its result arrives as a notification.

**The panel's result** is either six lines or more — the panel's model ID, the run folder, the paths
of `meta-review.md` and the aggregate, one line of counts, and the `Panel changes:` line with the
scoring lines under it in the first quick round — followed by synthesis's reply verbatim,
or one line saying what stopped it and what the user must decide. Save synthesis's reply as
`report.md` in the run folder. Claude Code: the panel cannot save it itself, because Claude Code
refuses a subagent's Write of a file named `report.md`. Elsewhere the main session saves it all the
same, so the file is written in one place. In the second case, fill the gap yourself if you can (a
missing input, a built-in's brief to capture) and dispatch a new panel subagent to carry on from the
files already written. Otherwise put the decision to the user; in auto mode only when it is one of
the interruptions in `after-review.md` section 5, and the rest are collected for the handover. If
the counts line names a side effect, tell the user at once: it means the judge agent definition did
not take effect.

**Record the tokens of the agents you dispatched yourself.** The panel cannot see its own total, and
neither can the search or recorder subagent, so the main session records each from the usage its
dispatch reported (Claude Code: the total tokens in the Agent tool's result, the figure a completion
notification also gives). When the panel has returned with a `meta-review.md`, run for each of
these, in the round's own folder, with `${CLAUDE_PLUGIN_ROOT}` replaced as "Script paths" says:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/add-support.mjs <run folder>/meta-review.md \
  --role <role> --tokens <n | "not reported"> --model-name "<name>" [--model-id <id>] --tier <tier>
```

- `--role panel`: the panel just returned. The model ID is its `Model:` line.
- `--role search`: the search subagent of step 2, in a manual run, and in an auto run's first
  round. Its tokens were reported before the run folder existed, so record them now. A later round
  that reused the search rows has no search entry.
- `--role recorder`: each recorder of `after-review.md` section 2, once it returns, in the folder
  of the round it recorded. One entry per dispatch, so a round with three recorders has three. Its
  model ID is its `Model:` line. A recorder that returns after the handover table was shown is still
  recorded; the table shows it the next time it is made.

The script adds a Support row to the spend table in `meta-review.md`, a `support[]` entry to its
front matter, and the subtotals and totals that depend on them. Where the dispatch reported no
figure, pass `--tokens "not reported"`; never estimate one, and never leave out the entry. A
transcript check is a script the panel runs, not a dispatch, so it has no entry; its tokens are
part of the panel's. Verifier and labelling subagents, and the main session itself, are not
recorded here (see `after-review.md` "What the round block records" for the main session).

## 5. What the panel does

For reference only; the main session does not carry this out. The panel subagent runs judge scoring
in round 1 of an auto run, then the judges as subagents in parallel by model tier, a diff and transcript check on
each, and one synthesis subagent that writes the chosen documents and replies with the report the
panel passes back. The method is in [`panel.md`](panel.md) and [`synthesis.md`](synthesis.md).
Keeping it in a subagent keeps the judge files, the transcript checks and the synthesis method out of
the main session's context.

## 6. Report in chat

When the panel returns, `report.md` in the run folder holds synthesis's reply, saved by you from the
panel's result in step 4. The panel has also filled in synthesis's token count in the spend table;
the panel's own row is the one step 4 has you add.

**In auto mode**, do not post the report yet: load [`after-review.md`](after-review.md) and follow it.
The handover shows the table of rounds, or the comment tables when the arguments or the user's
standing instructions ask for them (`after-review.md` section 8). **In manual mode**, post the
report as below. The run ends there unless the user asks for triage; then load `after-review.md`,
which in manual mode proposes fixes and makes none until the user says which to apply. When the run
ends, remove any review worktree it made, links first (step 1, "Dependencies in a review worktree").

Post the report. The report opens with the comment table (every `C` number in three columns, praise
in one row), and that table goes first in chat, before any discussion of what was found. The report
then carries cost per judge, overlap, what each judge uniquely earned, the
compression achieved by whichever of `everything`, `adjudication` or `index` were written, and the
aggregate table with its posting recommendation.

**Put the comment table under a searchable heading**, so the user can find it later by searching
the chat for "Meta Review Summary" without remembering anything else about the review. Use the run
name from step 1, which carries the same identifiers the review documents and the chat use for this
commit. Directly under the table, link the documents written; then any optional sections:

```markdown
# Meta Review Summary — <RUN_NAME>

| Comment<br>Judges    | Where<br>Comment | Status or Fix |
| -------------------- | ---------------- | ------------- |
| C01 🙋‍♂️<br><br>J3★ J4 | …                | …             |

- [Aggregate](<chat link to aggregate-by-*.md>)
- [Meta-review](<chat link to meta-review.md>)

<Optional, when the user's instructions allowed fixing: what was fixed, and the results>

<Optional, when a fix was committed: how to view it, for example "The fix commit `abc1234def`
changes only the message. The message is saved [here](<chat link>). See the original commit:"
followed by the git commands in fenced blocks>
```

The third column is **Status** when nothing was fixed: what verification found, as the subagent
wrote it. When the user's instructions allowed fixing and comments were fixed before reporting, the
main thread renames it **Fix** and fills each row with what was done about that comment, or why
nothing was.

The links are chat links, written by the main thread. Claude Code: a chat link resolves against the
session's working directory, not the run folder, so write each path relative to that directory.
Elsewhere, write the plain path. The rest of the report follows these sections.

Add only what the panel and synthesis could not know: the folder path, and whether a review skill was missing
from the panel or a document was declined (both step 3), so a thin run does not later read as a clean
one.

**Proposing outcome labelling.** Outcome labelling runs only on the user's request or approval. The main thread
proposes one at the point it becomes useful, depending on whose code was reviewed:

- **The user's own unpushed commit.** Once the recommended (🙋‍♂️) comments have been fixed in the
  session, by an amend or a new commit, the main thread proposes outcome labelling as a step for the user
  to approve. The landing point is the branch tip.
- **Someone else's code review, with comments posted to it.** Straight away, the main thread
  (a) has a recorder (`after-review.md` section 2) write `outcome.md` in the run folder with the
  front matter and version lines
  ([`outcome-labelling.md`](outcome-labelling.md)), `Status: pending`, `Checked: <date>` and
  `Reason: awaiting <review reference, e.g. !123>` only when the folder has no `outcome.md`, or
  the existing one is `Status: pending` (then it updates Checked and Reason; it never overwrites
  `settled` or `abandoned`), and (b) gives the user an action with the exact
  request to paste once the review merges, for example: "When !123 merges:
  `follow up <RUN_FOLDER>`", where `<RUN_FOLDER>` is the run folder's name.
- **Otherwise** (comments not posted, nothing fixed yet), say nothing about outcome labelling.

## Labelling an earlier run's outcome

A request such as "follow up `<RUN_FOLDER>`" (a run folder name, for example
`meta-review-PROJ-123-mr2-b-abc1234def-1`) starts this section, with or without a new review. Several
runs may be named in one request. For each named run folder:

1. Look up the run's code review (MR or PR) from the reviewed branch name, using the host's CLI
   (`glab`, `gh`) where one is available and authenticated. Make read-only calls only.
2. Act on what the lookup finds:
   - **Open:** tell the user the review has not landed and stop. Leave `outcome.md` as it is, or
     have a recorder (`after-review.md` section 2) write it with `Status: pending` if the run has
     none, or update an existing `Status: pending` file's Checked and Reason; never overwrite
     `settled` or `abandoned`.
   - **Merged:** pass the merge or squash commit SHA to the labelling agent as the landing point.
   - **Closed without merging, none found, or the review and git disagree:** ask the user which
     reviews replaced it, and use those as landing points, or whether it was abandoned. If
     abandoned, tell the labelling agent to write `Status: abandoned`; no later pass checks the run
     again.
   - **No host CLI:** the labelling agent uses the git search in [`outcome-labelling.md`](outcome-labelling.md).
3. Dispatch one `standard`-tier labelling agent per approved run (model from "Models"), all in one
   message, each given its folder path, the `**Meta-review:**` line for the plugin running now (read as
   step 1 describes), its run name (from its `meta-review.md` title, with any `— round <N>` suffix, or worked out
   as step 1 does; a run from before the suffix has none), today's date, any landing point, and any defect the user says was found after the
   change landed, and told to read [`outcome-labelling.md`](outcome-labelling.md) itself. A labelling
   run that fails only means that run is not counted.

4. Relay each labelling agent's reply, ending with its Learning table, and put the table's rows to
   the user one by one. Apply or draft each approved row, and have a recorder record every decision
   in the run's `remedies.md`, as [`after-review.md`](after-review.md) section 7 says.

5. **Update the outcome summary**, as the "Outcome summary" setting says. With `offer`, the default,
   offer once to run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/score-judges.mjs summary --root <artefact root> --project <project root>`,
   which writes `<project-root>/.claude/meta-review/outcome-summary.md`; with `always`, run it; with
   `never`, say nothing. The file holds figures only, no comment text, and is meant to be committed
   beside `blind-spots.md` (see [`judge-scoring.md`](judge-scoring.md)).

The review is used only to find the landing point and its state, never to judge whether a comment
was fixed.
