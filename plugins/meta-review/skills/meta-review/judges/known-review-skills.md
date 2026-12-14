# Known review skills

<!-- toc: none -->

Real, linkable review skills and plugins someone could install and point this comparison harness at —
not part of any panel by default, a catalogue to browse when step 2's local search comes up short.
Verified against GitHub directly, not just search summaries.

Two of the entries below review something _adjacent_ to application code, and still count as
judges: `skill-development`, for when the diff under review is itself a skill file, and
`security-guidance`, for when a security pass is specifically wanted. A performance review is a
further hypothetical category.

## Anthropic's own (`claude-plugins-official` marketplace)

- **`skill-development`** — reviews a Claude Code skill's own SKILL.md against Anthropic's authoring
  conventions (progressive disclosure, frontmatter, structure), not a diff. The case where the thing
  under review is itself a skill file.
  <https://github.com/anthropics/claude-code/blob/main/plugins/plugin-dev/skills/skill-development/SKILL.md>
- **`code-review`** (official) — 4 parallel Sonnet agents (2× CLAUDE.md-compliance, 1 bug-hunt, 1
  git-blame/history context), confidence-scored 0–100, only ≥80 surfaced. **Different thing from
  `mattpocock-skills`' own `code-review` below** — same name, different author and mechanism; don't
  conflate them when reading a step 3 table.
  <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/code-review>
- **`pr-review-toolkit`** — bundle of 6 narrow specialist agents: comment accuracy, test-coverage
  quality, error-handling/silent-failure hunting, type-design quality, general code quality,
  simplification. Usable individually or together.
  <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/pr-review-toolkit>
- **`security-guidance`** — three-layer security reviewer: edit-time pattern hook, turn-end LLM diff
  review, commit-time agentic reviewer tracing cross-file data flow (IDOR, auth bypass, SSRF).
  <https://github.com/anthropics/claude-plugins-official/tree/main/plugins/security-guidance>

## Community

- **`mattpocock-skills` → `code-review`** — two parallel axes: Standards (repo-documented
  conventions, Fowler-style smells) and Spec (diff vs. originating ticket), deliberately isolated so
  one axis doesn't contaminate the other. Confirmed real and active (listed in Anthropic's own
  marketplace, recent commit activity). Repo: <https://github.com/mattpocock/skills> (skill at
  `skills/engineering/code-review/`, docs at `docs/engineering/code-review.md`). Check its star
  count yourself before quoting one.

  **Observed once**: on one comparison panel of four reviewers, it was the only one to catch a
  violation of a written repository standard; the others worked from the diff alone. One panel is not
  a measurement.

- **`awesome-skills/code-review-skill`** — claims React 19/Vue 3/Rust/TypeScript/TanStack Query v5
  coverage. **Not vetted**: the repository exists, but its content and quality have not been checked.
  Listed as found, not recommended.

## Curated lists

Pointers to browse further, not reviewers themselves:

- <https://github.com/ComposioHQ/awesome-claude-skills> — broad Claude Skills/plugins list
- <https://github.com/composio-community/awesome-claude-plugins> — Claude Code plugins specifically

## Deliberately excluded

Checked and rejected, noted so nobody re-adds them thinking they were simply missed:
`openai/codex-plugin-cc` and `hamelsmu/claude-review-loop` — both real, but both shell out to OpenAI's
Codex CLI to do the actual reviewing, so the "judge" personality being compared would be Codex's, not
Claude's. Out of scope for a same-model comparison harness, unless that is deliberately what someone
wants to measure.
