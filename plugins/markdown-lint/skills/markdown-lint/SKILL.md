---
name: markdown-lint
description: Lint a set of related Markdown documents for structural rot — broken links to other files, heading anchors that no longer exist, mixed or backslash path separators, source line references written in the wrong form, malformed tables, and tables of contents that no longer match their headings. Runs through scripts/lint.mjs, which adds custom rules to markdownlint-cli2 and can repair much of what it finds with --fix (Prettier fixes table alignment). Use it whenever Markdown files cross-reference each other or carry a hand-written table of contents and either could have drifted — after moving, renaming, splitting or renumbering a document, after adding or rewording a section, before publishing a docs change, or when asked to check or fix links, anchors, cross-references or contents lists. Reach for it after restructuring a docs folder, because relative links, #anchor fragments and TOC entries break silently.
---

# markdown-lint

Checks the structure that ties Markdown documents together: links, anchors, tables and
tables of contents. The skill adds custom rules to [markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2)
and ships a default config. The default is a starting point; a user config changes it
(see "Configuring").

## Requirements

- Node 18 or later.
- `markdownlint-cli2` 0.23 or later on `PATH`, and `prettier` 3 or later for `--fix`:
  `npm i -g markdownlint-cli2 prettier`.

## Running it

The script is `scripts/lint.mjs`, inside this skill's folder (the folder that holds this
`SKILL.md`). Find that folder before running it.

- **Claude Code:** the folder is the base directory shown when the skill loads.
  `${CLAUDE_PLUGIN_ROOT}` is the plugin folder, but it is not always expanded in a file
  opened with Read or in a shell, so do not rely on it. If the base directory is not to
  hand, search the plugin cache:

  ```bash
  find "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins" -path '*markdown-lint/scripts/lint.mjs'
  ```

  ```powershell
  Get-ChildItem -Recurse -Filter lint.mjs (Join-Path ($Env:CLAUDE_CONFIG_DIR ?? "$HOME/.claude") plugins) |
    Where-Object FullName -Match 'markdown-lint'
  ```

- **Other agents:** the folder is wherever the skill was copied, such as
  `<skills folder>/markdown-lint`.

Then lint one or more files:

```bash
node "<skill folder>/scripts/lint.mjs" docs/guide.md docs/api.md
node "<skill folder>/scripts/lint.mjs" --fix docs/guide.md
```

A folder argument expands to the `.md` files below it, skipping `node_modules` and `.git`.
Lint a folder or a bundle of files together when the documents link to each other; a rule
sees one file at a time but resolves links on disk.

The exit code comes from rule severity. A rule set to `"warning"` reports without failing,
so a run with only warnings exits 0. Exit code 2 means `lint.mjs` refused to run: a
missing tool, a stray config (below) or an unusable user config.

### `--fix`

`--fix` runs Prettier first, because Prettier owns table shape and blank-line placement,
then markdownlint's own fixes, then lints again so the output describes the file as it now
stands.

**Prettier formats the whole file, not only tables.** Review the diff afterwards.

Give `--fix` named files rather than a folder, so the diff to review stays small and each
file's changes can be checked on their own.

Text that must stay verbatim, such as a worked example, a template, or a form whose
spacing and `>>` nesting is the point, belongs in a code fence, which Prettier leaves
alone. Tag the fence `text`, not `markdown`: Prettier formats the contents of a `markdown`
fence as Markdown, collapsing double spaces and rewriting `>>` as `> >`. Prettier also rewrites
a four-backtick fence to three when the contents hold no fence, so use a longer fence only
when the example itself contains one.

## The rules

Severity is in the prefix: `MDE` fails, `MDW` warns. Use the alias in config, not the
number.

| Rule   | Alias                       | Default | Catches                                                                                                                      |
| ------ | --------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| MDE001 | `link-target`               | error   | A link to a `.md` file that is not on disk, resolved from the linking file's own folder. Config: `allow`, `extensions`.      |
| MDE002 | `link-fragment`             | error   | A `#fragment` naming no heading and no `<a id="…">` or `<a name="…">` anchor, in this file or the linked one. Skips `#L123`. |
| MDE003 | `link-separator-mixed`      | error   | A path mixing `\` and `/`, which works on one machine and 404s elsewhere.                                                    |
| MDW001 | `link-separator-backslash`  | warn    | A path using `\`. Works on Windows, 404s once published.                                                                     |
| MDE004 | `link-line-form`            | off     | `file.ts:222` in a URL where `#L222` is needed, and a code span that closes before the line range ends.                      |
| MDW002 | `link-line-unquoted`        | off     | A line reference in link text with no backticks.                                                                             |
| MDE005 | `toc-required`              | error   | Too many headings and no contents list. Config: `threshold`, `exempt`, `scope`. See "Tables of contents".                    |
| MDE006 | `toc-coverage`              | error   | A heading within the TOC's own depth that the TOC omits.                                                                     |
| MDE007 | `toc-order`                 | error   | TOC entries out of document order.                                                                                           |
| MDW003 | `toc-text-drift`            | warn    | An entry whose wording carries words its heading does not. Warns, because abbreviating on purpose is fine.                   |
| MDW004 | `toc-depth-hint`            | warn    | Headings one level below the TOC's depth. Asks you to declare the depth or add them. Config: `scope`.                        |
| MDE008 | `table-separator-count`     | error   | A separator row that disagrees with its header. Built-in `MD056` covers body rows; nothing built-in covers this.             |
| MDW005 | `table-duplicate-separator` | warn    | A second separator row inside one table.                                                                                     |

Details that affect results:

- **Heading slugs follow GitHub.** Punctuation is removed, not replaced, so `## A — b`
  becomes `#a--b`, with a double hyphen. Underscores survive. Inline HTML tags are removed
  first, so `### <a id="D01"></a>D01 — Decided` slugs to `d01--decided`. Repeated headings
  get `-1`, `-2` suffixes. A heading ending in `{#custom-id}` uses that id. Copy an anchor
  from the rendered heading instead of writing it by hand.
- **An HTML anchor is a valid target.** `link-fragment` accepts `#D01` when the target file
  holds `<a id="D01">` or `<a name="D01">` outside fenced code, comments and code spans.
  Ids match exactly, case included, as a browser matches them. Exact matching keeps
  `register.md#D01` working when the heading is reworded.
- **A link inside an inline code span is not a link.** Worked examples of link syntax in
  backticks, including double-backtick spans, are skipped. A link whose text merely
  contains a code span, such as ``[`hooks.ts:78`](../hooks.ts#L78)``, is still checked.
- **Fenced code blocks and HTML comments are skipped** by every custom rule.
- **`link-target` checks `.md` only.** A link into source code is often written for the
  published site, where relative depth differs from the repository, so checking it reports
  faults that are not faults. Widen with the `extensions` option, deliberately.
- **`link-line-form` and `link-line-unquoted` are off by default** because they enforce a
  convention for pointing at a line of source: ``[`file.ts:222`](path/file.ts#L222)`` for
  one line, and ``[`file.ts:222–281`](path/file.ts#L222)`` for a range. Turn them on in the
  user config if the project follows it. `examples/config.jsonc` does.

## Tables of contents

A hand-written contents list is a list of links to headings in the same file. The three
`toc-*` rules that check a list that exists (`toc-coverage`, `toc-order`, `toc-text-drift`)
run on every file. `toc-required` is the one rule that asks a document to gain something,
so it only runs where `scope` says it should.

The default `scope` has one entry, for an agent skill's reference files: a file in a folder
that holds a `SKILL.md`, or below one, longer than 100 lines, with two or more headings.
Agent skill guidance asks for a contents list there, because an agent may preview a long
file with a partial read. `SKILL.md` itself is exempt, since it is loaded whole. Elsewhere
nothing is required. Add folders in the user config, for example `"**/notes/**"`.

`toc-depth-hint` follows `toc-required`'s scope, because its remedy is a directive that
belongs to this convention. A rule cannot read another rule's config, so the user config
repeats the entries in both rules. The shipped default does this too, and a test keeps them
in step.

`reference/scope-and-allow.md` has every `scope` key, how entries combine, and the
`link-target` `allow` forms.

### Directives

Two HTML comments, read from the file as written on disk:

- `<!-- toc: none -->` says this document has no contents list on purpose.
- `<!-- toc-depth: 2 -->` says the contents list stops at H2 on purpose.

## Configuring

The shipped default is `.markdownlint-cli2.jsonc`, beside this `SKILL.md`. A plugin update
replaces it, so do not edit it. Put changes in a user config instead:

- `$XDG_CONFIG_HOME/markdown-lint/config.jsonc`, or
- `~/.config/markdown-lint/config.jsonc` when `XDG_CONFIG_HOME` is unset, empty or not an
  absolute path.

The file is JSONC (comments and trailing commas allowed) and holds rule settings only, in
the same shape as the `config` key of the default. Each key you give replaces the default's
value for that rule, whole. A `toc-required` with only a `threshold` drops the default
`scope`. Keys you leave out keep the default. The file is optional.

`examples/config.jsonc` is an anonymised example of a stricter house style: folder scopes
for contents lists, `MD025` and `MD040` off, `MD034` as a warning, the line-reference rules
on, and a `link-target` `allow` map. Copy it and cut it down.

`lint.mjs` merges the two in memory, writes the result to a temporary file outside the
linted folders with absolute rule paths, runs markdownlint-cli2 with `--config` on it, and
deletes it afterwards. A user config that is unreadable, not valid JSONC, not an object, or
wrapped in markdownlint-cli2 option keys such as `config` makes `lint.mjs` exit 2 and name
the file.

| Option                      | Effect                                                                          |
| --------------------------- | ------------------------------------------------------------------------------- |
| `--print-config`            | Print the complete effective config as JSON and exit 0. Needs no file argument. |
| `--no-user-config`          | Ignore the user config and use the shipped default alone.                       |
| `--allow-discovered-config` | Warn about a stray markdownlint config instead of refusing to run.              |

### Stray configs

markdownlint-cli2 prefers a config it discovers beside the linted files to the `--config`
it is given, and replaces `customRules` wholesale instead of merging them. A
`.markdownlint-cli2.*` or `.markdownlint.*` file in or above a linted folder therefore
drops every custom rule here, and the run reports the folder clean.

`lint.mjs` looks for such a file from each linted file's folder and from the working
directory, up to the filesystem root. The script names any file it finds and exits 2. Move or
delete the file. `--allow-discovered-config` runs anyway, with the custom rules possibly
dropped.

### VS Code

The markdownlint extension can load the same config through the user setting
`markdownlint.configFile`. Generate a file for it:

```bash
node "<skill folder>/scripts/lint.mjs" --print-config > ~/markdown-lint.jsonc
```

Point `markdownlint.configFile` at that file. The file holds absolute paths to this plugin's
rules, so generate it again after a plugin update or a change to the user config. The
extension has no equivalent of the stray-config check, so keep `.markdownlint*` files out
of the folders you edit.

## Behaviour notes

- **markdownlint masks HTML comment content.** A rule receives `<!-- .... .... -->`, so a
  directive of this suite is invisible through `params.lines`. The rules re-read the file
  from disk for directives only, and use the masked text everywhere else, so a commented-out
  link or heading is ignored.
- **Built-in rules.** The default turns off `MD013`, `MD060`, `MD004` and `MD033`, and sets
  `MD022`, `MD031`, `MD032` and `MD036` to warnings, because Prettier fixes the first three
  and the fourth is sometimes deliberate. `MD024` is limited to sibling headings. Everything
  else keeps markdownlint's default. `evidence.md` in the plugin folder has measurements.
- **Glob matching.** `scope` globs and `allow` map keys match against the linted file's
  absolute path inside the rule, not through markdownlint-cli2's `overrides`, whose filter
  sees a path relative to the working directory and stops matching when the file is outside
  it. An absolute path never contains `..`, so a plain `**` works. Globs therefore also
  match ancestor folders outside the repository.

## Tests

From the repository root:

```bash
npm test
UPDATE_GOLDEN=1 node --test plugins/markdown-lint/test/golden.test.mjs   # re-bless the golden file
```

The golden file pins every finding on two fixture sets: `test/fixtures/rules/`, inherited
from the first implementation, and `test/fixtures/behaviour/`, which covers code spans, the
`allow` map, `scope`, `threshold` and HTML anchors. The fixtures config
`test/fixtures/.markdownlint-cli2.jsonc` sits inside the fixtures folder so that
markdownlint-cli2 discovers it; the golden test runs from that folder for the same reason.
Re-bless only after reading the diff, and check that a deliberate break, such as a changed
slug rule or a scope that always returns true, fails the suite.
