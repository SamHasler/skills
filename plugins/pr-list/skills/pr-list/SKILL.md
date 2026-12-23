---
name: pr-list
description: Create and keep current a one-table list of every pull request or merge request a ticket's work is split into — its state, what must land first, and where it is planned — named pr-list.md or mr-list.md to match the forge. Use when a ticket, story or piece of work is split across more than one PR or MR, when planning that split, when starting work on a ticket that has a pr-list.md or mr-list.md, and whenever an agent creates a branch for one of those PRs or MRs, raises, merges or drops one, or adds or settles something one of them needs.
---

# PR list

One file per ticket lists every pull request (PR) or merge request (MR) the ticket's work
is split into, in one table. Any session or person working on the ticket reads it to see
what exists, what is done and what must land first, and tools may read it too. Because
tools match on it, the format is fixed: keep to the columns and values below exactly.

## Contents

- [File name and location](#file-name-and-location)
- [Creating the file](#creating-the-file)
- [The table](#the-table)
- [State](#state)
- [Needs](#needs)
- [Reading the list](#reading-the-list)
- [Keeping it current](#keeping-it-current)
- [Scripts](#scripts)
- [Example](#example)

## File name and location

Name the file after the forge's own term for a code review:

| Forge                                                       | File         | Review column |
| ----------------------------------------------------------- | ------------ | ------------- |
| GitLab, including self-hosted                               | `mr-list.md` | `MR`          |
| GitHub, Bitbucket, Azure DevOps, Gitea, Forgejo, and others | `pr-list.md` | `PR`          |

Decide the forge from the `origin` remote's host (`git remote get-url origin`). A host
containing `gitlab` is GitLab. For any other self-hosted host, check which CLI the project
uses (`glab` or `gh`), and ask the user if that does not settle it. If either file already
exists for the ticket, keep using it whatever the remote says.

The rest of this skill says "PR" for both. In an `mr-list.md`, read it as "MR".

Put the file in the ticket's working-notes folder. If the project's instructions name a
folder for notes, such as an `AGENTS.md` or `CLAUDE.md` rule, use it. Otherwise ask the
user, and offer to add a rule naming the folder to the project's instructions so that the
next session does not have to ask. A sub-ticket whose work belongs to a parent ticket uses the parent's file and creates
none of its own.

## Creating the file

Create the file once the ticket's work is known to need more than one PR, from whatever
plan describes the split. Start it with one line naming this skill, then the table:

```markdown
# <TICKET> PR list

Format and update rules: the `pr-list` skill.

| ID  | Summary | State | PR  | Needs | Plan |
| --- | ------- | ----- | --- | ----- | ---- |
```

Notes may follow the table. Nothing else goes before it.

## The table

The table is the first table in the file. Columns are matched by header name, so their
order may vary, but the names may not.

| Column  | Holds                                                                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID      | Short and stable, never reused: `123-PR2`, `P1`. Put the ID, in lower case, in the PR's branch name where possible (`feature/proj-123-pr2-paged-list`), so a reader can match branch to row |
| Summary | Under 50 characters                                                                                                                                                                         |
| State   | One of the values in [State](#state)                                                                                                                                                        |
| PR      | `[!123](<URL>)` on GitLab or `[#123](<URL>)` elsewhere, once the PR exists; otherwise empty                                                                                                 |
| Needs   | What must come first, as [Needs](#needs) describes; empty if nothing                                                                                                                        |
| Plan    | Optional: a link to where the PR's work is planned                                                                                                                                          |
| Branch  | Optional: the branch name, only when the branch does not contain the ID                                                                                                                     |

- Put rows in dependency order. A new PR goes in after the last row it needs, not at the
  end of the table.
- Never delete a row. A PR that will not happen is `dropped`.

## State

State is exactly one of the values in [`states.json`](states.json), in lower case, and
nothing else. That file, beside this skill, is the authoritative list, and tools read it.
The table below describes each value; when a value is added to or removed from the file,
change the table in the same edit.

| State         | Meaning                                                   |
| ------------- | --------------------------------------------------------- |
| `planned`     | Agreed as part of the split; no branch or PR exists yet   |
| `in progress` | A branch or an open PR exists                             |
| `merged`      | The PR has merged                                         |
| `dropped`     | The PR will not happen; the row stays as a record of that |

A branch counts once it exists, even with no commits: it shows that a session has started
on that row, which is where to look for work to pick up.

A PR that is paused, on hold, blocked or waiting on a decision keeps its state. Write
what it is waiting for in Needs instead. If nothing written down yet describes the wait,
record it first (as a decision, a finding, an action or a PR of its own), then cite it.

## Needs

A comma-separated list of what must happen before the PR can merge:

- another row's ID, for a PR that must merge first;
- a link to anything else it waits on: a decision still to be taken, a finding still to
  be established, or an action someone must take. If the ticket keeps a register of
  numbered items, cite each by its number as a link: `[D01](register.md#D01)`,
  `[F22](register.md#F22)`, `[A03](register.md#A03)`.

A trailing `?` marks a need not yet confirmed: `123-PR2?`.

Do not record what a PR blocks, or a separate "waiting on" column. A reader works both
out from Needs.

## Reading the list

When starting work on a ticket that has a list, read the list first, then check it
against git and the forge. People often merge a PR outside any agent's turn, so a row can
be out of date even when every agent kept to the rules below. Anyone may make a correction
the forge supports, whoever owns the row.

Run the check script (see [Scripts](#scripts) for where it is):

```bash
node <skill dir>/scripts/check.mjs <list file> --write
```

- It writes only the changes it is certain of: a `planned` row whose branch exists becomes
  `in progress`, a merged PR becomes `merged`, a PR closed without merging becomes
  `dropped`, and an empty PR cell is filled when the PR is found.
- Read its report. For a row it marks `likely` or `unknown`, change the row yourself only
  when you can confirm it from the forge or from what you know, such as a decision
  recorded in the ticket's notes.
- For an `in progress` row with no matching branch, rename the branch to include the ID if
  it has no open PR yet. Otherwise fill the Branch cell.
- Never move a row out of `merged` or `dropped`. If the evidence disagrees with such a
  row, tell the user.
- If the script prints an install hint for `gh` or `glab`, offer the user the command and
  the install pages it names. Never install anything or sign in yourself.

## Keeping it current

Each row has one owner: the session or person working that PR. Only the owner edits the
row's State, PR, Branch and Needs. Whoever coordinates the ticket, or the session that
planned the split if nobody coordinates it, adds rows, keeps them in order and drops them.

The owner updates the row in the same turn whenever it creates the PR's branch, raises,
merges or drops the PR, changes its branch, or adds or settles one of its needs. When
several sessions share the file, re-read it before editing, and edit only the rows that
changed. If the edit fails because the file changed, re-read it and edit again.

A brief that hands one of the ticket's PRs to another agent names this skill, the file's
path and the row the agent now owns. When reporting on a PR, cite its row ID.

## Scripts

`scripts/check.mjs`, beside this SKILL.md, checks the list as [Reading the
list](#reading-the-list) describes. It needs Node 18 or later and git, and uses `gh` or
`glab` when installed and signed in. Run it with `--git-only` to skip the forge, `--json`
for machine-readable output, `--repo <path>` when the list is outside the repository, and
`--no-fetch` to skip `git fetch`. It exits 0 on success, 1 on an error and 2 if the file
changed during the run, in which case it writes nothing.

To find the script:

- In Claude Code, the skill's base directory is shown when the skill loads. Failing that,
  take the `installPath` of the `pr-list@<marketplace>` entry in
  `~/.claude/plugins/installed_plugins.json` and look under `skills/pr-list/`.
  `${CLAUDE_PLUGIN_ROOT}` may not expand in a shell.
- In any other harness, it is in the `scripts/` folder of wherever this skill was copied.
  If it cannot be found, do the check by hand: look at each `in progress` row's PR on the
  forge and correct the row.

## Example

```markdown
# PROJ-123 PR list

Format and update rules: the `pr-list` skill.

| ID      | Summary                          | State       | PR                                     | Needs                           | Plan                              |
| ------- | -------------------------------- | ----------- | -------------------------------------- | ------------------------------- | --------------------------------- |
| 123-PR1 | Extract the shared fixture       | merged      | [#41](https://example.com/org/repo/41) |                                 | [plan.md, Step 1](plan.md#step-1) |
| 123-PR2 | Move the list page to paged data | in progress | [#45](https://example.com/org/repo/45) | 123-PR1, [D02](register.md#D02) | [plan.md, Step 2](plan.md#step-2) |
| 123-PR3 | Remove the old endpoint client   | planned     |                                        | 123-PR2, [F04](register.md#F04) | [plan.md, Step 3](plan.md#step-3) |
| 123-PR4 | Inline the legacy helper         | dropped     |                                        |                                 |                                   |
```
