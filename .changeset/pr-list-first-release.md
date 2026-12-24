---
"pr-list": minor
---

First release. A `pr-list` skill that creates and keeps current a one-table list of the pull requests or merge requests a ticket's work is split into, with a fixed set of states in `states.json`. A check script compares the list with git, and with `gh` or `glab` when one is signed in, and corrects the rows it is certain of. A typed-only `mr-list` alias assumes GitLab.
