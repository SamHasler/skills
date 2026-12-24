---
"meta-review": patch
---

Judges no longer raise a finding on a line the commit does not change, unless the change makes that
line newly wrong; the one exception is a literal repeated beside lines the commit edits in the same
file, which may be raised as a nitpick. Judges and synthesis also drop a finding that concludes "no
action", unless it records a defect. Praise is not affected.
