---
name: mr-list
description: GitLab shorthand for the pr-list skill. Create or update a ticket's mr-list.md, the one-table list of the merge requests its work is split into, with GitLab assumed rather than detected.
disable-model-invocation: true
---

# MR list

Follow the `pr-list:pr-list` skill ([`../pr-list/SKILL.md`](../pr-list/SKILL.md)) in full,
with one difference: treat the forge as GitLab without checking the `origin` remote. Name
the file `mr-list.md`, head the review column `MR`, and link merge requests as
`[!123](<URL>)`.

If a `pr-list.md` already exists for the ticket, keep using it, as `pr-list:pr-list` says,
and tell the user that the ticket's list is a `pr-list.md`.
