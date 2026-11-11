# Plugins

Each folder here is one Claude Code plugin, listed in [`../.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json) and installed on its own.

Agents working in the repository follow the rules in [`../AGENTS.md`](../AGENTS.md); the sections below are the same steps for people.

- [Packaging rule](#packaging-rule)
- [Updating a plugin](#updating-a-plugin)
- [Adding a plugin](#adding-a-plugin)

## Packaging rule

Every skill is separately installable. Skills share one plugin only when neither can work without the other, such as a skill and the agents or the second skill it dispatches. A skill that merely needs another skill installed stays in its own plugin, and its README says so at the very top, before anything else, with the install command for the plugin it needs.

## Updating a plugin

Run every command from the repository root.

1. Edit the files under `plugins/<name>/`.
2. Run `npm run changeset`, choose the plugin and the bump, and write the changelog text. Commit the generated `.changeset/*.md` file with the change. Installed copies update only when the version changes, so a change without a changeset never reaches users.
3. Leave `version` alone in `package.json` and `.claude-plugin/plugin.json`. At release, `npm run version` applies the pending changesets to each plugin's `package.json` and `CHANGELOG.md`, then `scripts/sync-plugin-version.mjs` copies each new version into its `plugin.json`, and `npm install --package-lock-only` records the new versions in `package-lock.json`. CI runs `npm run check-plugin-version` and fails if the two differ.
4. Run the tests: `npm test`.
5. Validate the manifests:

   ```bash
   claude plugin validate . --strict
   claude plugin validate plugins/<name> --strict
   ```

## Adding a plugin

A new plugin needs:

- `.claude-plugin/plugin.json`, `package.json`, `README.md` and `CHANGELOG.md`, with skills under `skills/<skill>/`, agents under `agents/` and tests under `test/` (`*.test.mjs`, run by `node --test`)
- a `package.json` with `"private": true`, the plugin's name as `name`, and the same `version` as its `plugin.json`
- an entry in `.claude-plugin/marketplace.json` and a row in the root README's table
- `npm install`, so `package-lock.json` records the new workspace

The plugin starts at version `0.0.0` in both files, with a `CHANGELOG.md` that holds only the `# Changelog` title. Its first release is a `minor` changeset, written like any other: `npm run version` raises the plugin to `0.1.0` and writes the changelog entry from the changeset.
