# Table pipe style

Built-in `MD055` (table-pipe-style) fires when a row's leading/trailing pipe
style disagrees with the table's own header row — nothing in `rules/` makes
it fire, so it needs its own fixture:

| A | B |
| --- | --- |
| x | y |
x | y
