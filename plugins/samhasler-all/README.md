# samhasler-all

Installs every plugin in the `samhasler` marketplace with one command. The plugin has no skills of its own: its manifest lists the six plugins below as dependencies, and Claude Code installs them with it.

- [commit-message-criteria](../commit-message-criteria/README.md)
- [markdown-lint](../markdown-lint/README.md)
- [meta-review](../meta-review/README.md)
- [pr-list](../pr-list/README.md)
- [reference-points](../reference-points/README.md)
- [review-commit-message](../review-commit-message/README.md)

## Install

```
/plugin marketplace add SamHasler/skills
/plugin install samhasler-all@samhasler
```

## Installing the plugins separately

Each of the six plugins still installs on its own, for example `/plugin install markdown-lint@samhasler`. Install `samhasler-all` only to get all of them.

## Claude Code versions without dependency support

A Claude Code version that does not support plugin dependencies installs `samhasler-all` without the six plugins. Install each of them one by one instead.
