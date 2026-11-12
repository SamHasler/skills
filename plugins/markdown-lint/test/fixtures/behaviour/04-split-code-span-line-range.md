# Code span that closes before the line range ends

Case (d). The link text below closes its code span after the file name
and start line, leaving the end of the range outside the backticks:
[`useWidgetScopes.ts:222`-281](../src/useWidgetScopes.ts#L222).
`link-line-form` must still fire on this — the SPLIT check depends on the
link text keeping its real backticks all the way through.
