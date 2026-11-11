# review-commit-message

> [!IMPORTANT]
> **Requires the [`commit-message-criteria`](../commit-message-criteria/README.md) plugin.** The review applies that plugin's rules and stops if they are not installed. Installing this plugin installs `commit-message-criteria` automatically as a dependency. On Claude Code versions without plugin dependency support, install both:
>
> ```
> /plugin marketplace add SamHasler/skills
> /plugin install commit-message-criteria@samhasler
> /plugin install review-commit-message@samhasler
> ```

Reviews whether a commit message adequately and clearly describes what its diff does: missing behaviour changes, bug fixes, features and API changes, and unclear wording. Use it on a commit, or on an uncommitted message and its staged diff.

## What it does

The agent reads the diff and the message, loads the `commit-message-criteria` skill, applies every section of it, and reports four lists:

- **Split**: the proposed parts, in landing order, when the diff holds changes that belong in separate commits
- **Additions**: changes the criteria say the message must mention but it does not, each with a suggested wording
- **Wording**: breaches of the criteria's wording rules, each quoted with a replacement
- **Ignored**: minor changes deliberately not raised, so each omission is visibly a choice

The review does not cover format: title rules, wrapping, body layout and ticket references stay with the repository's own tooling or review.

## Install

### Claude Code

Install `commit-message-criteria` first, as above, or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install commit-message-criteria@samhasler
claude plugin install review-commit-message@samhasler
```

Run the review with `/review-commit-message:review-commit-message`, optionally followed by a commit.

### Other agents

Copy `skills/review-commit-message/` and the `commit-message-criteria` plugin's `skills/commit-message-criteria/` into your agent's skills folder. Neither skill has scripts or hooks.

## Development

```bash
claude plugin validate plugins/review-commit-message --strict
```

Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
