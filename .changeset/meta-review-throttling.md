---
"meta-review": minor
---

Auto mode throttles itself against the plan's usage limits, where a tool reports them. Before each round after the first, it adds the round's estimated cost, from the last round of the same kind, to each limit's usage; past 50%, if that total is more than the share of the limit's window that has passed, it posts a `⏸️ Pausing meta-review` message with the resume time and waits in a background command. A message from the user during the pause keeps it paused, and a pause that would last more than 5 hours becomes a question. Throttling is on unless the user's standing instructions turn it off; `no throttling` and `with throttling` in the arguments override them for one run. Each round block gains a Usage line with each limit's usage before and after the round.
