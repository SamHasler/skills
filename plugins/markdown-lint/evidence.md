# Evidence

Measurements behind the defaults in `skills/markdown-lint/.markdownlint-cli2.jsonc`. They
come from a private corpus of long-standing Markdown documents (architecture decision
records, runbooks, guides and working notes) and are given without file names or counts
that identify it.

## Built-in rules

Markdownlint's own defaults, run over a bundle of documents from that corpus, produced 92 errors.
None came from the rules in this plugin. Each was one of:

- a rule whose fix is Prettier's job (blank lines around headings, lists and fences, list
  bullet style, table column style);
- a deliberate choice of the corpus (several H1s in long proposals, bare fences holding
  command output, a reference list of bare URLs, repeated headings under different
  parents);
- `MD033` (`no-inline-html`), which flags the `<!-- toc: none -->` and
  `<!-- toc-depth: N -->` directives that the table-of-contents rules read.

The default config therefore turns off `MD013`, `MD060`, `MD004` and `MD033`, limits `MD024`
to sibling headings, and sets the blank-line rules and `MD036` to warnings. `MD025`,
`MD040` and `MD034` stay on, because the cases above were a choice of the corpus and
not of every project. The example config turns them off or down.

## Table-of-contents rules

Across roughly 11,000 Markdown files in every working copy of one repository:

- `toc-required` was the only rule that fired on an existing document outside the folders
  that follow the convention. The rule fired on about 2% of files, all of them long-standing
  documents with no contents list. Imposing it everywhere would have been wrong, so it takes
  a `scope` and the default scope names only the reference files of an agent skill.
- The other table-of-contents rules reported nothing outside those folders, apart from
  `toc-text-drift`, which gave two warnings in one file. They check a contents list that is
  already there, so they run on every file and need no scope.

## Scoping by absolute path

A scope written as a markdownlint-cli2 `overrides` filter matched a path relative to the
working directory. For a file outside that directory the relative path starts with `../`,
which `**` cannot cross, so the filter stopped matching depending on which folder an editor
had open, with no message. The convention rules were silently off for a single file opened
in a window for another folder. Matching `scope` inside the rule, against the absolute path,
removed the dependence. A test lints the same files after changing directory to three
unrelated folders and requires identical findings.

## Skill reference files

A reference file of 284 lines with 5 headings was missed by the rule-level heading threshold
of 8, yet it is the case where a contents list matters most, since an agent may preview a
long file with a partial read. The skill-reference scope entry therefore carries its own
`threshold` of 2 and a length limit of 100 lines.

Recognising a skill's files by path text failed when a skills folder was a link to another
location: the same file had a path with a `skills` segment and one without. Checking for a
`SKILL.md` in the file's folder or any folder above it, on disk, gives one answer for every
spelling of the path.

## Code spans

An awk-based checker parsed links inside inline code spans, so a worked example of link
syntax in backticks was reported as a broken link. Masking code spans before looking for
links, with the delimiter run length tracked so a double-backtick span closes correctly,
removed those reports. A link whose text merely contains a code span is still checked. The
inherited fixture corpus has no example of the first case, so its finding count did not move
(15 errors before and after). Dedicated fixtures cover it.
