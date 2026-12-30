import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { parseLocationLine } from '../skills/meta-review/scripts/aggregate-comments.mjs'
import { withFrontMatter } from '../skills/meta-review/scripts/front-matter.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/check-aggregate.mjs', import.meta.url))
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const OLD_RUN = fileURLToPath(new URL('./fixtures/links/meta-review-DEMO-3-links-aaaa111bbb-1', import.meta.url))
const DEMO_1 = 'meta-review-DEMO-1-add-widget-abc1234def-1'

const FRONT_MATTER = {
  schema: 'aggregate/1',
  run: { ticket: 'DEMO-1', slug: 'add-widget', sha: 'abc1234def', round: 1, folder: DEMO_1 },
  comments: {
    total: 3,
    by_priority: { issue: 1, suggestion: 2, question: 0, nitpick: 0, praise: 0 },
    recommended: 2,
    passed: 1,
    passed_in_earlier_round: 0,
  },
  reviewed: {
    synthetic: false,
    sha: 'abc1234def',
    tree: 'fedcba9876',
    fixed_point: '1234567abc',
    head: 'abc1234def',
    diff: { files: 2, insertions: 30, deletions: 4 },
    dependencies: null,
    gates: null,
    squashed: [],
    refs: null,
    message: null,
  },
}

// A run folder holding the DEMO-1 aggregate, with the front matter given and the body changed by `edit`.
function makeAggregate({ frontMatter = FRONT_MATTER, edit = (body) => body } = {}) {
  const dir = join(mkdtempSync(join(tmpdir(), 'check-aggregate-')), DEMO_1)
  mkdirSync(dir)
  const body = edit(readFileSync(join(RUNS, DEMO_1, 'aggregate-by-priority.md'), 'utf8'))
  const file = join(dir, 'aggregate-by-priority.md')
  writeFileSync(file, withFrontMatter(frontMatter, body))
  return { dir, file }
}

const check = (target) => spawnSync(process.execPath, [SCRIPT, target], { encoding: 'utf8' })

test('an aggregate whose front matter matches its comments passes', () => {
  const { dir } = makeAggregate()
  const r = check(dir)
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /aggregate-by-priority\.md: valid/)
})

test('a count that disagrees with the comments fails, naming the count and the comments', () => {
  const fm = structuredClone(FRONT_MATTER)
  fm.comments.by_priority.issue = 2
  fm.comments.passed = 0
  const r = check(makeAggregate({ frontMatter: fm }).file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /comments\.by_priority\.issue is 2 but the comment sections count 1 \(C01\) \(rule: counts match the comments/)
  assert.match(r.stdout, /comments\.passed is 0 but the comment sections count 1 \(C03\)/)
})

test('a comment with no location line fails, naming the comment', () => {
  const r = check(makeAggregate({ edit: (b) => b.replace('`suggestion` (J2: medium) — `src/helpers.ts:5`\n', '') }).file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /C02: no location line directly under the judges line \(rule: location line; see run-files\.md, section `aggregate-by-<grouping>\.md`\)/)
})

test('a malformed location line fails, naming the comment and what is wrong', () => {
  const r = check(makeAggregate({ edit: (b) => b.replace('`src/helpers.ts:5`', 'src/helpers.ts line 5') }).file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /C02: the location line is malformed: location src\/helpers\.ts line 5 is not `path:line`/)
  const bad = check(makeAggregate({ edit: (b) => b.replace('`issue` (J1: high)', '`blocker` (J1: high)') }).file)
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /C01: the location line is malformed: prefix "blocker" is not one of issue, suggestion, question, note, nitpick, praise/)
})

test('a passed comment whose text says passed in round N counts as passed in an earlier round', () => {
  const edit = (b) => b.replace('`suggestion` (J2: low)', '`suggestion` (J2: low)\n\nPassed in round 1: the order is not part of the contract.')
  const stale = check(makeAggregate({ edit }).file)
  assert.equal(stale.status, 1)
  assert.match(stale.stdout, /comments\.passed_in_earlier_round is 0 but the comment sections count 1 \(C03\)/)
  const fm = structuredClone(FRONT_MATTER)
  fm.comments.passed_in_earlier_round = 1
  assert.equal(check(makeAggregate({ frontMatter: fm, edit }).file).status, 0)
})

test('a commit-message location passes', () => {
  const r = check(makeAggregate({ edit: (b) => b.replace('— `src/helpers.ts:5`', '— commit message') }).file)
  assert.equal(r.status, 0, r.stdout)
})

test('a heading with neither marker fails', () => {
  const r = check(makeAggregate({ edit: (b) => b.replace('### 🙈 C03', '### C03') }).file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /C03: the heading has neither 🙋‍♂️ nor 🙈/)
})

test('front matter that does not validate against the schema fails', () => {
  const fm = structuredClone(FRONT_MATTER)
  delete fm.reviewed.squashed
  const r = check(makeAggregate({ frontMatter: fm }).file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /front matter \$\.reviewed: missing squashed \(rule: aggregate\.schema\.json/)
})

test('a run made before aggregate front matter existed is skipped and says why', () => {
  const r = check(OLD_RUN)
  assert.equal(r.status, 0, r.stdout)
  assert.match(r.stdout, /skipped \(no front matter: written before aggregates had front matter/)
})

test('parseLocationLine reads every form of the location line', () => {
  assert.deepEqual(parseLocationLine('`issue` (J2: high) — `src/a.ts:12`, `src/b.ts:30-34`'), {
    prefix: 'issue',
    count: 'issue',
    label: 'J2: high',
    locations: [
      { path: 'src/a.ts', from: 12, to: 12 },
      { path: 'src/b.ts', from: 30, to: 34 },
    ],
  })
  assert.equal(parseLocationLine('`note` (J1: info) — commit message').locations, 'commit message')
  assert.equal(parseLocationLine('`note` (J1: info)').count, 'question')
  assert.deepEqual(parseLocationLine('`praise` (J3: praise)').locations, [])
  assert.equal(parseLocationLine('`issue (blocking)` (J2: high) — `src/a.ts:1`').prefix, 'issue')
  assert.match(parseLocationLine('`issue` — `src/a.ts:12`').error, /label in brackets/)
  assert.match(parseLocationLine('`issue` (J2: high) `src/a.ts:12`').error, /" — "/)
  assert.match(parseLocationLine('`issue` (J2: high) — `src/a.ts:20-12`').error, /runs backwards/)
  assert.match(parseLocationLine('`issue` (J2: high) — `src/a.ts`').error, /not `path:line`/)
})

test('a usage error exits 2', () => {
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2)
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--strict', RUNS], { encoding: 'utf8' }).status, 2)
})
