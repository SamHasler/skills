# Broken link sharing a line with an unrelated code span

Case (h). Masking an earlier, unrelated code span on a line must not shift
the offsets used to find a later link on that same line.

See `some code` earlier on this line, and also a [broken link](nope-h.md) later on it.
