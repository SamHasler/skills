<!-- toc: none -->

# Inherited corpus

Fixtures from the first implementation's golden corpus, kept unchanged apart from
neutral names. Each file encodes a bug found in real documents, not a synthetic case:
slug duplicate suffixes, an em dash leaving a double hyphen, an underscore
surviving slugification, a custom `{#id}`, a flat single-line TOC, an escaped
pipe in a table cell, and so on. Do not rename or edit these — `04-anchors.md`
cross-links `01-flat-toc.md` and `outside-bundle.md` by name, and the golden
file pins findings to exact line numbers.

This file is not itself linted by the test suite (not in its explicit file
list) — it exists to explain the shape of the directory to a future reader.
