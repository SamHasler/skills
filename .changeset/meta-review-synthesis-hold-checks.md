---
"meta-review": patch
---

Synthesis makes three checks before it holds a comment. It writes that a decision was "agreed" or
"deliberate" only when one of its inputs names a written source, and otherwise writes "no source".
It recommends a commit-message comment, even a minor one, when another recommended comment already
rewrites the same paragraph. When a comment would reverse a fix made after an earlier round but
offers an alternative that keeps the fix, synthesis recommends the alternative.
