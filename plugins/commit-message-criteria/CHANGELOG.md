# Changelog

## 0.1.0

### Minor Changes

- 6d3800f: First release. The `commit-message-criteria` skill: content rules for any commit message, covering how to classify each change in the diff, behaviour changes hidden in a refactoring, what usually deserves mentioning and what is usually left out, reasons that belong in the message rather than in code comments, when a commit should be split, and plain wording.

### Patch Changes

- c2c0dc5: "Whole message" gains two rules: open the body with what was missing or wrong, in the reader's terms, and leave out what the diff already shows, keeping one sentence on behaviour the diff does not make obvious.
- 51f10a8: "One idea per sentence" now counts a list of the steps or parts of one operation as one idea, so such a sentence is not split.
- ad4824d: Add a "Whole message" section: list the main points before drafting, aim for a body a reviewer reads in one pass, and revise by rewriting rather than appending. "Reasons in code comments" now leads with the one test that decides where a reason goes, keeps each reason in one place, and leaves a reason where the author put it unless a reviewer names the half of the test it fails.
