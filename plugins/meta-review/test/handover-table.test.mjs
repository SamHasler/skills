process.env.TZ = 'UTC';

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { withFrontMatter } from '../skills/meta-review/scripts/front-matter.mjs'
import {
  cellText,
  findAnchor,
  formatStarted,
  formatTokens,
  githubSlug,
  headingAnchors,
  subjectOf,
} from '../skills/meta-review/scripts/handover-table.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/handover-table.mjs', import.meta.url))

const run = (...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}

// --- githubSlug, headingAnchors and findAnchor ---

test('githubSlug lower-cases, drops punctuation and emoji, and turns spaces into hyphens', () => {
  const cases = {
    'Where the combined review came from': 'where-the-combined-review-came-from',
    'Questions and notes': 'questions-and-notes',
    '`praise`': 'praise',
    'Per judge': 'per-judge',
    'Issues & \u2705 more!': 'issues---more',
    'Round 2: the fix (partly)': 'round-2-the-fix-partly',
    'snake_case and kebab-case': 'snake_case-and-kebab-case',
    'A [link](https://example.com/x) heading': 'a-link-heading',
  }
  for (const [heading, slug] of Object.entries(cases)) assert.equal(githubSlug(heading), slug, heading)
})

test('headingAnchors numbers repeated slugs and skips headings inside code fences', () => {
  const md = ['# Title', '## Comments', '```', '## Not a heading', '```', '## Comments', '## Comments ##', ''].join('\n')
  assert.deepEqual(
    headingAnchors(md).map((h) => h.anchor),
    ['title', 'comments', 'comments-1', 'comments-2'],
  )
})

test('findAnchor matches a heading by text at any level, or at the level given', () => {
  const md = '# T\n\n### Where the combined review came from\n\n## `Praise`\n'
  assert.equal(findAnchor(md, null, /^where the combined review came from$/i), 'where-the-combined-review-came-from')
  assert.equal(findAnchor(md, 2, /^where the combined review came from$/i), null)
  assert.equal(findAnchor(md, 2, /^praise$/i), 'praise')
  assert.equal(findAnchor(md, null, /^missing$/i), null)
})

// --- formatting ---

test('formatTokens writes thousands as k and millions as M with two decimals', () => {
  assert.equal(formatTokens(950), '950')
  assert.equal(formatTokens(517000), '517k')
  assert.equal(formatTokens(516600), '517k')
  assert.equal(formatTokens(1050000), '1.05M')
  assert.equal(formatTokens(999700), '1.00M')
  assert.equal(formatTokens(null), '?')
})

test('formatStarted gives month, day and local time, or the date alone', () => {
  assert.equal(formatStarted('2026-12-15T18:50:12Z'), 'Dec 15 18:50')
  assert.equal(formatStarted('2026-12-15T18:50:00+01:00'), 'Dec 15 17:50')
  assert.equal(formatStarted('2026-01-05'), 'Jan 5')
  assert.equal(formatStarted(null), null)
  assert.equal(formatStarted('yesterday'), null)
})

test('subjectOf and cellText', () => {
  assert.equal(subjectOf('\n\nAdd a | b <x>\n\nBody'), 'Add a | b <x>')
  assert.equal(cellText('Add a | b <x>'), 'Add a \\| b &lt;x>')
})

// --- the table ---

const aggregate = (kinds) =>
  `# Aggregate\n\n${kinds.map((k) => `## ${k}\n\n### C01 \u2014 a comment\n`).join('\n')}`

const reviewFront = (n, over = {}) => ({
  schema: 'meta-review/1',
  run: { folder: `meta-review-PROJ-123-demo-${n}` },
  started: `2026-12-15T1${n}:50:00Z`,
  reviewed: { sha: `${n}`.repeat(12), diff: { files: 3 * n, insertions: 60 * n, deletions: 31 } },
  tokens: { total: 400000 * n + 250000 },
  judges: [
    { j: 1, status: 'ok' },
    { j: 2, status: 'rerun' },
    { j: 3, status: 'ok' },
    { j: 4, status: 'failed' },
    { j: 5, status: 'killed' },
  ],
  comments: {
    total: 5 * n,
    by_priority: { issue: 0, suggestion: n, question: 0, nitpick: 2, praise: 5 * n - 2 - n },
    recommended: 1,
    passed: 1,
    passed_in_earlier_round: n - 1,
  },
  ...over,
})

const triageFront = (n, over = {}) => ({
  schema: 'meta-review-triage/1',
  round: n,
  dispositions: { fixed: 2, partly_fixed: 0, separate: n - 1, passed: 1 + n, for_user: 0 },
  next_round: null,
  ...over,
})

// Two rounds of PROJ-123 under one artefact root; round 2's triage.md names round 1 as its previous.
function makeRun({ outcome = null, oldRound1 = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'handover-table-'))
  const one = join(root, 'meta-review-PROJ-123-demo-1111111111-1')
  const two = join(root, 'meta-review-PROJ-123-demo-2222222222-2')
  mkdirSync(one)
  mkdirSync(two)
  const front = reviewFront(1)
  if (oldRound1) delete front.comments.passed_in_earlier_round
  writeFileSync(join(one, 'meta-review.md'), withFrontMatter(front, '# R1\n\n## Where the combined review came from\n\n## Total spend, by model\n'))
  writeFileSync(join(one, 'aggregate-by-priority.md'), aggregate(['Issues', 'Suggestions', 'Nitpicks', 'Praise']))
  writeFileSync(join(one, 'original-message.txt'), 'Add the demo | widget\n\nBody.\n')
  writeFileSync(
    join(one, 'triage.md'),
    withFrontMatter(triageFront(1, { next_round: 'meta-review-PROJ-123-demo-2222222222-2' }), '# T1\n\n## Comments\n'),
  )
  writeFileSync(join(two, 'meta-review.md'), withFrontMatter(reviewFront(2), '# R2\n\n## Where the combined review came from\n\n## Total spend, by model\n'))
  writeFileSync(join(two, 'aggregate-by-priority.md'), aggregate(['Suggestions', 'Questions and notes', 'Praise']))
  writeFileSync(join(two, 'squash-message.txt'), 'Add the demo widget\n\nBody, reworded.\n')
  writeFileSync(
    join(two, 'triage.md'),
    withFrontMatter(triageFront(2), '# T2\n\n- **Previous round:** [`meta-review-PROJ-123-demo-1111111111-1`](../meta-review-PROJ-123-demo-1111111111-1/triage.md)\n\n## Comments\n'),
  )
  if (outcome) writeFileSync(join(two, 'outcome.md'), withFrontMatter(outcome, '# O\n\n## Per judge\n'))
  return { root, one, two }
}

const lines = (stdout) => stdout.trimEnd().split('\n')

test('prints a group row, a column row, one row per round oldest first, bold totals and a key', () => {
  const { two } = makeRun()
  const r = run(two)
  assert.equal(r.status, 0, r.stderr)
  const out = lines(r.stdout)
  const cell = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim())
  assert.deepEqual(cell(out[0]).filter(Boolean), ['**Commit**', '**Review**', '**Triage**', '**Cost**'])
  assert.equal(cell(out[0]).length, 4 + 7 + 3 + 1)
  assert.match(out[1], /^\| --- \| --- \| --- \| --- \| ---: /)
  assert.deepEqual(cell(out[2]).slice(0, 5), ['**Started**', '**Commit**', '**Message**', '**Files/Added/Removed**', '**Comments**'])
  assert.deepEqual(cell(out[2]).slice(5, 11), ['**Issues**', '**Suggestions**', '**Nits**', '**Questions**', '**Praise**', '**Judges**'])
  assert.deepEqual(cell(out[2]).slice(11), ['**Triage**', '**Passed (before)**', '**Separate**', '**Tokens**'])

  const round1 = cell(out[3])
  assert.equal(round1[0], 'Dec 15 11:50')
  assert.equal(round1[1], '`1111111111`')
  assert.equal(round1[2], 'Add the demo \\| widget')
  assert.equal(round1[3], '3  +60  \u221231')
  const round2 = cell(out[4])
  assert.equal(round2[2], 'Add the demo widget')
  assert.equal(round2[3], '6  +120  \u221231')

  assert.equal(cell(out[5])[0], '**Total**')
  const total = cell(out[5])
  assert.deepEqual(total.slice(4), ['**15**', '**0**', '**3**', '**4**', '**0**', '**8**', '**4**', '**10**', '**5 (1)**', '**1**', '**1.70M**'])
  assert.deepEqual(total.slice(1, 4), ['', '', ''])
  assert.equal(out.length, 8)
  assert.equal(out[7], 'A blank cell means the file has not been made yet. "?" means the file exists but does not record the number. In Passed (before), the number in brackets was passed in an earlier round.')
})

test('counts only the judges that completed, and links each number to a fixed section', () => {
  const { two } = makeRun()
  const out = lines(run(two).stdout)
  const row = out[4]
  const base = 'meta-review-PROJ-123-demo-2222222222-2'
  assert.ok(row.includes(`[10](${base}/aggregate-by-priority.md)`), row)
  assert.ok(row.includes(`[2](${base}/aggregate-by-priority.md#suggestions)`), row)
  assert.ok(row.includes(`[2](${base}/meta-review.md#where-the-combined-review-came-from)`), row)
  assert.ok(row.includes(`[6](${base}/triage.md#comments)`), row)
  assert.ok(row.includes(`[3](${base}/triage.md#comments) (1)`), row)
  assert.ok(!row.includes('#meta-review-proj'), 'no link uses a title heading')
})

test('a zero count is not a link, and a kind with no section links to the file', () => {
  const { two } = makeRun()
  const row = lines(run(two).stdout)[3]
  const base = 'meta-review-PROJ-123-demo-1111111111-1'
  assert.ok(row.includes(' 0 |'), row)
  assert.ok(row.includes(`[1](${base}/aggregate-by-priority.md#suggestions)`), row)
  assert.ok(row.includes(`[2](${base}/aggregate-by-priority.md#nitpicks)`), row)
})

test('the Outcomes group appears only when a round has outcome.md; a pending file gives "?" and an absent one a blank', () => {
  const none = lines(run(makeRun().two).stdout)
  assert.ok(!none[0].includes('Outcomes'))

  const pending = {
    schema: 'meta-review-outcome/1',
    status: 'pending',
    verdicts: null,
    tokens: null,
  }
  const out = lines(run(makeRun({ outcome: pending }).two).stdout)
  assert.ok(out[0].includes('**Outcomes**') && out[0].includes('**Cost**'))
  assert.ok(out[2].endsWith('**Fixed** | **Not fixed** | **Unclear** | **Excluded praise** | **Excluded lint** | **Tokens** |'))
  assert.match(out[3], /\| {2}\| {2}\| {2}\| {2}\| {2}\| \[650k\]\(.*\) \|$/)
  assert.match(out[4], /\| \? \| \? \| \? \| \? \| \? \| \[1\.05M\]\(.*\) \|$/)
  assert.match(out[5], /\| \*\*\?\*\* \| \*\*\?\*\* \| \*\*\?\*\* \| \*\*\?\*\* \| \*\*\?\*\* \| \*\*1\.70M\*\* \|$/)
})

test('a settled outcome gives its verdicts, linked to Per judge', () => {
  const settled = {
    schema: 'meta-review-outcome/1',
    status: 'settled',
    verdicts: { fixed: 3, not_fixed: 1, unclear: 0, excluded_praise: 4, excluded_lint: 0 },
    tokens: 1,
  }
  const { two } = makeRun({ outcome: settled })
  const row = lines(run(two).stdout)[4]
  const base = 'meta-review-PROJ-123-demo-2222222222-2'
  assert.ok(row.includes(`[3](${base}/outcome.md#per-judge)`), row)
  assert.ok(row.includes(`[1.05M](${base}/meta-review.md#total-spend-by-model)`), row)
  assert.ok(row.includes(' 0 | [4]'), row)
})

test('Tokens and its Cost group appear with no outcome.md, and a missing total gives "?"', () => {
  const { one, two } = makeRun()
  const out = lines(run(two).stdout)
  assert.ok(out[0].includes('**Cost**') && !out[0].includes('Outcomes'))
  assert.ok(out[3].endsWith('[650k](meta-review-PROJ-123-demo-1111111111-1/meta-review.md#total-spend-by-model) |'), out[3])
  writeFileSync(join(one, 'meta-review.md'), withFrontMatter(reviewFront(1, { tokens: { total: null } }), '# R1\n'))
  assert.ok(lines(run(two).stdout)[3].endsWith('| ? |'))
})

test('Tokens is the round\'s tokens.total, so it includes the panel and recorder support entries', () => {
  const { one, two } = makeRun()
  const support = [
    { role: 'panel', model: 'claude-sonnet-5', tokens: 95000 },
    { role: 'recorder', model: 'claude-sonnet-5', tokens: 30000 },
  ]
  writeFileSync(
    join(one, 'meta-review.md'),
    withFrontMatter(reviewFront(1, { support, tokens: { judges: 400000, synthesis: 90000, support: 125000, total: 615000 } }), '# R1\n\n### Total spend, by model\n'),
  )
  const out = lines(run(two).stdout)
  assert.ok(out[3].includes('[615k](meta-review-PROJ-123-demo-1111111111-1/meta-review.md#total-spend-by-model)'), out[3])
})

test('a missing field in an older run gives "?" in its cell', () => {
  const { two } = makeRun({ oldRound1: true })
  const out = lines(run(two).stdout)
  assert.ok(/\(\?\) \|/.test(out[3]), out[3])
  assert.ok(out[5].includes('(?)'), out[5])
})

test('one round has no totals row, and --absolute writes absolute forward-slash links', () => {
  const { one } = makeRun()
  // Without next_round, round 1 is the last round.
  writeFileSync(join(one, 'triage.md'), withFrontMatter(triageFront(1), '# T1\n\n## Comments\n'))
  const out = lines(run('--absolute', one).stdout)
  assert.equal(out.length, 6)
  assert.ok(!out.some((l) => l.includes('**Total**')))
  const prefix = one.split('\\').join('/').replace(/ /g, '%20')
  assert.ok(out[3].includes(`](${prefix}/aggregate-by-priority.md`), out[3])
})

test('given the first round, it follows next_round forward to the last', () => {
  const { one } = makeRun()
  const out = lines(run(one).stdout)
  assert.ok(out[3].includes('`1111111111`') && out[4].includes('`2222222222`'))
})

test('with several folders the rows follow the order given', () => {
  const { one, two } = makeRun()
  const out = lines(run(one, two).stdout)
  assert.ok(out[3].includes('`1111111111`') && out[4].includes('`2222222222`'))
})

test('a round whose files are not made yet has blank cells', () => {
  const { one, two } = makeRun()
  // Round 2 has its review so far: no triage.md and no aggregate.
  for (const f of ['triage.md', 'aggregate-by-priority.md']) rmSync(join(two, f))
  const r = run(one, two)
  assert.equal(r.status, 0, r.stderr)
  const out = lines(r.stdout)
  assert.ok(out[4].includes('|  |  |  | [1.05M]('), out[4])
  assert.ok(out[4].includes(' | 10 | 2 | 2 | 0 | 6 | [2]') === false)
  assert.ok(out[4].includes('| 10 |'), out[4])
  assert.match(out[5], /\*\*Total\*\*/)
})

test('usage errors exit 2 and a missing folder exits 1', () => {
  assert.equal(run().status, 2)
  assert.equal(run('--nope', 'x').status, 2)
  const r = run(join(tmpdir(), 'no-such-run-folder-handover'))
  assert.equal(r.status, 1)
  assert.match(r.stderr, /no such run folder/)
})
