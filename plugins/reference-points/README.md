# reference-points

Short codes for questions, decisions, options, findings, risks, steps and actions, an end-of-turn status update, and numbering that survives context compaction.

## What it does

In Claude Code, the plugin's hook gives the agent the skill's rules at the start of every session and again after each context compaction. The rules tell the agent to:

- give each item a code such as `Q01`, `D01` or `F01` when it presents three or more questions, decisions, options, findings, risks, steps or actions, or two or more items the user might approve separately
- present each choice as options under a question, mark the recommended option ➡️ and say why it is recommended
- keep question, option and step codes in chat, and write only decisions, findings, risks and actions into documents
- end each hand-back with a status update that lists the items still open and those the reply closed, and keep listing an open item until it is closed
- after a compaction, continue each sequence from the highest code already issued, and list again every item that was open before it; the hook reads both from the session transcript

Because open items survive compaction, you can leave a question unanswered until you are ready to decide. It stays in every status update, so it is neither forgotten nor settled without you.

An example reply, how the plugin works, setting up a register, design notes and credits: [`skills/reference-points/README.md`](skills/reference-points/README.md).

## Install

### Claude Code

```
/plugin marketplace add SamHasler/skills
/plugin install reference-points@samhasler
```

or from a shell:

```bash
claude plugin marketplace add SamHasler/skills
claude plugin install reference-points@samhasler
```

**Requires Node.js 18 or later on `PATH`.** The plugin's hook is a Node script. Claude Code's native installer does not install Node, so check `node --version` first. Without Node the hook fails with a visible error and the rules are not injected.

### Other agents (Codex, Copilot, Gemini, skills.sh)

Install the `reference-points` skill by your agent's usual route, then add this line to your `AGENTS.md`:

```
At the start of every session, and again after any context compaction, load the reference-points skill and follow it.
```

These agents get the rules but not the compaction counters: nothing restores the highest issued codes, so numbering may restart after compaction.

## Development

```bash
node --test "plugins/reference-points/test/*.test.mjs"
claude plugin validate plugins/reference-points --strict
```

Add a changeset for every change that should reach users (`npm run changeset` from the repository root): installed copies update only when the version changes. See [Contributing](../../README.md#contributing).
