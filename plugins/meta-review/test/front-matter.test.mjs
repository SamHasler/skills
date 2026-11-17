import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { bodyOf, parseYaml, readFrontMatter, replaceFrontMatter, toYaml } from '../skills/meta-review/scripts/front-matter.mjs'
import { loadValidator } from '../skills/meta-review/scripts/json-schema.mjs'

const SCRIPTS = fileURLToPath(new URL('../skills/meta-review/scripts/', import.meta.url))
const SCHEMAS = fileURLToPath(new URL('../skills/meta-review/schemas/', import.meta.url))
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const DEMO_1 = 'meta-review-DEMO-1-add-widget-abc1234def-1'
const DEMO_2 = 'meta-review-DEMO-2-fix-list-def5678abc-1'

const SCHEMA_FOR = file =>
  file === 'meta-review.md' ? 'meta-review' :
  file === 'triage.md' ? 'triage' :
  file === 'outcome.md' ? 'outcome' :
  file === 'remedies.md' ? 'remedies' :
  /^J\d+-.*\.md$/.test(file) ? 'judge' : null

const validators = {}
const validate = (file, data) => {
  const name = SCHEMA_FOR(file)
  validators[name] ??= loadValidator(join(SCHEMAS, `${name}.schema.json`))
  return validators[name](data)
}

function node(script, args) {
  const result = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

async function copyRuns(edit = () => {}) {
  const root = await mkdtemp(join(tmpdir(), 'front-matter-'))
  cpSync(RUNS, root, { recursive: true })
  edit(root)
  return root
}

const stripAll = root => {
  for (const dir of readdirSync(root)) {
    for (const f of readdirSync(join(root, dir))) {
      const p = join(root, dir, f)
      writeFileSync(p, bodyOf(readFileSync(p, 'utf8')).replace(/^\n/, ''))
    }
  }
}

test('every fixture with front matter is valid against its schema', () => {
  let checked = 0
  for (const dir of readdirSync(RUNS)) {
    for (const f of readdirSync(join(RUNS, dir))) {
      if (!SCHEMA_FOR(f)) continue
      const data = readFrontMatter(readFileSync(join(RUNS, dir, f), 'utf8'))
      if (!data) continue
      assert.deepEqual(validate(f, data), [], `${dir}/${f}`)
      checked++
    }
  }
  assert.equal(checked, 6, 'expected front matter on every DEMO-1 run file')
})

test('the schemas reject a value that is not well formed', () => {
  const data = readFrontMatter(readFileSync(join(RUNS, DEMO_1, 'outcome.md'), 'utf8'))
  assert.ok(validate('outcome.md', { ...data, status: 'done' }).length)
  assert.ok(validate('outcome.md', { ...data, landed: 'not a sha' }).length)
  assert.ok(validate('outcome.md', { ...data, checked: '20 January 2026' }).length)
  assert.ok(validate('outcome.md', { ...data, note: 'free text' }).length)
  const { tokens, ...missing } = data
  assert.ok(validate('outcome.md', missing).length)
})

test('toYaml output parses back to the same value, here and in js-yaml', () => {
  const value = readFrontMatter(readFileSync(join(RUNS, DEMO_1, 'meta-review.md'), 'utf8'))
  const yaml = toYaml(value)
  assert.deepEqual(parseYaml(yaml), value)
  // A SHA of digits and an "e" is a float to a YAML parser unless quoted; toYaml quotes every string.
  const tricky = { sha: '1234e56', date: '2026-01-15', version: '0.1.0', none: null, empty: [], list: ['a', 'b'] }
  assert.deepEqual(parseYaml(toYaml(tricky)), tricky)
  let jsYaml
  try {
    jsYaml = createRequire(join(process.cwd(), 'package.json'))('js-yaml')
  } catch {
    return
  }
  assert.deepEqual(jsYaml.load(yaml), value)
  assert.deepEqual(jsYaml.load(toYaml(tricky)), tricky)
})

test('replaceFrontMatter keeps the body', () => {
  const text = readFileSync(join(RUNS, DEMO_1, 'outcome.md'), 'utf8')
  const data = { ...readFrontMatter(text), tokens: 1 }
  const out = replaceFrontMatter(text, data)
  assert.equal(readFrontMatter(out).tokens, 1)
  assert.equal(bodyOf(out), bodyOf(text))
})

test('score-judges reads the front matter before the body', async () => {
  const root = await copyRuns(r => {
    const mr = join(r, DEMO_1, 'meta-review.md')
    const text = readFileSync(mr, 'utf8')
    const fm = readFrontMatter(text)
    writeFileSync(mr, replaceFrontMatter(text, { ...fm, meta_review: { version: '0.2.0', commit: null, uncommitted: null }, started: '2026-01-14' }))
  })
  const out = join(root, 'summary.md')
  node('score-judges.mjs', ['summary', '--root', root, '--project', root, '--out', out])
  const text = await readFile(out, 'utf8')
  assert.match(text, /\| `DEMO-1-add-widget-abc1234def-1` \| 2026-01-14 \| `code-review` \| code \| Sonnet 5 \| standard \| 0\.2\.0 \| 120,000 \|/)
})

test('score-judges takes the status from the front matter', async () => {
  const root = await copyRuns(r => {
    const p = join(r, DEMO_1, 'outcome.md')
    const text = readFileSync(p, 'utf8')
    writeFileSync(p, replaceFrontMatter(text, { ...readFrontMatter(text), status: 'pending' }))
  })
  const output = JSON.parse(node('score-judges.mjs', ['rank', '--root', root, '--project', root]))
  assert.equal(output.settledOutcomeReports, 0)
})

test('score-judges falls back to the body for runs without front matter', async () => {
  const root = await copyRuns(stripAll)
  const out = join(root, 'summary.md')
  node('score-judges.mjs', ['summary', '--root', root, '--project', root, '--out', out])
  const text = await readFile(out, 'utf8')
  assert.match(text, /\| `DEMO-1-add-widget-abc1234def-1` \| 2026-01-15 \| `code-review` \| code \| Sonnet 5 \| standard \| 0\.1\.0 \(fedcba9876, uncommitted changes\) \| 120,000 \|/)
})

test('add-front-matter builds valid front matter from the body, and only what it parses', async () => {
  const root = await copyRuns(stripAll)
  const dir = join(root, DEMO_1)
  const summary = JSON.parse(node('add-front-matter.mjs', [dir, join(root, DEMO_2)]))
  assert.equal(summary.written.length, 8)
  for (const dir2 of [DEMO_1, DEMO_2]) {
    for (const f of readdirSync(join(root, dir2))) {
      if (!SCHEMA_FOR(f)) continue
      const data = readFrontMatter(readFileSync(join(root, dir2, f), 'utf8'))
      assert.ok(data, `${dir2}/${f} has front matter`)
      assert.deepEqual(validate(f, data), [], `${dir2}/${f}`)
    }
  }
  const read = f => readFrontMatter(readFileSync(join(dir, f), 'utf8'))
  const mr = read('meta-review.md')
  assert.deepEqual(mr.meta_review, { version: '0.1.0', commit: 'fedcba9876', uncommitted: true })
  assert.deepEqual(mr.run, { ticket: 'DEMO-1', slug: 'add-widget', sha: 'abc1234def', round: 1, folder: DEMO_1 })
  assert.equal(mr.mode, 'manual')
  assert.equal(mr.invoked_by, 'user')
  assert.equal(mr.started, '2026-01-15')
  assert.equal(mr.completed, null)
  assert.equal(mr.synthesis.model, 'claude-sonnet-5')
  assert.equal(mr.comments.total, 3)
  assert.equal(mr.comments.recommended, 2)
  assert.equal(mr.comments.passed, 1)
  assert.equal(mr.comments.by_priority.issue, null, 'the fixture aggregate has no priority sections')
  const out = read('outcome.md')
  assert.equal(out.status, 'settled')
  assert.equal(out.checked, '2026-01-20')
  assert.equal(out.landed, 'abc1234def')
  assert.deepEqual(out.verdicts, { fixed: 2, not_fixed: 1, unclear: 0, excluded_praise: 0, excluded_lint: 0 })
  assert.equal(out.escaped, 0)
  assert.equal(out.fixes_no_judge_raised, 0)
  assert.equal(out.tokens, 160000)
  const tri = read('triage.md')
  assert.deepEqual(tri.dispositions, { fixed: 2, partly_fixed: 0, separate: 0, passed: 1, for_user: 0 })
  assert.deepEqual(tri.fix_commits, ['def5678abc'])
  assert.equal(tri.cap, 5)
  assert.equal(tri.handed_over, true)
  assert.deepEqual(read('remedies.md').decisions, { pending: 1, applied: 0, drafted: 0, declined: 1, deferred: 0 })
  const j1 = read('J1-code-review.md')
  assert.equal(j1.j, 1)
  assert.equal(j1.name, 'code-review')
  assert.equal(j1.model, null, 'the fixture judge file records no model line')
  assert.equal(readFrontMatter(readFileSync(join(root, DEMO_2, 'outcome.md'), 'utf8')).status, 'pending')
})

test('add-front-matter never overwrites front matter, and --dry-run writes nothing', async () => {
  const root = await copyRuns()
  const before = readFileSync(join(root, DEMO_1, 'outcome.md'), 'utf8')
  const summary = JSON.parse(node('add-front-matter.mjs', [join(root, DEMO_1)]))
  assert.equal(summary.written.length, 0)
  assert.equal(summary.skipped.length, 6)
  assert.equal(readFileSync(join(root, DEMO_1, 'outcome.md'), 'utf8'), before)

  const plain = join(root, DEMO_2, 'outcome.md')
  const text = readFileSync(plain, 'utf8')
  const stdout = node('add-front-matter.mjs', ['--dry-run', join(root, DEMO_2)])
  assert.match(stdout, /schema: "meta-review-outcome\/1"/)
  assert.equal(readFileSync(plain, 'utf8'), text)
  assert.ok(existsSync(plain))
})
