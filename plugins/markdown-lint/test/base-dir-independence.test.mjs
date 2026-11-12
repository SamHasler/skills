// Base-directory independence.
//
// `scope` and the `allow`-map keys match against the linted file's own ABSOLUTE
// path (rules/lib/glob.cjs) rather than a base-relative one. An `overrides`
// filter glob is matched against a path relative to the run's base directory
// (the working directory for the CLI, the workspace folder for an editor) and
// silently stops matching once the linted file's relative path needs a leading
// `../`, which depends on where the tool happened to be started. This test lints
// the same absolute file paths through the markdownlint promise API directly
// (bypassing markdownlint-cli2 and its own config discovery, which is itself
// base-directory-sensitive and not what this test is about), after
// `process.chdir()` to several unrelated directories, and asserts identical
// findings every time.
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { lint } from 'markdownlint/promise'
import { FIXTURES, skillModule } from './helpers.mjs'

// The same rule config as test/fixtures/.markdownlint-cli2.jsonc's `scope` and
// `allow`-map entries, kept inline rather than parsed from that file: this test
// proves the MATCHING is base-directory independent, and the golden file and the
// drift guard already cover the config content.
const SKILL_REFERENCES = { withinFolderContaining: 'SKILL.md', exclude: ['**/SKILL.md'], longerThan: 100, threshold: 2 }
// toc-depth-hint has no heading count and rejects `threshold` in its scope.
const { threshold: _unused, ...SKILL_REFERENCES_NO_THRESHOLD } = SKILL_REFERENCES

const config = {
  default: false,
  'link-target': {
    allow: {
      '**/behaviour/06-allowlist-exact.md': ['exact-fictional.md'],
      '**/behaviour/07-allowlist-wildcard.md': ['examples/*.md'],
    },
  },
  'toc-required': { scope: ['**/rules/**', '**/in-scope/**', SKILL_REFERENCES] },
  'toc-depth-hint': { severity: 'warning', scope: ['**/rules/**', '**/in-scope/**', SKILL_REFERENCES_NO_THRESHOLD] },
}

const files = [
  'behaviour/06-allowlist-exact.md',
  'behaviour/07-allowlist-wildcard.md',
  'behaviour/in-scope/toc-required.md',
  'behaviour/in-scope/toc-depth-hint.md',
  'behaviour/out-of-scope/toc-required.md',
  'behaviour/out-of-scope/toc-depth-hint.md',
  'behaviour/skills/demo/reference-over-100.md',
  'behaviour/skills/demo/reference-exactly-100.md',
  'behaviour/skills/demo/SKILL.md',
  'behaviour/skills/demo-depth/reference-over-100.md',
].map((rel) => path.join(FIXTURES, ...rel.split('/')))

// Unrelated to the fixtures tree, which is the point: an `overrides` filter run
// from the filesystem root or the home folder needs a `../`-laden relative path
// to reach a fixture, and would silently drop `scope` and `allow` in that shape.
const CHDIR_TARGETS = [FIXTURES, path.parse(FIXTURES).root, os.homedir()]

const summarize = (results) =>
  Object.fromEntries(
    Object.entries(results).map(([name, errors]) => [
      name,
      errors.map((e) => `${e.ruleNames[1] || e.ruleNames[0]}:${e.lineNumber}:${e.severity}`).sort(),
    ]),
  )

test('findings are identical whichever directory the process runs from', async () => {
  const customRules = [...skillModule('links.cjs'), ...skillModule('toc.cjs'), ...skillModule('tables.cjs')]
  const originalCwd = process.cwd()
  const runs = []
  try {
    for (const dir of CHDIR_TARGETS) {
      process.chdir(dir)
      runs.push({ dir, summary: summarize(await lint({ files, config, customRules, resultVersion: 3 })) })
    }
  } finally {
    process.chdir(originalCwd)
  }

  const [first, ...rest] = runs
  for (const run of rest) {
    assert.deepEqual(run.summary, first.summary, `cwd=${run.dir} differs from cwd=${first.dir}`)
  }
  // Without this, "identical" would be trivially true of three empty result sets.
  assert.ok(
    Object.values(first.summary).some((findings) => findings.length > 0),
    'no fixture produced any finding; the comparison is vacuous',
  )
})
