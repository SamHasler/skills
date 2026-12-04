---
"reference-points": patch
---

After a compaction, a long restored open row with no comma in it is now cut short at a space. Before, such a row was not cut at all, so the injected text could pass Claude Code's 10,000-character limit.
