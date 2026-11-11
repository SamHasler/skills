# When the experiment is the prompt, not the reviewer

<!-- toc: none -->

Read this only for a meta-review run that compares prompts rather than reviewers.

A run can compare _prompts_ rather than skills — does naming three concerns in one sentence find more
than three separate sentences, is a clause carrying its weight. Then two rules bind:

- **Every agent gets byte-identical scaffolding.** Only the prompt sentence differs. Anything else
  varying makes the result a comparison of scaffolding.
- **Drop the settled-decisions list.** It suppresses findings, and suppressing them unevenly across
  arms is exactly the contamination the comparison cannot survive. Say in the meta-review that it was
  omitted, so the finding counts are not compared against runs that had it.
