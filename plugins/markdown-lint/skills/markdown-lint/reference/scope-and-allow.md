# `scope` and `allow` reference

- [`scope`](#scope)
  - [Entry keys](#entry-keys)
  - [How entries combine](#how-entries-combine)
  - [Validation](#validation)
- [`allow` on `link-target`](#allow-on-link-target)

## `scope`

`toc-required` and `toc-depth-hint` take a `scope`: a list that decides which files the rule
applies to. Without a `scope` the rule applies to every file. A file is in scope if any
entry puts it in scope.

The globs are matched by the rule, in process, against the linted file's absolute path
(`rules/lib/glob.cjs`). Supported syntax: `**` for any number of path segments, `*` for any
run of characters within one segment, `?` for one character. Everything else is literal.
Matching ignores case on Windows. The matcher is built in, because a custom rule cannot rely
on a glob library being installed beside it.

An entry is a glob string, or an object. An object needs `glob`, `withinFolderContaining`
or both. With both, the file must satisfy both.

```jsonc
"toc-required": {
  "scope": [
    "**/notes/**",
    { "withinFolderContaining": "SKILL.md", "exclude": ["**/SKILL.md"], "longerThan": 100, "threshold": 2 }
  ]
}
```

### Entry keys

- `glob`: a glob string, as above.
- `withinFolderContaining`: a bare file name such as `SKILL.md`. The file is in scope for
  the entry only if its own folder, or any folder above it, holds a file of that name. The
  check reads the disk, from the absolute path, so a symbolic link, the link's target and a
  relative path from inside the folder all give one answer. A glob sees only the text of the
  path, and the same file can be written several ways. A folder with that name does not
  count. A value that is empty, not a string, or contains `/` or `\` is an error. Lookups
  are cached for a few seconds, so a run walks each folder once and a marker file created
  in a long-lived editor session is still noticed.
- `exclude`: a list of globs. A file matching any of them is out of scope for this entry.
- `longerThan`: a line count. The file is in scope for this entry only if it has more lines
  than the number, so `longerThan: 100` means 101 and up. Lines are counted as an editor
  numbers them: the empty element markdownlint appends after a final newline is not a line.
- `threshold`: a positive integer. The heading count at which `toc-required` fires for files
  this entry matches, in place of the rule's own `threshold` (8). The count covers headings of every
  level, the title included, outside fenced code. `toc-depth-hint` has no heading count, so
  its entries must not carry the key.

The default has one entry, for an agent skill's reference files. Its `threshold` is 2, not
8: a long reference file with few headings (284 lines and 5 headings, say) is the one that
most needs a contents list for a partial read.

### How entries combine

Each restriction belongs to its own entry. A plain glob string has no length limit and no
exclusions, and one entry's `exclude` never narrows another.

When several entries match one file, the lowest `threshold` wins. An entry without its own
`threshold` counts as the rule-level value. An entry that does not match the file, for
instance because the file is too short for its `longerThan`, contributes nothing. So with
the default entry and a `"**/notes/**"` entry, a 150-line file under `notes/` and under a
skill is checked at 2 headings, and a 50-line one at 8.

### Validation

Every entry is validated, not only the ones up to the first match. An unknown key or a
wrong type throws. A misspelt `longerThan` that was silently ignored would put every file
in a skill folder in scope with nothing to say so.

## `allow` on `link-target`

`allow` lists link targets that are deliberately not on disk, such as the files named in a
worked example or a template. A target is matched as written, before it is resolved, and a
match is skipped silently. Two forms:

```jsonc
// Array: applies to every file this config lints.
"link-target": { "allow": ["edited-file.md", "sub-folder/edited-file.md"] }

// Map: each key is a glob matched against the linted file's absolute path, so the
// targets are allowed only in a file that matches. A file matching several keys
// gets the union.
"link-target": {
  "allow": { "**/templates/summary-template.md": ["edited-file.md", "sub-folder/*.md"] }
}
```

In either form a target pattern containing `*` matches any run of characters, one wildcard
and not a full glob. Everything else is an exact string match.

`allow` is a config option, not a `<!-- markdownlint-disable -->` comment, so it works on a
file that may not carry markdownlint comments, and the map form keeps the exception to the
one file that needs it.
