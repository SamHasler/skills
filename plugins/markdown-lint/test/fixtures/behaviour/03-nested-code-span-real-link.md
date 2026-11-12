# Real link whose text carries a nested code span

Case (c). The opening `[` here sits outside any code span, so this is a
real link and must still be checked normally, backticks and all:
[`config.ts:10`](nope-c.md). `nope-c.md` does not exist, so `link-target`
must report it — masking a nested span inside the link text must not
swallow the surrounding link.
