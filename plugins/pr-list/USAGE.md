# Using pr-list

The skill holds the rules for the list itself: its format, its states, when a row changes and who may change it. This page covers what the skill cannot decide for you: where your project keeps the list, how its branches are named, and how work on one ticket is shared between sessions.

## Setting up a project

Give agents two rules in your project instructions (`AGENTS.md`, `CLAUDE.md` or your agent's equivalent), so that no session has to ask.

Where ticket notes live. Without this rule the agent asks, and offers to add one:

```text
Ticket notes live in notes/<TICKET>/. When a ticket's work is split across more than
one pull request, keep its PR list there, as the pr-list skill describes.
```

How branches are named. The skill asks for the row ID in the branch name, in lower case, so that a reader or a tool can match a branch to its row. Your project decides the rest of the name:

```text
Name a branch for a planned PR feature/<ticket>-<row id>-<short summary>, all in lower
case: feature/proj-123-pr2-paged-list.
```

If a branch cannot carry the ID, its row fills the optional Branch column instead.

## Forge CLIs (optional)

The check script works with git alone. Installing `gh` (GitHub) or `glab` (GitLab) and signing in adds what git cannot show:

- whether a PR is open or was closed without merging;
- squash merges that git cannot match with certainty;
- branches deleted from the remote after a merge;
- PR links for any forge, taken from the forge itself.

Install, if the agent offers it:

| Platform | `gh`                                     | `glab`                                  |
| -------- | ---------------------------------------- | --------------------------------------- |
| Windows  | `winget install --exact --id GitHub.cli` | `winget install --exact --id GLab.GLab` |
| macOS    | `brew install gh`                        | `brew install glab`                     |

If a command fails, or on another platform, the install pages are <https://cli.github.com/> and <https://github.com/cli/cli#installation> for `gh`, and <https://gitlab.com/gitlab-org/cli/#installation> for `glab`.

Then sign in with `gh auth login` or `glab auth login`.

The agent offers these commands when the script prints an install hint, and never runs them. The script only reads from the forge.

## Who maintains what

| Who or what                                                 | Maintains                                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| The `pr-list` skill                                         | The format, the fixed set of states, the one-owner rule for rows, when a row must change, and checking stale rows against the forge on reading |
| Your project instructions                                   | Where the list lives, and how branches are named                                                                                               |
| Whatever plans or coordinates the work                      | Who creates the list, who works each PR, what a hand-over brief says, and when sessions report to each other                                   |
| The session or person working a PR                          | That PR's row: State, PR link, Branch and Needs                                                                                                |
| The coordinator, or the planning session if there isn't one | Adding rows, keeping them in dependency order, and dropping them                                                                               |
| The [markdown-lint](../markdown-lint/README.md) plugin      | Optional: checks every State value against the skill's `states.json`, when both plugins are installed                                          |

A coordinating skill or set of instructions should point at `pr-list` for anything about the list, rather than restate its rules, so that the two cannot drift apart.

## Handing a PR to another session

The session receiving a PR becomes the owner of its row. Its brief names the skill, the file and the row:

```text
You own row PROJ-123 PR2 in notes/PROJ-123/pr-list.md. Keep that row current as the
pr-list skill describes; do not edit other rows. Branch: feature/proj-123-pr2-paged-list.
```

## Several sessions on one ticket

When one session coordinates and others each work a PR:

- the coordinator creates the list from the plan, adds and orders rows, and drops a PR that will not happen;
- each working session keeps only its own row current;
- a working session tells the coordinator when it raises, merges or drops a PR, or changes its branch, so the coordinator knows without re-reading the file every turn. Progress reports are not needed: the list and the session itself show progress.

## Reporting on a PR

When an agent reports on a PR, it cites the row ID, so the report and the list can be matched:

```text
Ready for review: PROJ-123 PR2, branch feature/proj-123-pr2-paged-list, commit abc1234def.
```
