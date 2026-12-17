# meta-review

Reviews a commit with several reviewers ("judges") at once, and gives you one list of their comments. It:

- finds the review skills you have installed, and runs them beside built-in or custom prompts ([choosing the judges](docs/how-it-works.md#2-pick-your-judges-documents-and-model));
- runs every judge concurrently, on the same pinned commit ([the panel](docs/how-it-works.md#3-the-panel-runs));
- merges their comments into one deduplicated list, in priority order ([what a run produces](docs/how-it-works.md#what-a-run-produces));
- lets you change each judge's model, and compare one judge under different models ([comparing models](docs/choosing-judges.md#comparing-a-judge-under-different-models));
- tracks which comments were acted on, to score each judge's value for its tokens and guide which
  judges are recommended, or chosen in auto mode, where each round's panel comes from your own run
  data and every judge it adds or drops is announced ([outcome
  labelling](docs/learning-from-runs.md#outcome-labelling), [run
  history](docs/choosing-judges.md#quick-selection-and-run-history));
- keeps project files, so that trade-offs already settled are not raised again and the project's repeated blind spots are checked ([blind spots](docs/learning-from-runs.md#creating-your-repos-blind-spots-file), [settled comments](docs/learning-from-runs.md#recording-settled-comments));
- offers an auto mode that triages the comments, makes fixes and re-reviews until the branch is ready to push, then hands over with one table of the rounds: the commit, the comments by kind, the triage and, once labelled, the outcomes ([auto mode](docs/auto-mode.md#the-handover)).

Every document a run writes records the plugin version that made it, so runs made by different versions can be told apart.

<!-- toc-depth: 2 -->

- [Install](#install)
- [Requirements](#requirements)
- [Skills](#skills)
- [Agents](#agents)
- [Optional judges](#optional-judges)
- [Project files](#project-files)
- [Documentation](#documentation)
- [Development](#development)

## Install

### Claude Code

```
/plugin marketplace add SamHasler/skills
/plugin install meta-review@samhasler
```

or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install meta-review@samhasler
```

Then ask for a meta-review of a commit, or run `/meta-review:meta-review <sha>`. Run `/meta-review:auto-meta-review` at the start of a session to review every commit automatically.

### Other agents

Copy `skills/meta-review/` and `skills/auto-meta-review/` into your agent's skills folder. The agent definitions in `agents/` are Claude Code's; elsewhere the skill uses general subagents given the same instructions, as its "Claude Code:" labels describe. Replace `${CLAUDE_PLUGIN_ROOT}/skills/meta-review` in its script commands with the folder you copied the skill into.

## Requirements

- **Node.js 18 or later** on `PATH`, for the scripts in [`skills/meta-review/scripts/`](skills/meta-review/scripts/).
- **git**, run from a POSIX shell: bash or zsh, or Git Bash on Windows. The skill's commands use `cut`, `tail` and pipes.
- **ripgrep** (`rg`), for the searches the skill and its subagents run.
- A harness that can start subagents. The skill was built in Claude Code; parts that rely on it are labelled "Claude Code:" in the skill's files, each with what to do elsewhere.

## Skills

| Skill                                                  | Slash command                   | What it does                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`meta-review`](skills/meta-review/SKILL.md)           | `/meta-review:meta-review`      | Pins one commit, asks which judges and documents to run (or chooses them in auto mode), dispatches the panel, and writes `meta-review.md` and the aggregates. With `auto`, continues through triage, fixes, re-reviews and the handover. |
| [`auto-meta-review`](skills/auto-meta-review/SKILL.md) | `/meta-review:auto-meta-review` | Sets a standing trigger for the rest of the session: run `meta-review` in auto mode at a set point, by default after the gates pass and a commit is made. Reviews nothing itself.                                                        |

Both skills ship in one plugin because `auto-meta-review` does nothing without `meta-review`.

## Agents

The skill dispatches three agents, which the plugin installs under its own namespace:

- `meta-review:meta-review-panel` runs one round: judge scoring in the first quick round of an auto run, the judges in parallel, the transcript checks and synthesis. It cannot ask the user anything or use MCP tools, so a decision that needs the user comes back to the main session.
- `meta-review:meta-review-recorder` writes the main session's triage decisions into `triage.md`, and `remedies.md` or `outcome.md` when due, then links the comment numbers and validates the front matter. It makes no decisions.
- `meta-review:meta-review-judge` is one judge. It reads its brief by path, writes its review to one file and replies with a digest. It cannot invoke skills, start agents or use MCP tools, so its review draws only on its brief and the repository.

None of them is meant to be dispatched by anything except the skill.

## Optional judges

A judge can be any installed review skill or a bare prompt; the skill lists what it finds and offers it. Two judges in its examples and its published Quick default come from elsewhere:

- `code-review` is Claude Code's built-in review command, or the official `code-review` plugin. Without either, drop it from the panel or name another review skill in your project's `quick.md`.
- `review-commit-message` is the [`review-commit-message`](../review-commit-message/README.md) plugin in this marketplace. It needs the [`commit-message-criteria`](../commit-message-criteria/README.md) plugin installed as well:

  ```
  /plugin install commit-message-criteria@samhasler
  /plugin install review-commit-message@samhasler
  ```

The other prompts the skill offers (`cohesion`, `complexity`, `coupling` and the rest) need nothing installed.

## Project files

A project can keep these files under `<project-root>/.claude/meta-review/`. All are optional, and your own instructions win where they differ.

| File                 | What it holds                                                                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.md`          | Settings: the artefact root, where run folders go (default `working/` under the main worktree root), and when to write the outcome summary (`offer`, `always` or `never`).                      |
| `quick.md`           | The judges a "quick" review runs in this project, replacing the published default of `code-review`, `cohesion` and `complexity`.                                                                |
| `blind-spots.md`     | What reviewers of this repository tend to miss. The `blind-spots` judge reviews against it, and the skill offers to copy a template when it is missing.                                         |
| `settled.md`         | Comment patterns the repository has decided not to act on, each with its reason. Every judge is told not to raise a match.                                                                      |
| `outcome-summary.md` | Figures from settled runs, written by `score-judges.mjs summary`, with no comment text. Judge scoring reads it when local history is thin, then falls back to the seed shipped with the plugin. |

`blind-spots.md`, `settled.md`, `quick.md` and `outcome-summary.md` are meant to be committed. Run folders go under the artefact root, which is usually not committed.

### Settings

Three files under `<project-root>/.claude/meta-review/` change the skill's defaults for one project.
Your own instructions win where the two differ.

- **`config.md`** — `# Meta-review settings`, then bullets:
  - `- Artefact root: <path>` — where run folders go. Default: `working/` under the main worktree
    root, so run folders outlive any linked worktree.
  - `- Outcome summary: <offer | always | never>` — when the skill writes `outcome-summary.md`.
    Default `offer`: offered after outcome labelling.
- **`quick.md`** — the project's Quick panel (see [Quick selection and run history](docs/choosing-judges.md#quick-selection-and-run-history)).
- **`blind-spots.md`** and **`settled.md`** — content, not settings; see [Creating your repo's blind spots file](docs/learning-from-runs.md#creating-your-repos-blind-spots-file) and [Recording settled comments](docs/learning-from-runs.md#recording-settled-comments).

## Documentation

- [How it works](docs/how-it-works.md): what a run does, the markers it uses, the steps from pinning a commit to the panel, and why the pinning rules exist.
- [Auto mode](docs/auto-mode.md): triage, fixes and handover, standing instructions to copy, and re-reviews of the synthetic squash commit.
- [Choosing judges](docs/choosing-judges.md): the Quick panel and run history, adding or appending judges, finding more reviewers, and why the defaults are what they are.
- [Learning from runs](docs/learning-from-runs.md): outcome labelling, the outcome summary, the blind spots and settled files, and front matter in run files.
- [Design decisions](docs/design-decisions.md): why work runs in subagents or the main session, and the files in the plugin and who reads each.
- [Evidence](docs/evidence.md): the measured figures and runs behind the defaults.

## Development

```bash
node --test "plugins/meta-review/test/*.test.mjs"
claude plugin validate plugins/meta-review --strict
```

The test fixtures under `test/fixtures/` are invented. Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
