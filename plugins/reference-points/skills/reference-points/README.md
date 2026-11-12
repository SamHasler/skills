# reference-points

For people who have the plugin installed. The rules the agent follows are in [`SKILL.md`](SKILL.md); most of the design notes below are about Claude Code.

- [What it does](#what-it-does)
- [Example](#example)
- [How it works](#how-it-works)
- [Setting up a register](#setting-up-a-register)
  - [One session](#one-session)
  - [Several sessions](#several-sessions)
- [If the rules don't appear](#if-the-rules-dont-appear)
- [Design notes](#design-notes)
  - [Why questions, options and steps stay out of documents](#why-questions-options-and-steps-stay-out-of-documents)
  - [Claude Code](#claude-code)
- [Credits](#credits)

## What it does

Short codes for the things a coding agent and its user need to refer back to: questions, decisions, options, findings, risks, steps and actions. The agent numbers them (`Q01`, `D01`, `F01`, ...), renders choices as options under a question with a recommendation marked ➡️, and ends each hand-back with a status update listing what is open, shut and outstanding. The numbering survives context compaction.

| Kind     | Code  | Lives in           |
| -------- | ----- | ------------------ |
| Question | `Q01` | chat only          |
| Step     | `S01` | chat only          |
| Action   | `A01` | chat and documents |
| Decision | `D01` | chat and documents |
| Option   | `O01` | chat only          |
| Finding  | `F01` | chat and documents |
| Risk     | `R01` | chat and documents |

Questions, options and steps are the working conversation, so their codes mean something only inside the session. Everything else can be written into a document, which must make sense on its own; see [Why questions, options and steps stay out of documents](#why-questions-options-and-steps-stay-out-of-documents).

## Example

A made-up reply from the middle of a session, each line describing itself. Before it, the session had already issued F01–F06, R01–R03, D01–D02, A01, S01–S04, Q01–Q11 and O01–O25, and the user had just answered `Q11 O24`.

The reply is deliberately noisy, because it uses every kind of code at once to show them all. Real replies are more sparing: a code appears only when there are three or more of something, or two or more items the user might approve separately, and a short answer carries none.

> Q11 is settled with O24, so S04 is done, and S04 is what mitigates R02.
>
> 🔍 F07 — this is a new finding: its number follows F06, the last one issued this session\
> ⚠️ R04 — this is a new risk: something that could go wrong\
> 🤝 D03 — this is a new decision only the user can make, and it is also written into a document\
> 🏃 A02 — this is a new action only the user can perform, such as installing something\
> 👣 S05 — this is a step the agent will perform once the user approves it\
> 👣 S06 — this is another step, and it needs S05
>
> ❓ Q12 (F07, R04) — this is a new question, citing the finding and risk it is about:\
> 🔮 O26 — this is an option: its number follows O25, the last option issued this session\
> 🔮 O27 ➡️ this is another option, and the arrow marks it as recommended\
> 🔮 O28 — this is a third option
>
> ➡️ O27. This line says why O27 is recommended.
>
> ❓ Q13 (D03) — this is a second new question, and its options carry on from O28:\
> 🔮 O29 ➡️ this is the recommended option\
> 🔮 O30 — this is the alternative
>
> ➡️ O29. This line says why O29 is recommended.
>
> - ⚠️ Mitigated: R02
> - ⚠️ Unmitigated: R01, R04
> - ❓ 1 Shut: Q11
> - ❓ 3 Open: Q09, Q12, Q13
> - 👣 1 Done: S04
> - 👣 2 Todo: S05, S06
> - 🏃 2 Todo: A01, A02

The list at the end of the reply is the status update:

- **Mitigated: R02** — closed by this message: S04 dealt with it.
- **Unmitigated: R01, R04** — every risk still open. R01 is from earlier in the session, R04 is new. R03 was mitigated in an earlier message, so it is left out.
- **Shut: Q11** — the question this message closed. Questions shut in earlier messages are not repeated.
- **Open: Q09, Q12, Q13** — every question still waiting for an answer, old and new. Q09 was asked several messages ago and is still open.
- **Done: S04** — the step completed in this message, once Q11 approved it.
- **Todo: S05, S06 and A01, A02** — work still outstanding: steps for the agent, actions for the user. A01 is from earlier in the session.

Every number is listed individually rather than as a range, so each one can be copied and searched for. The user can then answer in a few characters: `Q12 Agreed, Q13 O30, S05 yes`. "Agreed" accepts the recommended option (O27); naming an option (O30) picks a different one.

## How it works

A `SessionStart` hook runs on `startup`, `clear` and `compact`. It injects the body of `SKILL.md` into the main agent's context, so the rules are present from the first turn and come back after every compaction without the agent having to invoke anything. On `compact` it also reads the session transcript and appends the highest code issued so far for each kind, so the agent continues numbering instead of reissuing a number. It appends the open rows of the last status update too, because a compaction summary can leave out which questions, steps, actions and risks are still open.

A register is a file where the agent records decisions, findings, risks or actions under their numbers. A session has one only when it already writes such a file, or when you or a brief name one; otherwise every code stays in chat and the agent numbers it from the session's own sequence. With a register, the agent writes each item there before using its number in chat.

When several sessions work together, each numbers its own questions, steps and options. Decisions, findings, risks and actions that all of them need go in a shared register, and a session takes the next number by appending an entry to it, so two sessions cannot take the same one. An item about one session's own work goes in that session's register instead. The counters the hook restores cover only the session's own codes; for a register, the agent re-reads the file.

Hook output is delivered as `additionalContext`, which reaches the main agent and not its subagents. A subagent that loads the skill some other way is told by its first line to set it aside: a subagent's final message is a return value, and codes or status updates there misfire.

## Setting up a register

The agent keeps a register only when it already writes one or you ask for one. These are example instructions to give it; change the paths and kinds to suit your project.

### One session

> Keep a register for this work in `notes/register.md`. Record each decision as a heading `### D<n> — Open — <title>`, and change its status to Decided or Superseded in place rather than moving it. Record findings, risks and actions as `### F<n> — <title>`, `### R<n> — <title>` and `### A<n> — Open — <title>`. Keep entries in numeric order. Write each entry before you use its number in chat, and link a long write-up from its entry instead of putting it in the register.

### Several sessions

One session coordinates. It sets up the shared register:

> Create `notes/<task>/register.md`, a register shared by every session working on this task. It holds decisions and actions as lifecycle headings (`### D<n> — Open — <title>`), and findings that affect more than one session as `### F<n> — <title>`. Give each session its own register, `notes/<task>/<session>.md`, for the risks and findings that concern only its work. At the top of the shared register, state these rules:
>
> - To issue a new number, read the register, append a stub entry with the next number, and only then use the number in chat. If the write fails because the file changed, re-read it and take the next number.
> - After a compaction, re-read the register before issuing a number.
> - Every entry says which session raised it.
> - An item that concerns one session's work goes in that session's register, and is cited elsewhere with the session's name in front: `api-tests F3`.
> - Question, step and option codes stay in their session. Quote one elsewhere only with the session's name in front.

Each of the other sessions gets a brief like this:

> Read `notes/<task>/register.md` and follow the rules at its top, then your own register, `notes/<task>/<session>.md`. Whenever you add an entry to the shared register, message the coordinating session with its number and title.

The retry rule depends on the write failing when the file has changed. In Claude Code the Edit tool refuses to write a file that changed since it was last read, so two sessions appending at once cannot overwrite each other.

## If the rules don't appear

Ask the agent to quote the line in its context that starts "The reference-points plugin injected these rules". If it has none:

- Run `node --version`. The hook is a Node script; Claude Code's native installer does not install Node, and without it the hook fails.
- Look for a hook error at the start of the session.
- Check the plugin is enabled: `claude plugin list`.

## Design notes

### Why questions, options and steps stay out of documents

Questions, options and steps are working conversation, so their codes exist only in the session. Decisions, findings, risks and actions can be written into documents, and a document must make sense to a reader who never saw the session, so it never cites a chat code. The link runs one way: a chat question about something written down cites it (`❓ Q15 (R02, D02)`), and when an answer creates a decision the agent says so with both codes (`D07 records Q12 O27`), so searching the transcript for `D07` finds the discussion behind it. A decision written into a document names its options in words: in an [evaluation](evidence.md), agents copied the chat's option numbers into a plan's decisions, where they meant nothing to a reader of the plan.

A brief for a subagent follows the same rule, for the same reason: the subagent never sees the session either. The brief states what a question, option or step contains, never its code or a paraphrase of it, because a subagent copies the references it is given into the files it writes and its reply. The rule was added after an agent put question codes into a brief and the subagent wrote them into its report.

### Claude Code

**Why a hook and not a Claude Code mod.** A mod's `prompt.compose` and `prompt.context` events would put the rules in the system prompt or the first message without a shell or Node. Measured on Claude Code 2.1.293 on 2026-10-09: both fire in a headless `claude -p` session, and neither fires in the Claude Desktop app's Code tab, even in a session started with the mod already installed. A command hook is the channel that works in both.

**Why not an agent started with `claude --agent`.** An agent definition would carry the rules in its own system prompt, but it only applies when a session is started as that agent, which the Claude Desktop app cannot do ([anthropics/claude-code#50585](https://github.com/anthropics/claude-code/issues/50585), closed for inactivity rather than implemented), and nothing stops the same agent being spawned as a subagent.

**Why codes have a leading zero.** The Claude Desktop app's in-conversation search (Ctrl+F in the Code tab) does nothing for queries shorter than three characters ([anthropics/claude-code#92634](https://github.com/anthropics/claude-code/issues/92634)), so `Q1` cannot be searched for and `Q01` can. The zero goes once that is fixed.

## Credits

Reference Points started as section 2 of [`sr_opus_5_system_prompt.md`](https://github.com/disler/fixing-smartass-opus-5/blob/main/sr_opus_5_system_prompt.md) in IndyDevDan's [fixing-smartass-opus-5](https://github.com/disler/fixing-smartass-opus-5), presented in his video [FIXING Opus 5: PROOF that Prompt Engineering IS NOT DEAD](https://www.youtube.com/watch?v=S_QdQ1G4GlU&t=802s) (from 13:22). It has since been heavily modified. Used under the MIT License, Copyright (c) 2026 IndyDevDan.
