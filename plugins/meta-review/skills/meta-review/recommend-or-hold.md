# Which comments to recommend — rules for every synthesis

<!-- toc: none -->

Read by the synthesis subagent alongside its method, [`synthesis.md`](synthesis.md) or
[`synthesis-message.md`](synthesis-message.md). The method says when each rule here applies: the
first three sections while clustering, the last while writing the recommendation on which comments
to post. A rule here is stated once, so a change to it reaches every synthesis.

## Flag outright disagreement

Two judges landing on the same cluster is normal, not a disagreement — one may simply have said less
than the other. A disagreement is two judges asserting incompatible things about the same code or
text: one clears what another flags, or two recommend opposite fixes. When that happens, note it
against the cluster so every document that touches it carries the same flag: **`J1 and J2
disagree`**, bold, directly under the cluster heading, before anything else. Naming both positions is
enough — resolving which judge is right is the reader's job, not this step's.

**The exception is a written rule.** When one side cites a written rule, open the rule and read it. A
written rule is one the repository writes down — its `CLAUDE.md`, a document under `docs/`, a lint
config — or a rule in a skill that a judge was briefed with or cites, such as
`commit-message-criteria`. If the rule covers the code or text in question, it settles the
disagreement: keep the flag, add the rule's path and line beneath it, and treat the cluster as
resolved in favour of the rule. A judge praising code is not a position that outweighs a written rule
the code breaks.

A skill's rule gives way to the repository's. It settles nothing when:

- a repository rule covers the same point;
- the skill itself leaves that point to the repository's own rules; or
- the other side cites a repository rule that permits its position.

In those cases a repository rule that covers the point decides the disagreement. If none does, the
cluster stays held.

## Drop, and do not cluster

**Any comment on the commit message's `Co-Authored-By` trailer**: its presence, position, casing or
the model it names. Judges are told it is out of scope, because no such comment has been correct: a
judge cannot know which model wrote the code, and compares the trailer with its own model instead.
Say in `meta-review.md` which judge raised it anyway. A comment about stray text elsewhere in the
message, such as a leftover editor template, is still a comment.

**Any comment that matches an entry in `settled.md`**, when the brief gives that file. The entry
records a pattern the repository has decided not to act on, with its reason. Say in `meta-review.md`
which judge raised it and which entry it matched, naming the entry, so a wrong match can be seen and
the entry corrected. A comment that only resembles an entry, because the reason does not apply to
this code, is kept.

**Any finding that concludes "no action"**, unless it records a defect. Say in `meta-review.md` which
judge raised it. Praise is not affected.

## Hold what an earlier round passed

In a round after the first, when a cluster matches a row in an earlier round's `triage.md` whose
disposition is "passed", mark it 🙈 with the status "passed in round N". Link that row's comment in the
earlier round's aggregate, for example `[round 1's C04](../<run folder>/aggregate-by-priority.md#C04)`,
and repeat the earlier reason in a few words. Still record the cluster and which judges raised it, so
judge scoring counts it. A comment that only resembles the row is kept.

**Before holding a comment because it would reverse a fix made after an earlier round, check whether
it offers an alternative that keeps that fix.** If it does, recommend the alternative (🙋‍♂️): write it
as the comment's proposed change, and name the fix it keeps.

## Recommend or hold

End the aggregate with a **recommendation on which comments to post**, and the reasoning. The
recommendation may cover all of them. More often it does not, and the reasons are worth naming
because each is a judgement the reader would otherwise have to redo. Hold a comment (🙈) when:

- A larger comment asks for a rewrite that would delete or resolve the lines a smaller one is about —
  post the rewrite, hold the nits inside it. The commit message is the exception: when another
  recommended comment already rewrites a paragraph of it, recommend a comment on that paragraph too,
  even a minor one, so that one rewrite takes in both.
- The issue is in code the diff did not touch — a follow-up ticket, not a review comment. The two
  findings judges may raise on unchanged lines are not held for this reason: a line the change makes
  newly wrong, and a literal repeated beside lines the commit edits in the same file.
- The comment is already recorded in the ticket or the working notes, and the author has decided the
  point the comment raises. A ticket or notes that record the reason for a change do not decide
  whether the commit message states it.
- The comment contradicts a decision the author documented — raise it with them, do not re-litigate in
  a comment thread.
- The comment belongs to another team — QA's suites, a shared library — and the code review is the
  wrong channel.
- The question it asks is already answered in the commit message.
- The comment is one half of a flagged disagreement and nobody has resolved it yet — hold it and say
  so, rather than silently picking a side by choosing which judge's wording to post. A disagreement
  that a written rule settles is resolved: recommend the side the rule supports, and cite the rule.

**Write that a decision was "agreed", or that code or text is "deliberate", only when one of your
inputs names a written source for it**, such as the ticket, the working notes, the commit message, a
written rule or an earlier round's `triage.md`, and name that source beside the word. Otherwise write
"no source". The rule covers hold reasons, statuses and comment text.

**A nitpick is recommended (🙋‍♂️), not passed, when its fix touches one line, or one expression
repeated in one place, and does not change behaviour.** The fix costs less than the thread about it.
The recurring cases:

- a non-null assertion (`!`) where the callee accepts an optional;
- removing a redundant alias, a duplicated expression or an unreachable branch;
- commit-message wording, including a redundant phrase or a typo;
- renaming a type to a descriptive name, including a mechanical rename across files.

Other nitpicks are still passed unless one of the reasons above, or something else, justifies
recommending them.

**A commit-message comment that asks for a missing reason is recommended (🙋‍♂️), not passed as a
nitpick**, even when a reader could infer the reason, and even when the ticket or the working notes
record it: the message must state its own reasons. Hold it only for one of the reasons above, such
as the commit message already stating the reason, or when the reason the comment proposes is wrong.
Check a proposed reason against the diff, and name the line or source that refutes it.

**The author having approved the text is not a reason to hold a comment.** An approval of a draft —
its wording, a message, a commit message — says the author was content with it before this review,
not that they decided the point a judge has now raised. A comment on approved text is held only for
one of the reasons above; otherwise recommend it like any other, and let the author decide.
