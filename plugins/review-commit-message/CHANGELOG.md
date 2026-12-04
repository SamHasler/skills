# Changelog

## 0.1.0

### Minor Changes

- 817b5f0: First release. The `review-commit-message` skill reviews a commit message against its diff by applying the `commit-message-criteria` skill, and reports a proposed split, missing additions, wording fixes and the changes it chose not to raise. It needs the `commit-message-criteria` plugin installed, and stops with an install instruction when that skill is missing.

### Patch Changes

- 514ff19: A body past the criteria's length is now reported with its line count as the first Cuts item, and a revised message is reviewed whole rather than only where it changed.
- e20dbbe: The review now opens with a one-sentence summary of the message's main points and reports a Cuts list: detail that serves none of them, with where it goes instead. When the message is already past the criteria's length, each suggested addition names the cut that makes room for it.
