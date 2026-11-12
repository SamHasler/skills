---
schema: "meta-review/1"
meta_review:
  version: "0.1.0"
  commit: "fedcba9876"
  uncommitted: true
run:
  ticket: "DEMO-1"
  slug: "add-widget"
  sha: "abc1234def"
  round: 1
  folder: "meta-review-DEMO-1-add-widget-abc1234def-1"
mode: "manual"
invoked_by: "user"
started: "2026-01-15T10:00:00Z"
completed: "2026-01-15T10:20:00Z"
reviewed:
  synthetic: false
  sha: "abc1234def"
  tree: "0123456789abcdef0123456789abcdef01234567"
  fixed_point: "1234567abc"
  head: "abc1234def"
  diff:
    files: 2
    insertions: 30
    deletions: 4
panel: "custom"
judges:
  - j: 1
    name: "code-review"
    kind: "built-in"
    group: "code"
    model: "claude-sonnet-5"
    tier: "standard"
    tokens: 120000
    status: "ok"
    transcript: "clean"
    comments: 2
  - j: 2
    name: "cohesion"
    kind: "prompt"
    group: "code"
    model: "claude-haiku-5"
    tier: "light"
    tokens: 40000
    status: "ok"
    transcript: "clean"
    comments: 2
synthesis:
  model: "claude-sonnet-5"
  tier: "standard"
  tokens: 90000
support: []
tokens:
  judges: 160000
  synthesis: 90000
  support: 0
  total: 250000
comments:
  total: 3
  by_priority:
    issue: 1
    suggestion: 2
    question: 0
    nitpick: 0
    praise: 0
  recommended: 2
  passed: 1
  passed_in_earlier_round: 0
documents:
  - "aggregate-by-priority.md"
  - "meta-review.md"
---
# Meta-review — DEMO-1 — Add widget — abc1234def

**Synthesis model:** Sonnet 5 (`claude-sonnet-5`) [standard]

**Mode:** manual · **Invoked by:** user

**Meta-review:** 0.1.0 (fedcba9876, uncommitted changes)
