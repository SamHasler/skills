---
"review-commit-message": minor
---

First release. The `review-commit-message` skill reviews a commit message against its diff by applying the `commit-message-criteria` skill, and reports a proposed split, missing additions, wording fixes and the changes it chose not to raise. It needs the `commit-message-criteria` plugin installed, and stops with an install instruction when that skill is missing.
