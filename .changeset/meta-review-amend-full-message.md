---
"meta-review": patch
---

An `amend!` fix commit made in auto mode now carries the complete replacement message, starting with its own title line, below the `amend! <original subject>` line and a blank line. Before, the instructions did not say the replacement needed a title, so `git rebase --autosquash` could take the first body line as the squashed commit's title.
