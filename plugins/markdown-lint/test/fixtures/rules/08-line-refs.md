# Line reference formatting

- [Target](#target)

## Target

Wrong on both counts, the real-world case:
[`useWidgetScopes.ts:222`–281](../src/useWidgetScopes.ts:222).

Wrong URL only: [`hooks.ts:78`](../src/hooks.ts:78).

Wrong span only: [`hooks.ts:78`-90](../src/hooks.ts#L78).

No backticks: [hooks.ts:78](../src/hooks.ts#L78).

Correct, single line: [`hooks.ts:78`](../src/hooks.ts#L78).

Correct, range: [`hooks.ts:78–90`](../src/hooks.ts#L78).

Not a line number, a port: [service](http://localhost:8080).

Not a line number, prose after a span: [`hooks.ts:78` and 3 others](../src/hooks.ts#L78).
