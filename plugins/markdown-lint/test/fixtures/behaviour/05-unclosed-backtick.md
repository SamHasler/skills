# Unclosed backtick run

Case (e). Per CommonMark, an opening backtick run with no matching
same-length closer later in the line is literal text, not a code span —
so it must not swallow anything after it.

A stray ` mark with no partner sits before a [broken link](nope-e.md) on this very line.
