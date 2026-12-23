# pr-list

Keeps one table per ticket listing every pull request (PR) or merge request (MR) the ticket's work is split into: its state, what must land first, and where it is planned. Any session or person working on the ticket reads the table to see what exists, what is done and what comes next.

## What it does

The `pr-list` skill creates the table once a ticket's work needs more than one PR. The agent reads it when starting work on the ticket, correcting any row the forge shows is out of date, and updates a row in the same turn whenever it creates a PR's branch, raises, merges or drops the PR, or adds or settles something it needs. The file is `pr-list.md`, or `mr-list.md` on GitLab, chosen from the `origin` remote.

- Each row has an ID, a summary, a state, a link to the PR, what it needs and, optionally, a link to its plan.
- The state is one of `planned`, `in progress`, `merged` or `dropped`. A paused or blocked PR keeps its state, and Needs says what it is waiting for.
- Rows stay in dependency order, and a row is never deleted: a PR that will not happen is `dropped`.
- Each row has one owner, the session or person working that PR. Whoever coordinates the ticket adds and orders rows.

A check script, `skills/pr-list/scripts/check.mjs`, compares each row with the repository's branches and, when available, the forge, and writes the changes it is certain of.

[Using pr-list](USAGE.md) covers setting it up in a project, who maintains what, and handing PRs between sessions.

## Requirements

- Node 18 or later and git, for the check script.
- Optionally `gh` or `glab`, signed in, for forge evidence. See [Forge CLIs](USAGE.md#forge-clis-optional).

## Skills

| Skill              | How it runs                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `/pr-list:pr-list` | Type it, or let the agent load it when a ticket is split across PRs or one of those PRs changes state |
| `/mr-list`         | Runs only when typed. Same rules as `pr-list`, with GitLab assumed instead of detected                |

## For tools that read the list

`skills/pr-list/states.json` is the authoritative list of State values. It is a plain JSON array of strings, so a tool can read it with an ordinary JSON parse.

In Claude Code, a tool finds the file through `~/.claude/plugins/installed_plugins.json`: take the `installPath` of the `pr-list@<marketplace>` entry, then read `skills/pr-list/states.json` under it. This lookup is Claude-Code-only. For any other agent or tool, point the tool at the file's path directly.

## Register citations

The Needs column can cite items by number, such as `D01`, `F22` and `A03` (decisions, findings and actions). The numbers work with any numbered register that the ticket keeps. The [`reference-points`](../reference-points/README.md) plugin in this marketplace provides one such convention, but it is optional: the skill works without it.

## Install

### Claude Code

```
/plugin marketplace add SamHasler/skills
/plugin install pr-list@samhasler
```

or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install pr-list@samhasler
```

### Other agents

Copy `skills/pr-list/` into your agent's skills folder, including `states.json` and `scripts/`. The skill has no hooks. `skills/mr-list/` is a Claude Code alias and refers to `pr-list:pr-list` by its namespaced name, so copy it only where that name resolves.

## Development

```bash
claude plugin validate plugins/pr-list --strict
```

Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
