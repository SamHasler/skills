# Capturing a built-in's brief

<!-- toc: none -->

Read this only when a built-in judge has no saved brief in the brief cache.

**A built-in skill has no file to read.** Its body appears in context only once it has been invoked,
as plain text. Capture it once:

1. Invoke the skill from the main session, with the arguments the run uses (`code-review high`).
2. Save the text it expands to in the brief cache (see "Where briefs are stored"), as
   `<skill>-<arguments>.md`. Head the file with the date, the output of `claude --version` and the
   resolved cache path.
3. Search the saved brief for any instruction to spawn or launch agents. Search terms include
   `subagent`, `spawn`, `Agent`, `Task` and `in parallel`. Read each hit in context, because a brief
   may say _not_ to spawn: the `code-review high` brief says "do NOT spawn subagents". If the brief
   does tell the reader to fan out, record that in the brief's header, and list the reviewer under the
   fan-out rule in step 4 of [`panel.md`](../panel.md), one row per part, instead of as a single judge. Either way,
   add a header line recording the result, for example "Fan-out check: none; the brief says not to
   spawn subagents (Phase 1)." A re-capture at a different effort level, or after an upgrade, can
   introduce fan-out without anything else changing.
4. Stop there. Do not carry out the review it describes in the main session.

Later runs give the judge the path to the saved brief, as for any other skill. Capture it again when `claude --version`
differs from the one in the file's header. If a built-in cannot be captured, run that judge in a
second detached worktree of its own, with `git reset --soft <fixed point>` making the commit a staged
diff there, and record in the meta-review that it is not a like-for-like measurement. Link and unlink
that worktree's dependencies as for any review worktree (`SKILL.md` step 1, "Dependencies in a review
worktree").

## Where briefs are stored

Captured briefs are generated files that can be regenerated at any time, so they are saved outside
the skill, in `<cache>/meta-review/briefs/`. Resolve `<cache>` with a shell command, in this order:

1. `${CLAUDE_PLUGIN_DATA}`, when the skill runs as a Claude Code plugin and the variable has been
   substituted into this text. The path is then `${CLAUDE_PLUGIN_DATA}/briefs/`, with no
   `meta-review/` level.
2. Otherwise `$XDG_CACHE_HOME`, if set (`echo "$XDG_CACHE_HOME"`).
3. Otherwise the platform's usual per-user cache directory: `~/.cache` on Linux, `~/Library/Caches`
   on macOS, `%LOCALAPPDATA%` on Windows.

The variable is checked first because `$HOME/.cache` can differ from the real cache directory:
`$HOME` is not always the profile directory. Create the directory if it does not exist.

Claude Code: built-ins and the capture step above are Claude Code's. A harness without built-in
review skills has nothing to capture. The run that showed why a judge must read a brief by path
rather than invoke it is in the plugin's `docs/evidence.md`, "Judges that invoked a skill".
