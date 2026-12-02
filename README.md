# skills

Sam Hasler's Claude Code plugins, published as a plugin marketplace. Each plugin installs separately.

| Plugin                                                               | What it does                                                                                                                                                                                                     |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [reference-points](plugins/reference-points/README.md)               | Short codes for questions, decisions, options, findings, risks, steps and actions, an end-of-turn status update, and numbering that survives compaction.                                                         |
| [commit-message-criteria](plugins/commit-message-criteria/README.md) | Content rules for commit messages: what a message must say about its diff, when a commit should be split, and how plainly to word it.                                                                            |
| [review-commit-message](plugins/review-commit-message/README.md)     | Reviews whether a commit message adequately and clearly describes its diff. Requires commit-message-criteria.                                                                                                    |
| [meta-review](plugins/meta-review/README.md)                         | Runs several reviewers over the same commit in parallel and compares them, to see which found problems worth the tokens it used. Auto mode also triages, fixes and re-reviews until the commit is ready to push. |
| [markdown-lint](plugins/markdown-lint/README.md)                     | Lints related Markdown documents for broken links and anchors, path separators, line references, tables and stale contents lists, and repairs much of it with --fix.                                             |
| [samhasler-all](plugins/samhasler-all/README.md)                     | Installs all five plugins above with one command. Contains no skills of its own.                                                                                                                                 |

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
```

You can also choose plugins from **+**, then **Add plugins**. The same `/plugin` commands work in a Claude Code session in the terminal.

## Contributing

Each plugin is a private npm workspace package (`plugins/<name>/package.json`), versioned with [Changesets](https://github.com/changesets/changesets). Installed copies update only when a plugin's version changes, so every change that should reach users needs a changeset.

```bash
npm install
npm run changeset      # choose the plugin and the bump, and write the CHANGELOG entry
```

Commit the generated `.changeset/*.md` file with the change. To release, run `npm run version`: it applies the pending changesets to each plugin's `package.json` and `CHANGELOG.md`, then copies the new version into its `.claude-plugin/plugin.json` and refreshes `package-lock.json` with the new versions. CI fails if a `plugin.json` version differs from its `package.json`.

A new plugin needs a `package.json` with `"private": true`, the plugin's name as `name`, and the same `version` as its `plugin.json`. It starts at version `0.0.0` in both files, with a `CHANGELOG.md` that holds only the `# Changelog` title. Its first release is a `minor` changeset, written like any other: `npm run version` raises the plugin to `0.1.0` and writes the changelog entry from the changeset.

```bash
npm test
claude plugin validate . --strict
```

## Credits

Reference Points is derived from IndyDevDan's [fixing-smartass-opus-5](https://github.com/disler/fixing-smartass-opus-5) and his video [FIXING Opus 5: PROOF that Prompt Engineering IS NOT DEAD](https://www.youtube.com/watch?v=S_QdQ1G4GlU&t=802s). Details in the [skill's README](plugins/reference-points/skills/reference-points/README.md#credits).

## Licence

[MIT](LICENSE).
