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

A comment the diff adds to explain a non-obvious choice — why the code types instead of
pasting, why a test waits on one element rather than another — usually belongs in the
commit message instead. When writing, put the reason in the message and leave the
comment out. When reviewing, flag each such comment and check that the message gives
the same reason; if it does not, the message is missing it.

A reason belongs in the commit message when it explains the change: why this approach
was taken now, or what was tried and dropped. A reason can stay in the code when a later
reader of the code needs it whatever the history: a value that looks wrong but is
deliberate, or a constraint that is not visible where the code is used. Keep such
comments short, and follow the repository's own guidance on comments where it has any.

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

## Wording

- **No coined phrases.** A phrase coined while working on the change, to explain a
  concept or as shorthand for something, means nothing to a reader who was not there:
  "the load-more guard", "the stale-count path", "the double-fetch". Replace it with a
  longer phrase built from terms the reader already knows: code identifiers, domain
  terms and the team's established terms. "Reset the load-more guard" becomes "Reset
  the item count the list records on each next-page request".
- **One idea per sentence.** Split a sentence that carries two separate ideas, which
  usually shows as clauses joined by "and", "which", "while" or "however". A short
  sentence whose clauses make one point can keep them. Aim for 25 words or fewer.
- **No mannered prose.** State what changed and why, with no metaphor or flourish:
  "move the retry logic into `useFetch`", not "give the retry logic a new home".
- **Name things.** Never open a sentence with a bare "This", "It" or "That" standing
  for a thing, and do not use "it" or "that" for a thing mid-sentence. Use a noun
  phrase. "This commit" is fine.
