# Outcome — DEMO-1 — Add widget — abc1234def

Status: settled
Checked: 2026-01-20
Landed: `abc1234def` (branch tip of `demo/add-widget`)

## Per judge

| Judge         | J   | Kind     | Group | Brief version                     | Model                                  |  Tokens | Clusters raised | Fixed | Not fixed | Unclear |
| ------------- | --- | -------- | ----- | --------------------------------- | -------------------------------------- | ------: | --------------: | ----: | --------: | ------: |
| `code-review` | J1  | built-in | code  | `briefs/code-review.md @ 1111111` | Sonnet 5 (`claude-sonnet-5`) [standard] | 120,000 |               2 |     1 |         1 |       0 |
| `cohesion`    | J2  | prompt   | code  | `known-judges @ 2222222`          | Haiku 5 (`claude-haiku-5`) [light]      |  40,000 |               2 |     2 |         0 |       0 |

## Per cluster

| C                                   | File:line          | Judges                    | Kind | Severity | Verdict   | Reason                                  |
| ----------------------------------- | ------------------ | ------------------------- | ---- | -------- | --------- | --------------------------------------- |
| [C01](aggregate-by-priority.md#C01) | `src/widget.ts:12` | `code-review`, `cohesion` | code | major    | fixed     | The empty list now returns early.       |
| [C02](aggregate-by-priority.md#C02) | `src/widget.ts:30` | `cohesion`                | code | minor    | fixed     | The helper moved next to its one caller. |
| [C03](aggregate-by-priority.md#C03) | `src/list.ts:8`    | `code-review`             | code | minor    | not fixed | The order is already stable.            |

## Fixes no judge raised

| File:line | Severity | Change |
| --------- | -------- | ------ |
| none      |          |        |
