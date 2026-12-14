# Settled comments

<!-- toc: none -->

Comment patterns that judges should stop raising in this repository. This file is an input to the
`meta-review` skill: every judge is given its path and told not to raise a comment that matches an
entry, and synthesis drops a comment that matches one and records which judge raised it and which
entry it matched.

Each entry gives the _pattern_, the repository's _norm or reason_ for not acting on it, and the
_runs_ that passed it. Keep an entry narrow enough that a comment either matches it or does not. A
reason that no longer holds, or a run where the pattern was fixed after all, is a reason to correct
or remove the entry.

## Example

The shape every entry takes. The heading is the **pattern** — the comment a judge keeps raising.
`Reason` is the repository's norm, or the decision that settled it, with its source, so a reader can
tell whether it still applies. The italic line lists the runs that passed it, which is what makes the
entry credible rather than folklore.

> ## N. \<The comment pattern, in the words a judge would use\>
>
> **Reason.** \<The repository's norm or the decision that settled it, and where it is written
> down. If no rule asks for the change, say so.\>
>
> _Passed in \<RUN_FOLDER\> (\<C numbers\>, \<file or place\>), \<RUN_FOLDER\> (\<C numbers\>)._

Entries are numbered only for reference in conversation. The numbers carry no priority and nothing
links to them, so they can be renumbered or removed freely.
