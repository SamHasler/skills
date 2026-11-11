# Outcome summary — seed

<!-- toc: none -->

Shipped with the meta-review skill and read by judge scoring only when a project has too little history of its own. Anonymised: run ids are numbered, dates are months, and only judges the skill can offer without another skill installed are listed. Written by `score-judges.mjs summary --anonymise`; do not edit by hand.

Columns: **Meta-review** is the version of the skill that made the run, blank when the run recorded none. **Raised** counts clusters by kind and severity. **Fixed**, **Credited** (a fix shared by k judges credits each 1/k) and **Sole** count fixed clusters of the judge's own kind. **Passed** counts raised clusters the aggregate passed, or `—` when unrecorded. **Escaped** counts raised clusters later found after landing. **Run fixed** is the run's fixed clusters of the judge's kind, as count / severity-weighted count; **Weighted** is the judge's share of that weight.

## Runs

| Run       | Date    | Judge                                 | Group   | Model                 | Tier         | Meta-review |    Tokens | Raised                                     | Fixed | Credited | Sole | Passed | Escaped | Run fixed | Weighted |
| --------- | ------- | ------------------------------------- | ------- | --------------------- | ------------ | ----------- | --------: | ------------------------------------------ | ----: | -------: | ---: | -----: | ------: | --------: | -------: |
| `run-001` | 2026-08 | `code-review`                         | code    | Opus                  | not recorded |             |   172,027 | code: 8 unrecorded                         |     3 |    1.000 |    0 |      8 |       0 |     5 / 5 |        3 |
| `run-002` | 2026-09 | `cohesion`                            | code    | Opus                  | not recorded |             |   105,000 | code: 7 unrecorded                         |     3 |    0.567 |    0 |      6 |       0 |     3 / 3 |        3 |
| `run-002` | 2026-09 | `coupling`                            | code    | Opus                  | not recorded |             |   101,000 | code: 9 unrecorded                         |     3 |    0.567 |    0 |      8 |       0 |     3 / 3 |        3 |
| `run-002` | 2026-09 | `maintenance`                         | code    | Opus                  | not recorded |             |   105,000 | code: 8 unrecorded                         |     3 |    0.567 |    0 |      7 |       0 |     3 / 3 |        3 |
| `run-002` | 2026-09 | `readability`                         | code    | Opus                  | not recorded |             |    97,000 | code: 10 unrecorded                        |     2 |    0.367 |    0 |      9 |       0 |     3 / 3 |        2 |
| `run-003` | 2026-09 | `blind-spots`                         | code    | Sonnet                | not recorded |             |   141,247 | code: 1 unrecorded                         |     1 |    0.500 |    0 |      1 |       0 |     4 / 4 |        1 |
| `run-003` | 2026-09 | `code-review`                         | code    | Sonnet                | not recorded |             |   135,612 | code: 2 unrecorded                         |     1 |    0.111 |    0 |      2 |       0 |     4 / 4 |        1 |
| `run-003` | 2026-09 | `cohesion`                            | code    | Sonnet                | not recorded |             |   114,791 | code: 3 unrecorded                         |     2 |    0.625 |    0 |      3 |       0 |     4 / 4 |        2 |
| `run-003` | 2026-09 | `complexity`                          | code    | Sonnet                | not recorded |             |   112,184 | code: 4 unrecorded                         |     3 |    0.736 |    0 |      4 |       0 |     4 / 4 |        3 |
| `run-003` | 2026-09 | `coupling`                            | code    | Sonnet                | not recorded |             |   108,396 | code: 3 unrecorded                         |     1 |    0.111 |    0 |      3 |       0 |     4 / 4 |        1 |
| `run-003` | 2026-09 | `maintenance`                         | code    | Sonnet                | not recorded |             |   107,043 | code: 3 unrecorded                         |     2 |    0.236 |    0 |      3 |       0 |     4 / 4 |        2 |
| `run-003` | 2026-09 | `readability`                         | code    | Sonnet                | not recorded |             |   105,367 | code: 4 unrecorded; message: 1 unrecorded  |     2 |    0.236 |    0 |      5 |       0 |     4 / 4 |        2 |
| `run-003` | 2026-09 | `refactoring`                         | code    | Sonnet                | not recorded |             |   115,645 | code: 5 unrecorded                         |     3 |    0.736 |    0 |      5 |       0 |     4 / 4 |        3 |
| `run-003` | 2026-09 | `review-commit-message` (former name) | message | Sonnet                | not recorded |             |   120,758 | message: 1 unrecorded                      |     0 |    0.000 |    0 |      1 |       0 |     0 / 0 |        0 |
| `run-003` | 2026-09 | `simplification`                      | code    | Sonnet                | not recorded |             |   100,896 | code: 3 unrecorded                         |     2 |    0.236 |    0 |      3 |       0 |     4 / 4 |        2 |
| `run-004` | 2026-09 | `blind-spots`                         | code    | Sonnet                | not recorded |             |   143,670 | code: 1 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `code-review`                         | code    | Sonnet                | not recorded |             |   414,952 | code: 5 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `cohesion`                            | code    | Sonnet                | not recorded |             |   103,204 | code: 2 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `commit-splitting`                    | code    | Sonnet                | not recorded |             |   100,685 | code: 3 unrecorded; message: 1 unrecorded  |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `complexity`                          | code    | Sonnet                | not recorded |             |   101,896 | code: 2 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `coupling`                            | code    | Sonnet                | not recorded |             |   109,938 | code: 3 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `maintenance`                         | code    | Sonnet                | not recorded |             |   105,728 | code: 2 unrecorded; message: 1 unrecorded  |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `readability`                         | code    | Sonnet                | not recorded |             |   100,367 | code: 2 unrecorded; message: 1 unrecorded  |     0 |    0.000 |    0 |      — |       0 |     1 / 1 |        0 |
| `run-004` | 2026-09 | `refactoring`                         | code    | Sonnet                | not recorded |             |   105,381 | code: 2 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-004` | 2026-09 | `review-commit-message` (former name) | message | Sonnet                | not recorded |             |   102,041 | code: 1 unrecorded; message: 1 unrecorded  |     0 |    0.000 |    0 |      — |       0 |     0 / 0 |        0 |
| `run-004` | 2026-09 | `simplification`                      | code    | Sonnet                | not recorded |             |   105,679 | code: 2 unrecorded                         |     1 |    0.077 |    0 |      — |       0 |     1 / 1 |        1 |
| `run-005` | 2026-09 | `blind-spots`                         | code    | Haiku                 | not recorded |             |    77,687 | none                                       |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `code-review`                         | code    | Haiku                 | not recorded |             |    56,510 | code: 2 unrecorded                         |     1 |    0.143 |    0 |      — |       0 |     2 / 2 |        1 |
| `run-005` | 2026-09 | `cohesion`                            | code    | Haiku                 | not recorded |             |    68,646 | code: 1 unrecorded                         |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `commit-splitting`                    | code    | Haiku                 | not recorded |             |    66,432 | code: 1 unrecorded                         |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `complexity`                          | code    | Haiku                 | not recorded |             |    64,933 | none                                       |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `coupling`                            | code    | Haiku                 | not recorded |             |    64,746 | code: 2 unrecorded                         |     1 |    0.143 |    0 |      — |       0 |     2 / 2 |        1 |
| `run-005` | 2026-09 | `maintenance`                         | code    | Haiku                 | not recorded |             |    65,389 | code: 2 unrecorded                         |     1 |    0.143 |    0 |      — |       0 |     2 / 2 |        1 |
| `run-005` | 2026-09 | `readability`                         | code    | Haiku                 | not recorded |             |    66,003 | message: 1 unrecorded                      |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `refactoring`                         | code    | Haiku                 | not recorded |             |    67,901 | none                                       |     0 |    0.000 |    0 |      — |       0 |     2 / 2 |        0 |
| `run-005` | 2026-09 | `review-commit-message` (former name) | message | Haiku                 | not recorded |             |    67,692 | message: 1 unrecorded                      |     0 |    0.000 |    0 |      — |       0 |     0 / 0 |        0 |
| `run-005` | 2026-09 | `simplification`                      | code    | Haiku                 | not recorded |             |    65,629 | code: 2 unrecorded                         |     1 |    0.143 |    0 |      — |       0 |     2 / 2 |        1 |
| `run-006` | 2026-09 | `blind-spots`                         | code    | Sonnet                | not recorded |             |   214,007 | code: 4 unrecorded                         |     1 |    1.000 |    1 |      4 |       0 |     2 / 2 |        1 |
| `run-006` | 2026-09 | `code-review`                         | code    | Sonnet                | not recorded |             |   150,500 | code: 3 unrecorded                         |     0 |    0.000 |    0 |      3 |       0 |     2 / 2 |        0 |
| `run-006` | 2026-09 | `readability`                         | code    | Sonnet                | not recorded |             |    96,325 | code: 2 unrecorded; message: 1 unrecorded  |     0 |    0.000 |    0 |      3 |       0 |     2 / 2 |        0 |
| `run-007` | 2026-09 | `blind-spots`                         | code    | Sonnet 5              | not recorded |             |   147,294 | code: 2 unrecorded                         |     0 |    0.000 |    0 |      0 |       0 |     7 / 7 |        0 |
| `run-007` | 2026-09 | `code-review`                         | code    | Sonnet 5              | not recorded |             | 1,128,440 | code: 13 unrecorded                        |     4 |    2.083 |    1 |      6 |       0 |     7 / 7 |        4 |
| `run-007` | 2026-09 | `cohesion`                            | code    | Haiku 4.5             | not recorded |             |    75,362 | code: 3 unrecorded                         |     2 |    1.250 |    1 |      1 |       0 |     7 / 7 |        2 |
| `run-007` | 2026-09 | `coupling`                            | code    | Sonnet 5              | not recorded |             |   135,702 | code: 7 unrecorded                         |     4 |    2.083 |    1 |      0 |       0 |     7 / 7 |        4 |
| `run-007` | 2026-09 | `maintenance`                         | code    | Haiku 4.5             | not recorded |             |    89,727 | code: 3 unrecorded                         |     1 |    0.333 |    0 |      0 |       0 |     7 / 7 |        1 |
| `run-007` | 2026-09 | `refactoring`                         | code    | Haiku 4.5             | not recorded |             |    89,676 | code: 6 unrecorded                         |     2 |    0.583 |    0 |      2 |       0 |     7 / 7 |        2 |
| `run-007` | 2026-09 | `review-commit-message` (former name) | message | Haiku 4.5             | not recorded |             |    75,316 | code: 1 unrecorded; message: 1 unrecorded  |     0 |    0.000 |    0 |      0 |       0 |     0 / 0 |        0 |
| `run-008` | 2026-10 | `blind-spots`                         | code    | Sonnet 5.5            | not recorded |             |   124,348 | code: 1 unrecorded; message: 1 unrecorded  |     0 |    0.000 |    0 |      2 |       0 |    6 / 25 |        0 |
| `run-008` | 2026-10 | `code-review`                         | code    | Sonnet 5.5 + Opus 5.5 | not recorded |             |   110,743 | code: 11 unrecorded; message: 1 unrecorded |     4 |    1.843 |    1 |      6 |       1 |    6 / 25 |       23 |
| `run-008` | 2026-10 | `cohesion`                            | code    | Haiku 4.5             | not recorded |             |    94,132 | code: 2 unrecorded                         |     1 |    0.143 |    0 |      1 |       0 |    6 / 25 |        1 |
| `run-008` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | not recorded |             |    86,888 | code: 10 unrecorded                        |     3 |    0.843 |    0 |      4 |       0 |    6 / 25 |        3 |
| `run-008` | 2026-10 | `coupling`                            | code    | Sonnet 5.5            | not recorded |             |    89,083 | code: 6 unrecorded                         |     1 |    0.143 |    0 |      3 |       0 |    6 / 25 |        1 |
| `run-008` | 2026-10 | `maintenance`                         | code    | Haiku 4.5             | not recorded |             |    90,646 | code: 5 unrecorded                         |     2 |    0.343 |    0 |      3 |       0 |    6 / 25 |        2 |
| `run-008` | 2026-10 | `refactoring`                         | code    | Haiku 4.5             | not recorded |             |    80,633 | code: 3 unrecorded                         |     0 |    0.000 |    0 |      2 |       0 |    6 / 25 |        0 |
| `run-008` | 2026-10 | `review-commit-message`               | message | Haiku 4.5             | not recorded |             |    82,513 | none                                       |     0 |    0.000 |    0 |      0 |       0 |     0 / 0 |        0 |
| `run-009` | 2026-10 | `blind-spots`                         | code    | Sonnet 5.5            | not recorded |             |    94,006 | code: 1 unrecorded                         |     0 |    0.000 |    0 |      0 |       0 |     6 / 6 |        0 |
| `run-009` | 2026-10 | `code-review`                         | code    | Haiku 4.5             | not recorded |             |    94,280 | code: 2 unrecorded                         |     1 |    0.167 |    0 |      1 |       0 |     6 / 6 |        1 |
| `run-009` | 2026-10 | `cohesion`                            | code    | Haiku 4.5             | not recorded |             |    77,929 | code: 2 unrecorded                         |     2 |    0.667 |    0 |      1 |       0 |     6 / 6 |        2 |
| `run-009` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | not recorded |             |    82,075 | code: 6 unrecorded                         |     4 |    1.833 |    1 |      3 |       0 |     6 / 6 |        4 |
| `run-009` | 2026-10 | `coupling`                            | code    | Sonnet 5.5            | not recorded |             |    81,231 | code: 4 unrecorded                         |     2 |    0.333 |    0 |      1 |       0 |     6 / 6 |        2 |
| `run-009` | 2026-10 | `maintenance`                         | code    | Haiku 4.5             | not recorded |             |    73,695 | code: 3 unrecorded                         |     2 |    0.333 |    0 |      1 |       0 |     6 / 6 |        2 |
| `run-009` | 2026-10 | `refactoring`                         | code    | Haiku 4.5             | not recorded |             |    71,802 | code: 1 unrecorded                         |     0 |    0.000 |    0 |      1 |       0 |     6 / 6 |        0 |
| `run-009` | 2026-10 | `review-commit-message`               | message | Haiku 4.5             | not recorded |             |    81,570 | none                                       |     0 |    0.000 |    0 |      0 |       0 |     0 / 0 |        0 |
| `run-010` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |   107,094 | code: 6 minor; message: 1 minor            |     2 |    1.250 |    1 |      6 |       0 |     4 / 4 |        2 |
| `run-010` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    80,658 | code: 3 minor                              |     1 |    0.250 |    0 |      3 |       0 |     4 / 4 |        1 |
| `run-010` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    71,062 | code: 4 minor                              |     2 |    1.250 |    1 |      4 |       0 |     4 / 4 |        2 |
| `run-010` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    81,808 | code: 1 minor; message: 1 minor            |     1 |    1.000 |    1 |      1 |       0 |     1 / 1 |        1 |
| `run-011` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |   139,391 | code: 1 major, 2 minor; message: 1 major   |     1 |    1.000 |    1 |      2 |       0 |     5 / 7 |        3 |
| `run-011` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    75,233 | code: 3 minor; message: 1 minor            |     2 |    1.333 |    1 |      4 |       0 |     5 / 7 |        2 |
| `run-011` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    71,888 | code: 4 minor                              |     2 |    0.833 |    0 |      4 |       0 |     5 / 7 |        2 |
| `run-011` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    78,410 | none                                       |     0 |    0.000 |    0 |      0 |       0 |     1 / 1 |        0 |
| `run-012` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |    99,691 | none                                       |     0 |    0.000 |    0 |      0 |       0 |     0 / 0 |        0 |
| `run-012` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    79,996 | code: 1 minor                              |     0 |    0.000 |    0 |      1 |       0 |     0 / 0 |        0 |
| `run-012` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    72,489 | code: 3 minor                              |     0 |    0.000 |    0 |      3 |       0 |     0 / 0 |        0 |
| `run-012` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    82,183 | message: 3 minor                           |     0 |    0.000 |    0 |      3 |       0 |     0 / 0 |        0 |
| `run-013` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |   105,553 | code: 3 minor                              |     0 |    0.000 |    0 |      3 |       0 |     0 / 0 |        0 |
| `run-013` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    75,909 | code: 2 minor                              |     0 |    0.000 |    0 |      2 |       0 |     0 / 0 |        0 |
| `run-013` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    71,594 | code: 4 minor                              |     0 |    0.000 |    0 |      4 |       0 |     0 / 0 |        0 |
| `run-013` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    86,547 | message: 2 minor                           |     1 |    1.000 |    1 |      0 |       0 |     1 / 1 |        1 |
| `run-014` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |    88,346 | code: 4 minor                              |     0 |    0.000 |    0 |      4 |       0 |     2 / 2 |        0 |
| `run-014` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    73,112 | code: 4 minor                              |     2 |    0.667 |    0 |      3 |       0 |     2 / 2 |        2 |
| `run-014` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    66,864 | code: 4 minor                              |     2 |    0.667 |    0 |      3 |       0 |     2 / 2 |        2 |
| `run-014` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    77,494 | code: 1 minor; message: 1 major, 1 minor   |     2 |    1.000 |    0 |      1 |       0 |     2 / 4 |        4 |
| `run-015` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |    95,380 | code: 4 minor                              |     2 |    1.333 |    1 |      3 |       0 |     7 / 7 |        2 |
| `run-015` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    79,059 | code: 3 minor                              |     1 |    0.500 |    0 |      3 |       0 |     7 / 7 |        1 |
| `run-015` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    69,495 | code: 4 minor                              |     3 |    2.333 |    2 |      2 |       0 |     7 / 7 |        3 |
| `run-015` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    84,730 | message: 1 major, 1 minor                  |     2 |    2.000 |    2 |      1 |       0 |     2 / 4 |        4 |
| `run-016` | 2026-10 | `code-review`                         | code    | Haiku 5.5             | light        |             |    92,501 | code: 2 minor; message: 1 major            |     0 |    0.000 |    0 |      2 |       0 |     3 / 3 |        0 |
| `run-016` | 2026-10 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    84,092 | code: 2 minor                              |     1 |    0.500 |    0 |      1 |       0 |     3 / 3 |        1 |
| `run-016` | 2026-10 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    78,767 | code: 4 minor                              |     1 |    1.000 |    1 |      3 |       0 |     3 / 3 |        1 |
| `run-016` | 2026-10 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    77,316 | message: 2 minor                           |     1 |    1.000 |    1 |      1 |       0 |     1 / 1 |        1 |
| `run-017` | 2026-11 | `code-review`                         | code    | Haiku 5.5             | light        |             |   148,120 | code: 2 major, 5 minor                     |     3 |    2.333 |    2 |      3 |       0 |     5 / 9 |        7 |
| `run-017` | 2026-11 | `cohesion`                            | code    | Haiku 5.5             | light        |             |    91,813 | code: 4 minor                              |     0 |    0.000 |    0 |      2 |       0 |     5 / 9 |        0 |
| `run-017` | 2026-11 | `complexity`                          | code    | Sonnet 5.5            | standard     |             |    46,792 | code: 1 major, 7 minor                     |     3 |    1.333 |    0 |      5 |       0 |     5 / 9 |        5 |
| `run-017` | 2026-11 | `review-commit-message`               | message | Haiku 5.5             | light        |             |    89,874 | message: 4 minor                           |     3 |    3.000 |    3 |      1 |       0 |     3 / 3 |        3 |
| `run-018` | 2026-11 | `review-commit-message`               | message | Haiku 5.5             | light        |             |         0 | message: 1 major, 4 minor                  |     4 |    4.000 |    4 |      — |       0 |     5 / 7 |        6 |

## Judges

| Judge                   | Model                 | Runs | Detection rate by group  | Tokens per fix | Last seen |
| ----------------------- | --------------------- | ---: | ------------------------ | -------------: | --------- |
| `blind-spots`           | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `blind-spots`           | Sonnet                |    3 | code: 0.43 (3 / 7)       |        166,308 | 2026-09   |
| `blind-spots`           | Sonnet 5              |    1 | code: 0.00 (0 / 7)       |              — | 2026-09   |
| `blind-spots`           | Sonnet 5.5            |    2 | code: 0.00 (0 / 12)      |              — | 2026-10   |
| `code-review`           | Haiku                 |    1 | code: 0.50 (1 / 2)       |         56,510 | 2026-09   |
| `code-review`           | Haiku 4.5             |    1 | code: 0.17 (1 / 6)       |         94,280 | 2026-10   |
| `code-review`           | Haiku 5.5             |    8 | code: 0.31 (8 / 26)      |        109,510 | 2026-11   |
| `code-review`           | Opus                  |    1 | code: 0.60 (3 / 5)       |         57,342 | 2026-08   |
| `code-review`           | Sonnet                |    3 | code: 0.29 (2 / 7)       |        350,532 | 2026-09   |
| `code-review`           | Sonnet 5              |    1 | code: 0.57 (4 / 7)       |        282,110 | 2026-09   |
| `code-review`           | Sonnet 5.5 + Opus 5.5 |    1 | code: 0.67 (4 / 6)       |         27,686 | 2026-10   |
| `cohesion`              | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `cohesion`              | Haiku 4.5             |    3 | code: 0.26 (5 / 19)      |         49,485 | 2026-10   |
| `cohesion`              | Haiku 5.5             |    8 | code: 0.27 (7 / 26)      |         91,410 | 2026-11   |
| `cohesion`              | Opus                  |    1 | code: 1.00 (3 / 3)       |         35,000 | 2026-09   |
| `cohesion`              | Sonnet                |    2 | code: 0.60 (3 / 5)       |         72,665 | 2026-09   |
| `commit-splitting`      | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `commit-splitting`      | Sonnet                |    1 | code: 1.00 (1 / 1)       |        100,685 | 2026-09   |
| `complexity`            | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `complexity`            | Sonnet                |    2 | code: 0.80 (4 / 5)       |         53,520 | 2026-09   |
| `complexity`            | Sonnet 5.5            |   10 | code: 0.53 (20 / 38)     |         35,896 | 2026-11   |
| `coupling`              | Haiku                 |    1 | code: 0.50 (1 / 2)       |         64,746 | 2026-09   |
| `coupling`              | Opus                  |    1 | code: 1.00 (3 / 3)       |         33,667 | 2026-09   |
| `coupling`              | Sonnet                |    2 | code: 0.40 (2 / 5)       |        109,167 | 2026-09   |
| `coupling`              | Sonnet 5              |    1 | code: 0.57 (4 / 7)       |         33,926 | 2026-09   |
| `coupling`              | Sonnet 5.5            |    2 | code: 0.25 (3 / 12)      |         56,771 | 2026-10   |
| `maintenance`           | Haiku                 |    1 | code: 0.50 (1 / 2)       |         65,389 | 2026-09   |
| `maintenance`           | Haiku 4.5             |    3 | code: 0.26 (5 / 19)      |         50,814 | 2026-10   |
| `maintenance`           | Opus                  |    1 | code: 1.00 (3 / 3)       |         35,000 | 2026-09   |
| `maintenance`           | Sonnet                |    2 | code: 0.60 (3 / 5)       |         70,924 | 2026-09   |
| `readability`           | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `readability`           | Opus                  |    1 | code: 0.67 (2 / 3)       |         48,500 | 2026-09   |
| `readability`           | Sonnet                |    3 | code: 0.29 (2 / 7)       |        151,030 | 2026-09   |
| `refactoring`           | Haiku                 |    1 | code: 0.00 (0 / 2)       |              — | 2026-09   |
| `refactoring`           | Haiku 4.5             |    3 | code: 0.11 (2 / 19)      |        121,056 | 2026-10   |
| `refactoring`           | Sonnet                |    2 | code: 0.80 (4 / 5)       |         55,257 | 2026-09   |
| `review-commit-message` | Haiku                 |    1 | message: no rate (0 / 0) |              — | 2026-09   |
| `review-commit-message` | Haiku 4.5             |    3 | message: no rate (0 / 0) |              — | 2026-10   |
| `review-commit-message` | Haiku 5.5             |    9 | message: 0.88 (14 / 16)  |         47,026 | 2026-11   |
| `review-commit-message` | Sonnet                |    2 | message: no rate (0 / 0) |              — | 2026-09   |
| `simplification`        | Haiku                 |    1 | code: 0.50 (1 / 2)       |         65,629 | 2026-09   |
| `simplification`        | Sonnet                |    2 | code: 0.60 (3 / 5)       |         68,858 | 2026-09   |

## Head to head

One judge on one diff under two models. Overlap counts clusters both raised, matched by File:line, because each run numbers its own clusters.

| Judge                   | Runs                 | Model A | Model B | Clusters A / B | Overlap | Fixed A / B |      Tokens A / B |
| ----------------------- | -------------------- | ------- | ------- | -------------: | ------: | ----------: | ----------------: |
| `review-commit-message` | `run-004`, `run-005` | Sonnet  | Haiku   |          2 / 1 |       1 |       0 / 0 |  102,041 / 67,692 |
| `code-review`           | `run-004`, `run-005` | Sonnet  | Haiku   |          5 / 2 |       0 |       1 / 1 |  414,952 / 56,510 |
| `blind-spots`           | `run-004`, `run-005` | Sonnet  | Haiku   |          1 / 0 |       0 |       1 / 0 |  143,670 / 77,687 |
| `readability`           | `run-004`, `run-005` | Sonnet  | Haiku   |          3 / 1 |       1 |       0 / 0 |  100,367 / 66,003 |
| `maintenance`           | `run-004`, `run-005` | Sonnet  | Haiku   |          3 / 2 |       0 |       1 / 1 |  105,728 / 65,389 |
| `coupling`              | `run-004`, `run-005` | Sonnet  | Haiku   |          3 / 2 |       0 |       1 / 1 |  109,938 / 64,746 |
| `cohesion`              | `run-004`, `run-005` | Sonnet  | Haiku   |          2 / 1 |       0 |       1 / 0 |  103,204 / 68,646 |
| `refactoring`           | `run-004`, `run-005` | Sonnet  | Haiku   |          2 / 0 |       0 |       1 / 0 |  105,381 / 67,901 |
| `complexity`            | `run-004`, `run-005` | Sonnet  | Haiku   |          2 / 0 |       0 |       1 / 0 |  101,896 / 64,933 |
| `simplification`        | `run-004`, `run-005` | Sonnet  | Haiku   |          2 / 2 |       0 |       1 / 1 |  105,679 / 65,629 |
| `commit-splitting`      | `run-004`, `run-005` | Sonnet  | Haiku   |          4 / 1 |       0 |       1 / 0 |  100,685 / 66,432 |
| `code-review`           | `run-001`, `run-006` | Opus    | Sonnet  |          8 / 3 |       0 |       3 / 0 | 172,027 / 150,500 |
| `readability`           | `run-002`, `run-006` | Opus    | Sonnet  |         10 / 3 |       0 |       2 / 0 |   97,000 / 96,325 |
