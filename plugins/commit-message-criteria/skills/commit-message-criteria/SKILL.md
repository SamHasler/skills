---
name: commit-message-criteria
description: Content rules for any commit message — what it must say about its diff, and how plainly. Load whenever you write, amend, reword, squash or review a commit message, run `git commit`, or draft `COMMIT_EDITMSG`, including when a repository's own commit-message skill is in use — that skill covers format; this one covers content.
---

# Commit message criteria

<!-- toc: none -->

These criteria cover what the message says about the diff, and how clearly it says
it, not its format. Title
length, wrapping, body layout and ticket references are repository conventions;
follow the repository's own rules or tooling for those.

## Classification

Every change in the diff is one of:

- **Code organisation** — renaming, moving or restructuring with no behaviour
  change. May be left out.
- **Bug fix** — state the issue and how it was fixed.
- **Feature** — state the problem it solves or the use it enables.
- **Behaviour change** — state how the behaviour differs.
- **API change** — state what changed in the contract and why.

## Changes hidden in a refactoring

A type prefix such as `refactor:` claims zero behaviour change. Check the diff for
changes that break that claim:

- Removed props or parameters
- Changed or removed conditional logic, including conditional rendering
- Changed event handlers
- Hook or function migrations that change data flow, parameters or return types
- Bug fixes made along the way

Any of these is a behaviour change: mention it, and drop the `refactor:` prefix.

## Usually deserves mentioning

- New optional props or parameters with defaults that solve a specific problem
- Changes to shared test utilities — they introduce new testing patterns
- Files **moved** unchanged versus code **extracted** from an existing file. Say
  which, precisely.

## Usually left out

- Spelling corrections
- Renaming for clarity
- Pure formatting or code-style changes
- Test status, such as "all tests pass" — this is implicit

## Grey areas

These can go either way, depending on the change:

- File reorganisation without import changes
- Constants extracted for reuse within the same file
- Type annotation changes with no behavioural effect
- Comment updates

## Reasons in code comments

One test decides whether the reason for a non-obvious choice goes in a code comment or
in the commit message: does a later reader of the code need it, whatever the history?

- **Yes: a code comment.** A value that looks wrong but is deliberate, such as a
  pattern that matches an invisible character; a constraint not visible where the code
  is used, such as a control that does not exist until data loads; a step that a later
  editor would otherwise remove. Keep such comments short, and follow the repository's
  own guidance on comments where it has any.
- **No: the commit message.** The reason explains the change: why this approach was
  taken now, what was tried and dropped, or what the change gained.

A reason lives in one place. A reason kept in a comment is not repeated in the
message, and a reason given in the message is not repeated in a comment.

When reviewing, ask for a reason to move only by saying which half of the test its
current place fails. When the test does not clearly decide, leave the reason where the
author put it, so that later rounds of review do not move it back.

Comments that say what code does for a reader who cannot easily tell, such as a doc
comment on an exported helper, are not reasons and stay.

## One change per commit

Count the distinct changes in the diff: changes a reviewer would review, revert or
describe separately, such as a bug fix, a refactoring, a feature, a dependency change
or a test-only cleanup. A change and the test updates it needs count as one.

Three or more distinct changes, or two unrelated ones, mean the commit should be
split. Signs in the message: a title that needs a comma or "&" to cover the change,
and a body that moves between topics with "also", "and" or "finally".

Propose the split instead of writing or approving one message. For each part, give
what it contains, which parts must land before it, and the order in which every part
still builds and passes its tests on its own.

## Whole message

- **Main points first.** Before drafting, list the two to four things a reviewer must
  take away, such as what was replaced, what moved and what the change gained. Every
  paragraph serves one of them. Detail that serves none is left out.
- **Open with the gap.** The body's first sentence says what was missing or wrong, in
  the terms of someone who uses or reviews the feature, before it describes any code.
- **Leave out what the diff shows.** Which files changed, the names of fixtures and
  constants, and statements such as "adds a constant" are all visible in the diff.
  Keep a sentence only when a reviewer reading the diff would ask for it, or when the
  "Classification" section requires it. Do keep one sentence on behaviour that the
  diff does not make obvious, such as a value carried from one request to the next.
- **Readable in one pass.** As a starting point, aim for a body of about 15 lines. A
  longer body needs a reason a reviewer would accept, such as several behaviour
  changes that each need describing.
- **Revise by rewriting, not appending.** After applying any feedback, reread the
  message from the title down as a reader who has not seen it before. Merge paragraphs
  that cover the same point, check that no earlier sentence now contradicts a later
  one, and cut whatever no longer serves the main points. A revision that only adds
  lines usually leaves the message harder to follow.

## Wording

- **No coined phrases.** A phrase coined while working on the change, to explain a
  concept or as shorthand for something, means nothing to a reader who was not there:
  "the load-more guard", "the stale-count path", "the double-fetch". Replace it with a
  longer phrase built from terms the reader already knows: code identifiers, domain
  terms and the team's established terms. "Reset the load-more guard" becomes "Reset
  the item count the list records on each next-page request".
- **One idea per sentence.** Split a sentence that carries two separate ideas, which
  usually shows as clauses joined by "and", "which", "while" or "however". A short
  sentence whose clauses make one point can keep them. A list of the steps or parts
  of one operation is one idea: "The resolver filters, sorts and pages the results"
  stays one sentence. Aim for 25 words or fewer.
- **No mannered prose.** State what changed and why, with no metaphor or flourish:
  "move the retry logic into `useFetch`", not "give the retry logic a new home".
- **Name things.** Never open a sentence with a bare "This", "It" or "That" standing
  for a thing, and do not use "it" or "that" for a thing mid-sentence. Use a noun
  phrase. "This commit" is fine.
