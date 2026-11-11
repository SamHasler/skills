# commit-message-criteria

Content rules for any commit message: what it must say about its diff, and how plainly. The skill covers content only. Title length, wrapping, body layout and ticket references stay with the repository's own conventions or commit-message skill.

## What it does

The agent loads the skill whenever it writes, amends, rewords, squashes or reviews a commit message. The skill tells it to:

- classify every change in the diff as code organisation, bug fix, feature, behaviour change or API change, and say what each kind needs in the message
- check a commit labelled as a refactoring for behaviour changes it hides, such as removed parameters or changed conditional logic
- move reasons for non-obvious choices out of new code comments and into the message
- propose a split when the diff holds three or more distinct changes, or two unrelated ones
- word the message plainly: no phrases coined while working on the change, one idea per sentence, no metaphor, and noun phrases instead of a bare "This" or "It"

The [`review-commit-message`](../review-commit-message/README.md) plugin uses these rules to review an existing message against its diff.

## Install

### Claude Code

```
/plugin marketplace add SamHasler/skills
/plugin install commit-message-criteria@samhasler
```

or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install commit-message-criteria@samhasler
```

The skill appears as `/commit-message-criteria:commit-message-criteria`, and the agent loads it by itself when a commit message is being written or reviewed.

### Other agents

Copy `skills/commit-message-criteria/` into your agent's skills folder. The skill has no scripts or hooks.

## Development

```bash
claude plugin validate plugins/commit-message-criteria --strict
```

Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
