# markdown-lint

Lints a set of related Markdown documents for structural rot: broken links to other files, heading anchors that no longer exist, mixed or backslash path separators, source line references written in the wrong form, malformed tables, and tables of contents that no longer match their headings. The plugin adds custom rules to [markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2), ships a default config as a starting point, and can repair much of what it finds with `--fix`.

<!-- toc-depth: 2 -->

- [What it checks](#what-it-checks)
- [Requirements](#requirements)
- [Install](#install)
- [Configuring](#configuring)
- [VS Code](#vs-code)
- [Other agents and plain shells](#other-agents-and-plain-shells)
- [Development](#development)

## What it checks

| Area               | Rules                                                                              |
| ------------------ | ---------------------------------------------------------------------------------- |
| Links              | `link-target`, `link-fragment`, `link-separator-mixed`, `link-separator-backslash` |
| Line references    | `link-line-form`, `link-line-unquoted` (off by default)                            |
| Tables             | `table-separator-count`, `table-duplicate-separator`, built-in `MD056`             |
| Tables of contents | `toc-required`, `toc-coverage`, `toc-order`, `toc-text-drift`, `toc-depth-hint`    |

Each rule, its severity and its options are in [`skills/markdown-lint/SKILL.md`](skills/markdown-lint/SKILL.md). The reasoning behind the defaults is in [`evidence.md`](evidence.md).

## Requirements

- **Node.js 18 or later** on `PATH`.
- **markdownlint-cli2** 0.23 or later, and **Prettier** 3 or later for `--fix`:

  ```bash
  npm i -g markdownlint-cli2 prettier
  ```

The plugin has no run-time dependencies of its own, so a plugin install needs no `npm install`.

## Install

### Claude Code

```text
/plugin marketplace add SamHasler/skills
/plugin install markdown-lint@samhasler
```

Or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install markdown-lint@samhasler
```

Run the skill with `/markdown-lint:markdown-lint`, or ask the agent to check the links and contents lists in a docs folder.

## Configuring

The shipped default is a general starting point. To change it, create a user config at `$XDG_CONFIG_HOME/markdown-lint/config.jsonc`, or at `~/.config/markdown-lint/config.jsonc` when `XDG_CONFIG_HOME` is unset or empty. The file is JSONC and holds rule settings in the same shape as the default's `config` key. Each rule you list replaces the default for that rule, whole, and rules you leave out keep the default. A file wrapped in markdownlint-cli2 option keys such as `config` is refused with exit code 2, because its rules would otherwise be ignored.

[`skills/markdown-lint/examples/config.jsonc`](skills/markdown-lint/examples/config.jsonc) is an example of a stricter house style: contents lists required in `notes/` and `plans/` folders, the line-reference rules on, `MD034` as a warning, and a `link-target` `allow` map for worked examples. Copy it and cut it down.

```bash
node skills/markdown-lint/scripts/lint.mjs --print-config   # the merged result
node skills/markdown-lint/scripts/lint.mjs --no-user-config docs/guide.md
```

Do not put a `.markdownlint-cli2.*` or `.markdownlint.*` file in a linted folder. markdownlint-cli2 prefers it to the config this plugin passes, which drops every custom rule and reports the folder clean. The script refuses to run when it finds one, unless given `--allow-discovered-config`.

## VS Code

Generate the effective config and point the markdownlint extension at it:

```bash
node skills/markdown-lint/scripts/lint.mjs --print-config > ~/markdown-lint.jsonc
```

Set the user setting `markdownlint.configFile` to that file. Generate it again after a plugin update or a change to the user config, because it holds absolute paths to the rules.

## Other agents and plain shells

The skill is a folder: copy `skills/markdown-lint/` into your agent's skills folder, or run the script directly. Nothing in the script depends on Claude Code.

```bash
node skills/markdown-lint/scripts/lint.mjs docs/guide.md
node skills/markdown-lint/scripts/lint.mjs --fix docs/guide.md
```

The exit code is 0 when only warnings are found, 1 when an error is found, and 2 when the script refuses to run.

## Development

From the repository root:

```bash
npm test
claude plugin validate plugins/markdown-lint --strict
```

Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
