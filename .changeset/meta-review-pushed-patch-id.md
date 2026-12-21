---
"meta-review": patch
---

Before recording the Pushed SHA at the end of an auto-mode run, the session now checks that the pushed commit is the one the last round reviewed: its tree equals the reviewed tree, or its patch ID (`git --no-pager diff-tree -p --no-color <sha> | git patch-id --stable`) equals the reviewed commit's, so a push made after a clean rebase onto a newer main branch still counts. When neither matches, the session records nothing and asks the user whether to record the commit anyway or review it in another round.
