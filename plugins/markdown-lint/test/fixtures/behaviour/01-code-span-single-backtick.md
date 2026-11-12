# Whole link inside a single-backtick code span

Case (a). CommonMark resolves code spans before link syntax, so a link
written wholly inside a single-backtick span is never a link at all —
`[nope-a.md](nope-a.md)` here is literal text. `link-target` must not
report it, even though `nope-a.md` does not exist.
