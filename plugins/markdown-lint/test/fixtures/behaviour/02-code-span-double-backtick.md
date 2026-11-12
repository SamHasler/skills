# Whole link inside a double-backtick code span

Case (b). The real motivating case: the link's own text already uses a single backtick, so the
worked example is wrapped in a double-backtick span instead —
`` [`nope-b.md`](nope-b.md) `` — and is still never a link. `link-target`
must not report it, even though `nope-b.md` does not exist.
