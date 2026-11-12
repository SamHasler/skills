# Tables

- [Target](#target)

## Target

Aligned markers must survive, and widths must come from the widest cell:

| A | Long header | R |
| :-- | --- | ---: |
| x | y | 1 |
| a much longer cell | z | 22 |

Centre alignment:

| K | V |
| :-: | :-: |
| a | b |

A cell containing an escaped pipe is one cell, not two:

| Expr | Meaning |
| --- | --- |
| `a \| b` | union |

Separator column count disagrees with the header:

| A | B | C |
| --- | --- |
| x | y | z |

Row cell count disagrees with the header:

| A | B |
| --- | --- |
| x | y | z |

Pipes in prose are not a table: a \| b, and | this | is not one.

This fenced example must stay exactly as written:

```
| A | B |
| --- | --- |
| x | y |
```
