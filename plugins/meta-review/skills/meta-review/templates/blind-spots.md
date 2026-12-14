# Blind spots

<!-- toc: none -->

Checks that came out of a panel of reviewers **all** missing the same thing. This file is both an
input and an output of the `meta-review` skill: the Blind spots reviewer runs the diff against every
entry here, and step 5 appends a new entry whenever a panel misses something.

Each entry is _trigger → check → why_. Keep them mechanical enough to act on without rereading the
ticket they came from.

## Example

The shape every entry takes. The heading is the **trigger** — the kind of change that should make a
reviewer reach for this entry. `Check` is the thing to actually do, phrased so it can be carried out
without knowing the story behind it. `Why` explains the mechanism, because an entry nobody
understands gets skipped. The italic line records where it came from, which is what makes it
credible rather than folklore.

> ## N. A change that \<does something whose consequences reach outside the diff\>
>
> **Check.** \<The specific search or comparison to run, naming the files or patterns.\>
>
> **Why.** \<The mechanism that makes this invisible to a reviewer reading only the diff.\>
>
> _From \<TICKET\>, \<YYYY-MM-DD\>, \<RUN_FOLDER\>, discovered via \<the
> non-judge mechanism that actually caught it — CI, a human reviewer after merge, a
> production incident, a later re-review at a different SHA; never "a judge caught it"\>:
> \<one sentence on what the panel missed and what it cost.\>_

Entries are numbered only for reference in conversation. The numbers carry no priority and nothing
links to them, so they can be renumbered or removed freely.
