# Table duplicate separator

Custom `table-duplicate-separator` (`MDW005`) fires on a second separator row
inside one table — nothing in `rules/` makes it fire, so it needs its own
fixture:

| A | B |
| --- | --- |
| --- | --- |
| x | y |
