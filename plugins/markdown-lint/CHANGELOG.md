# Changelog

## 0.1.0

### Minor Changes

- 3583503: First release. The `markdown-lint` skill lints a set of related Markdown documents with markdownlint-cli2 and custom rules for broken links, missing heading anchors, path separators, table structure and stale tables of contents, and repairs much of it with `--fix`. Rules for the form of source line references are included but off by default. A default config ships with the plugin, and a user config at `$XDG_CONFIG_HOME/markdown-lint/config.jsonc` (or `~/.config/markdown-lint/config.jsonc`) is merged over it one rule at a time. `--print-config` prints the effective config for VS Code's `markdownlint.configFile`.
