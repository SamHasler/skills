# skills

Sam Hasler's Claude Code plugins, published as a plugin marketplace. Each plugin installs separately.

| Plugin                                                               | What it does                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [reference-points](plugins/reference-points/README.md)               | Short codes for questions, decisions, options, findings, risks, steps and actions, so you can answer "Q03 O07" instead of restating a question. Each reply ends with a status update listing what is still open. Open questions survive context compaction, so you can leave one unanswered until you are ready to decide: it is neither forgotten nor settled without you. |
| [meta-review](plugins/meta-review/README.md)                         | Reviews a commit with several reviewers at once and merges their comments into one list ordered by priority. Also compares the reviewers, to show which found problems worth the tokens it used. Auto mode triages every comment, makes the fixes and re-reviews until the commit is ready to push.                                                                         |
| [commit-message-criteria](plugins/commit-message-criteria/README.md) | Makes the agent's commit messages say what a reviewer needs: every behaviour change, bug fix and API change, including those hidden in a refactoring, and the reasons for non-obvious choices. Proposes a split when a commit holds unrelated changes, and keeps the wording plain.                                                                                         |
| [review-commit-message](plugins/review-commit-message/README.md)     | Checks a commit message against its diff and reports what it leaves out and what is unclear, each with a suggested wording, and proposes a split when the commit should be several. Works on an uncommitted message and its staged diff too. Requires commit-message-criteria.                                                                                              |
| [markdown-lint](plugins/markdown-lint/README.md)                     | Finds the faults in linked Markdown documents that break silently: links and heading anchors that no longer resolve, backslash paths that work locally but 404 once published, malformed tables, and contents lists that no longer match their headings. `--fix` repairs much of it.                                                                                        |
| [pr-list](plugins/pr-list/README.md)                                 | Keeps one table per ticket of the pull requests or merge requests its work is split into: each one's state, what must land first and where it is planned. Agents update the row when a PR is raised, merged or dropped.                                                                                                                                                     |
| [samhasler-all](plugins/samhasler-all/README.md)                     | Installs all six plugins above with one command. Contains no skills of its own.                                                                                                                                                                                                                                                                                             |

## Installing

Installing review-commit-message also installs commit-message-criteria, which it needs. A plugin installed at the default user scope, either way below, is available in both the command line and the Desktop app.

### From the command line

Add the marketplace once:

```bash
claude plugin marketplace add SamHasler/skills
```

To install every plugin, install the bundle:

```bash
claude plugin install samhasler-all@samhasler
```

To install only some, run one command per plugin. `claude plugin install` takes one plugin at a time, so run a line for each one you want:

```bash
claude plugin install reference-points@samhasler
claude plugin install commit-message-criteria@samhasler
claude plugin install review-commit-message@samhasler
claude plugin install meta-review@samhasler
claude plugin install markdown-lint@samhasler
claude plugin install pr-list@samhasler
```

### In the Claude Desktop app

In a Code session, add the marketplace once:

```text
/plugin marketplace add SamHasler/skills
```

To install every plugin, install the bundle:

```text
/plugin install samhasler-all@samhasler
```

To install only some, run one command per plugin, each in its own message, for each one you want:

```text
/plugin install reference-points@samhasler
/plugin install commit-message-criteria@samhasler
/plugin install review-commit-message@samhasler
/plugin install meta-review@samhasler
/plugin install markdown-lint@samhasler
/plugin install pr-list@samhasler
```

You can also choose plugins from **+**, then **Add plugins**. The same `/plugin` commands work in a Claude Code session in the terminal.

## Contributing

Each plugin is a private npm workspace package (`plugins/<name>/package.json`), versioned with [Changesets](https://github.com/changesets/changesets). Installed copies update only when a plugin's version changes, so every change that should reach users needs a changeset.

```bash
npm install
npm run changeset      # choose the plugin and the bump, and write the CHANGELOG entry
```

Commit the generated `.changeset/*.md` file with the change. To release, run `npm run version`: it applies the pending changesets to each plugin's `package.json` and `CHANGELOG.md`, then copies the new version into its `.claude-plugin/plugin.json` and refreshes `package-lock.json` with the new versions. CI fails if a `plugin.json` version differs from its `package.json`. Commit those changes on `main`, then run `npm run release`: it tags each plugin whose version has no tag yet, pushes `main` and the new tags, and creates a GitHub release for each new tag from that version's section of the plugin's `CHANGELOG.md`. It needs the GitHub CLI, `gh`, signed in.

A new plugin needs a `package.json` with `"private": true`, the plugin's name as `name`, and the same `version` as its `plugin.json`. It starts at version `0.0.0` in both files, with a `CHANGELOG.md` that holds only the `# Changelog` title. Its first release is a `minor` changeset, written like any other: `npm run version` raises the plugin to `0.1.0` and writes the changelog entry from the changeset.

```bash
npm test
claude plugin validate . --strict
```

## Credits

Reference Points is derived from IndyDevDan's [fixing-smartass-opus-5](https://github.com/disler/fixing-smartass-opus-5) and his video [FIXING Opus 5: PROOF that Prompt Engineering IS NOT DEAD](https://www.youtube.com/watch?v=S_QdQ1G4GlU&t=802s). Details in the [skill's README](plugins/reference-points/skills/reference-points/README.md#credits).

## Licence

[MIT](LICENSE).
