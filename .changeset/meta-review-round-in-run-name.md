---
"meta-review": patch
---

In auto mode, the run name ends with `— round <N>`, from round 1 up to the round cap, for example `PROJ-123 — MR2 B — abc1234def — round 1`. A multi-round run's handover shows one comment table per round under a `# Meta Review Summary — <RUN_NAME>` heading, and those headings differed only by SHA; they now carry the round, so rounds can be told apart while scrolling and matched to a dashboard of runs. Every document title and summary heading built from the run name gains the suffix. The run folder name is unchanged, and so is the first line of the round block, which already starts with the round number. A run not in auto mode, and runs made before the change, keep their names.
