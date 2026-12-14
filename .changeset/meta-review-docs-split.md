---
"meta-review": patch
---

The README now opens with what the review gives you, each point linking to the page that explains it. The meta-review skill's README is merged into the plugin's README and five new pages under `docs/`: how it works, auto mode, choosing judges, learning from runs, and design decisions. Several of the skill's support files have moved, so links to the old paths need updating:

- `skills/meta-review/README.md` is removed; its content is in `README.md` and `docs/`.
- `skills/meta-review/evidence.md` → `docs/evidence.md`
- `briefs/CAPTURE.md` → `judges/capturing-a-built-in-brief.md`, and `briefs/` is gone.
- `prompt-experiments.md` → `judges/comparing-prompts.md`
- `known-review-skills.md` → `judges/known-review-skills.md`
- `blind-spots.md` and `settled.md` → `templates/`
- `outcome-summary.seed.md` → `data/outcome-summary.seed.md`
- `schema.md` → `run-files.md`

Paths without a folder are under `skills/meta-review/`.
