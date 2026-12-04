# Changelog

## 0.3.1

### Patch Changes

- ccf6634: Every item in a status update carries its code:

  - The status-update rules now say every listed item carries its code, and an outstanding step without one takes the next `S` number. Nothing had said so, and a session listed its steps as uncoded prose ("Todo: confirm CI passes") all day.
  - After a compaction, when a restored open row lists items without a code, the plugin says so and asks for each to be given its next code. The restored row had been the only example of a status row in context, so the session copied the uncoded form for the rest of the day.

- 0020ff3: After a compaction, a long restored open row with no comma in it is now cut short at a space. Before, such a row was not cut at all, so the injected text could pass Claude Code's 10,000-character limit.

## 0.3.0

### Minor Changes

- 648fb9e: Several main sessions can now work together without their codes colliding.

  - A session started by another session is a main agent. The rules now say so, because a session whose first turn is a brief from another session could take itself for a subagent and drop the codes and status updates.
  - Question, step and option codes belong to one session. A brief or message to another session states what they contain; if it also gives the code, it prefixes it with the sending session's name (`api-tests Q03`). Decision, finding, risk and action codes go into a brief or message only when it names their register.
  - A file where decisions, findings, risks or actions are recorded under their numbers is now called a register. A session has one only when it already writes such a file, or when the user or a brief names one. Without one, every code stays in chat, numbered from the session's own sequence.
  - With a register, the agent decides which register an item belongs in and writes it there before using its number in chat. A shared register holds only what other sessions need; an item about one session's own work goes in that session's register.
  - A number is allocated by writing it: read the register, append a stub entry with the next number, and use the number only once the write succeeds, re-reading and taking the next number if the file changed.
  - After compaction the restored counters cover the kinds the session numbers itself. For a kind kept in a register, the agent re-reads the register before issuing the next number.

### Patch Changes

- 448cc6d: Open items survive compaction:

  - After a compaction, the plugin re-injects the open rows of the last status update (unmitigated risks, open questions, todo steps and actions) alongside the highest code issued for each kind. A compaction summary had folded open steps into the text of a question, and the status updates after it dropped the step row.
  - The first status update after a compaction lists every open risk, question, step and action, and says so when an item's state is unknown.
  - A risk, question, step or action row appears in every status update while any of its items is open. "Other kinds need no tally" had been read as making the step row optional.

- a582ef6: Options are easier to read:

  - An option's pros and cons go on the option's own line (`🔮 O03 — what it is. Pros: …. Cons: ….`), never as a nested list. Markdown joined the next option line into the nested list item above it, so later options rendered inside the wrong bullet.
  - The recommendation line after the options always gives the reason in a sentence, even when the pros and cons already make the case.
  - The recommendation line and the option line marked ➡️ always name the same option. A recommendation that changed while a question was being written had been updated on the closing line only, so the two contradicted each other.

## 0.2.3

The agent now keeps questions and steps out of subagent briefs as well as files. A brief states what a question or step contains, never its code or a paraphrase of it, and carries no codes of any kind. Before sending a brief or writing a file, the agent checks it for codes and for references to questions, options or steps.

Option codes are now chat only, like question and step codes. A decision written into a file names the chosen option and the rejected ones in words.

## 0.2.2

The status update rules no longer contradict each other. One rule says a message sent while the agent still has work running is a progress note and gets no status update. A later line said to give one update per turn, which read as compulsory. That line now says at most one update per turn.

## 0.2.1

When an answer creates or settles a decision, the agent now names both codes in chat (for example `D07 records Q12 O27`), so a transcript search for the decision finds the question behind it. Questions cannot cite a decision that did not exist when they were asked, so this link was missing before.

## 0.2.0

Option codes no longer restart under each question or decision: they are one sequence for the session, so `O41` names one option however long ago it was offered. After compaction the hook now restores the highest option code too.

## 0.1.0

First release. The Reference Points rules as a skill, injected into the main agent at session start, after `/clear` and after compaction, with the highest issued code per kind restored after compaction. After a compaction the agent continues above the higher of the restored codes and any code the compaction summary shows.
