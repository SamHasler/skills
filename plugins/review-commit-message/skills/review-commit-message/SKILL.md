---
name: review-commit-message
description: Review whether a commit message adequately and clearly describes what its diff does — missing behaviour changes, bug fixes, features and API changes, and unclear wording. Use on a commit or an uncommitted message and its staged diff.
---

# Review a commit message against its diff

1. Read the diff and the message: `git show <rev>` for a commit, or the staged diff
   and the message file for an uncommitted one.
2. Invoke the `commit-message-criteria` skill and apply every section of it to the
   diff and the message. Installed from its plugin, the skill is named
   `commit-message-criteria:commit-message-criteria`. If neither name is available,
   stop and tell the user to install the `commit-message-criteria` plugin.
3. Report these lists:
   - **Summary** — the message's main points in one sentence, or a note that the
     message has no clear main points
   - **Split** — only when the criteria's "One change per commit" check fires: the
     proposed parts, in landing order
   - **Additions** — changes the criteria say the message must mention but it does
     not, each with a one-line suggested wording
   - **Cuts** — detail that serves none of the main points, each quoted, with where it
     goes instead: nowhere, or a code comment when the criteria's "Reasons in code
     comments" test says so. When the body is longer than the criteria's length, the
     first item gives its line count, even if nothing else is listed
   - **Wording** — breaches of the criteria's "Wording" section, each quoted with a
     replacement
   - **Ignored** — minor changes deliberately not raised, so each omission is
     visibly a choice

A commit message is a concise summary and sacrifices grammar for concision.
Suggested wording does the same. Do not ask for every change to be covered, only
for those the criteria require. Weigh Additions against Cuts: when the message is
already past the criteria's length, say which cut makes room for each addition.

When the message is a revision of one reviewed before, review the whole message
again, from the title down, not only the lines that changed. Fixes applied one at a
time are how a message grows past the criteria's length.

This review does not cover format — title rules, wrapping, body layout, ticket
references. Those are repository conventions; leave them to the repository's own
tooling or review.
