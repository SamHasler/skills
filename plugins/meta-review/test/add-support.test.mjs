import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { bodyOf, readFrontMatter, withFrontMatter } from '../skills/meta-review/scripts/front-matter.mjs'
import { loadValidator } from '../skills/meta-review/scripts/json-schema.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/add-support.mjs', import.meta.url))
const SCHEMA = fileURLToPath(new URL('../skills/meta-review/schemas/meta-review.schema.json', import.meta.url))
const validate = loadValidator(SCHEMA)

const front = (over = {}) => ({
  schema: 'meta-review/1',
  meta_review: { version: '0.1.0', commit: null, uncommitted: null },
  run: { ticket: 'DEMO-1', slug: 'add-widget', sha: 'abc1234def', round: 1, folder: 'meta-review-DEMO-1-add-widget-abc1234def-1' },
  mode: 'auto',
  invoked_by: 'user',
  started: '2026-01-15T10:00:00Z',
  completed: '2026-01-15T10:20:00Z',
  reviewed: { synthetic: false, sha: 'abc1234def', tree: '0123456789abcdef0123456789abcdef01234567', fixed_point: '1234567abc', head: 'abc1234def', diff: { files: 2, insertions: 30, deletions: 4 } },
  panel: 'quick',
  judges: [
    { j: 1, name: 'code-review', kind: 'built-in', group: 'code', model: 'claude-opus-5', tier: 'strong', tokens: 160000, status: 'ok', transcript: 'clean', comments: 2 },
  ],
  synthesis: { model: 'claude-opus-5', tier: 'strong', tokens: 40000 },
  support: [],
  tokens: { judges: 160000, synthesis: 40000, support: 0, total: 200000 },
  comments: { total: 2, by_priority: { issue: 1, suggestion: 1, question: 0, nitpick: 0, praise: 0 }, recommended: 1, passed: 0, passed_in_earlier_round: 0 },
  documents: ['meta-review.md'],
  ...over,
})

const TABLE = [
  '# Meta-review',
  '',
  '### Total spend, by model',
  '',
  '| Role         | Agent                | Kind     | Brief version | Model                             |   Tokens |',
  '| ------------ | -------------------- | -------- | ------------- | --------------------------------- | -------: |',
  '| Judge        | J1 `code-review`     | built-in | not recorded  | Opus 5 (`claude-opus-5`) [strong] |  160,000 |',
  '| Synthesis    | synthesis            | —        | —             | Opus 5 (`claude-opus-5`) [strong] |   40,000 |',
  '| **Subtotal** |                      |          |               | Opus 5 (`claude-opus-5`) [strong] |  200,000 |',
  '| **Combined** |                      |          |               |                                   | **200,000** |',
  '',
  'not counted: the main session, the triage verifiers, the outcome-labelling agents',
  '',
].join('\n')

async function makeRun(frontMatter = front(), body = TABLE) {
  const dir = await mkdtemp(join(tmpdir(), 'add-support-'))
  const file = join(dir, 'meta-review.md')
  await writeFile(file, withFrontMatter(frontMatter, body))
  return file
}

function add(file, args, expectStatus = 0) {
  const r = spawnSync(process.execPath, [SCRIPT, file, ...args], { encoding: 'utf8' })
  assert.equal(r.status, expectStatus, r.stderr)
  return r
}

const PANEL = ['--role', 'panel', '--model-name', 'Sonnet 5', '--model-id', 'claude-sonnet-5', '--tier', 'standard']

test('adds a panel row and entry, and updates the subtotals and totals together', async () => {
  const file = await makeRun()
  add(file, [...PANEL, '--tokens', '95000'])
  const text = await readFile(file, 'utf8')
  const data = readFrontMatter(text)
  assert.deepEqual(data.support, [{ role: 'panel', model: 'claude-sonnet-5', tokens: 95000 }])
  assert.equal(data.tokens.support, 95000)
  assert.equal(data.tokens.total, 295000)
  assert.deepEqual(validate(data), [])
  const body = bodyOf(text)
  assert.match(body, /\| Support \| panel \| — \| — \| Sonnet 5 \(`claude-sonnet-5`\) \[standard\] \| 95,000 \|/)
  assert.match(body, /\| \*\*Subtotal\*\* \|  \|  \|  \| Opus 5 \(`claude-opus-5`\) \[strong\] \| 200,000 \|/)
  assert.match(body, /\| \*\*Subtotal\*\* \|  \|  \|  \| Sonnet 5 \(`claude-sonnet-5`\) \[standard\] \| 95,000 \|/)
  assert.match(body, /\| \*\*Combined\*\* \|  \|  \|  \|  \| \*\*295,000\*\* \|/)
  assert.equal(body.match(/\*\*Subtotal\*\*/g).length, 2, 'one subtotal per model, the old ones replaced')
  assert.match(body, /not counted: the main session/)
})

test('two recorder entries are two rows, and the Support rows stay above Synthesis', async () => {
  const file = await makeRun()
  const recorder = ['--role', 'recorder', '--agent', 'recorder (triage)', '--model-name', 'Sonnet 5', '--model-id', 'claude-sonnet-5', '--tier', 'standard']
  add(file, [...recorder, '--tokens', '30000'])
  add(file, [...recorder, '--tokens', '20000'])
  const text = await readFile(file, 'utf8')
  const data = readFrontMatter(text)
  assert.deepEqual(data.support.map((s) => s.role), ['recorder', 'recorder'])
  assert.equal(data.tokens.support, 50000)
  assert.equal(data.tokens.total, 250000)
  const rows = bodyOf(text).split('\n').filter((l) => /^\| (Judge|Support|Synthesis) /.test(l)).map((l) => l.split('|')[1].trim())
  assert.deepEqual(rows, ['Judge', 'Support', 'Support', 'Synthesis'])
})

test('"not reported" is recorded as null and makes the totals unknown', async () => {
  const file = await makeRun()
  add(file, [...PANEL.slice(0, 2), '--model-name', 'Sonnet 5', '--tier', 'standard', '--tokens', 'not reported'])
  const text = await readFile(file, 'utf8')
  const data = readFrontMatter(text)
  assert.deepEqual(data.support, [{ role: 'panel', model: null, tokens: null }])
  assert.equal(data.tokens.support, null)
  assert.equal(data.tokens.total, null)
  assert.deepEqual(validate(data), [])
  const body = bodyOf(text)
  assert.match(body, /\| Support \| panel \| — \| — \| Sonnet 5 \(not reported\) \[standard\] \| not reported \|/)
  assert.match(body, /\*\*200,000 \+ not reported\*\*/)
})

test('a run made before the new entries, with support rows of its own, keeps them and adds the new one', async () => {
  const older = front({
    support: [{ role: 'ticket-fetch', model: 'claude-haiku-5', tokens: 8000 }],
    tokens: { judges: 160000, synthesis: 40000, support: 8000, total: 208000 },
  })
  const body = TABLE.replace(
    '| Synthesis ',
    '| Support      | ticket fetch for J1 (serves J1) | — | — | Haiku 5 (`claude-haiku-5`) [light] | 8,000 |\n| Synthesis ',
  )
  const file = await makeRun(older, body)
  add(file, [...PANEL, '--tokens', '95000'])
  const data = readFrontMatter(await readFile(file, 'utf8'))
  assert.deepEqual(data.support.map((s) => s.role), ['ticket-fetch', 'panel'])
  assert.equal(data.tokens.support, 103000)
  assert.equal(data.tokens.total, 303000)
  assert.deepEqual(validate(data), [])
})

test('refuses a table with a pending figure, and a file with no spend table', async () => {
  const pending = await makeRun(front(), TABLE.replace('   40,000 |', ' pending |'))
  const r = add(pending, [...PANEL, '--tokens', '1'], 1)
  assert.match(r.stderr, /pending/)
  const none = await makeRun(front(), '# Nothing here\n')
  assert.match(add(none, [...PANEL, '--tokens', '1'], 1).stderr, /no "Total spend, by model" table/)
  assert.match(add(none, [...PANEL, '--tokens', 'many'], 2).stderr, /whole number/)
})
