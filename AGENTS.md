# Agent instructions

Rules for any agent working in this repository. The files show what the repository contains; this file covers what they do not.

## Packaging

- Every skill installs on its own.
- Skills share a plugin only when neither can work without the other, such as a skill and the agents or the second skill it dispatches.
- A skill that only needs another skill installed stays its own plugin. Its README says so at the very top, before anything else, with the install commands for the plugin it needs.
- Plugin skills and agents are namespaced: `plugin:skill` and `plugin:agent`. Every `subagent_type` and every cross-skill reference uses the namespaced name.
- `${CLAUDE_PLUGIN_ROOT}` may not be expanded in a file opened with Read or in a shell. Wherever a skill runs a script, the skill also says how to find the plugin folder.
- A new plugin needs `.claude-plugin/plugin.json`, `package.json`, `README.md` and `CHANGELOG.md`, with skills under `skills/<skill>/`, agents under `agents/` and tests under `test/`. Its `package.json` has `"private": true`, the plugin name as `name` and the same `version` as `plugin.json`. Add an entry to `.claude-plugin/marketplace.json` and a row to the root README's table, then run `npm install` so the lockfile records the workspace.

## Versioning and release

- Versions use Changesets in an npm workspace, with one `package.json` per plugin. The `package.json` version is the source of truth.
- Every change that should reach users needs a changeset: run `npm run changeset` from the repository root and commit the generated `.changeset/*.md` file with the change. Installed copies update only when the version changes.
- Never edit `version` in `package.json` or `plugin.json` by hand, and never hand-write a `CHANGELOG.md` entry.
- `npm run version` raises the versions, syncs them into each `plugin.json` and refreshes `package-lock.json`. CI runs `npm run check-plugin-version` and fails if the two differ.
- A new plugin starts at `0.0.0` in both `package.json` and `plugin.json`, with a `CHANGELOG.md` that holds only the `# Changelog` title. Its first release is a `minor` changeset: `npm run version` raises it to `0.1.0` and writes the changelog entry.
- A release is three steps on `main`: `npm run version`, a commit of what it changed, then `npm run release`. `npm run release` tags each plugin whose version has no tag yet, pushes `main` and the new tags, and creates a GitHub release for each new tag. The release notes are that version's section of the plugin's `CHANGELOG.md`. Running it again creates only what is missing.
- Releases run locally. There is no release workflow, because bot commits would bypass approval of commit messages.

## Commits and branches

- Never push a commit whose message the owner has not approved. Commit locally, report the SHA and subject, and push only after approval.
- End every commit message with a `Co-Authored-By` trailer naming the model.
- When adding plugins, make one commit per plugin.
- Work in a git worktree under `.wt/<slug>` rather than switching the main checkout, which may hold other work in progress.

## Content

- The repository is public. Include no employer or client details: ticket ids, merge request numbers, people, branch names, file names or real SHAs. The rule covers commit messages, changesets, issues, pull request descriptions and comments as well as files.
- Examples use neutral placeholders such as `PROJ-123` and `abc1234def`. Invent every example value; never copy one from a real run, ticket, branch or repository, even one that looks harmless.
- Never say where a value came from. "A prefix from a real project" still points at the project.
- Before committing or posting, read the text you are adding and ask whether it would tell a reader where its author works.
- Measured results stay in a plugin's `evidence.md`, anonymised. A skill calls its defaults a starting point.
- Write skills for any harness. Label Claude-Code-only mechanics as such and give a fallback.
- Use British English, plain direct statements and no mannered prose.

## Tooling

- Node 18 or later.
- Run the tests with `npm test` (`node --test`).
- Run `claude plugin validate . --strict` before committing a manifest change, and `claude plugin validate plugins/<name> --strict` for the plugin changed.
- Never use Python.
- Lint Markdown one file at a time. The markdown-lint skill's `--fix` on a folder runs Prettier over `.mjs` scripts as Markdown and corrupts them.
