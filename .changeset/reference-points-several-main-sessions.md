---
"reference-points": minor
---

Several main sessions can now work together without their codes colliding.

- A session started by another session is a main agent. The rules now say so, because a session whose first turn is a brief from another session could take itself for a subagent and drop the codes and status updates.
- Question, step and option codes belong to one session. A brief or message to another session states what they contain; if it also gives the code, it prefixes it with the sending session's name (`api-tests Q03`). Decision, finding, risk and action codes go into a brief or message only when it names their register.
- A file where decisions, findings, risks or actions are recorded under their numbers is now called a register. A session has one only when it already writes such a file, or when the user or a brief names one. Without one, every code stays in chat, numbered from the session's own sequence.
- With a register, the agent decides which register an item belongs in and writes it there before using its number in chat. A shared register holds only what other sessions need; an item about one session's own work goes in that session's register.
- A number is allocated by writing it: read the register, append a stub entry with the next number, and use the number only once the write succeeds, re-reading and taking the next number if the file changed.
- After compaction the restored counters cover the kinds the session numbers itself. For a kind kept in a register, the agent re-reads the register before issuing the next number.