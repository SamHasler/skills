import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { bodyOf, readFrontMatter } from '../skills/meta-review/scripts/front-matter.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/write-front-matter.mjs', import.meta.url))
const VALIDATE = fileURLToPath(new URL('../skills/meta-review/scripts/validate-front-matter.mjs', import.meta.url))
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const DEMO_1 = 'meta-review-DEMO-1-add-widget-abc1234def-1'

const SKIPPED_REASON = 'package-lock.json differs from abc1234def'
const DEPENDENCIES = {
  where: 'worktree',
  linked: ['frontend/app-a'],
  skipped: [{ folder: 'frontend/app-b', reason: SKIPPED_REASON }],
}
const GATES = [
  { gate: 'type check', result: 'pass', commit: 'abc1234def' },
  { gate: 'lint', result: 'pass', commit: 'abc1234def' },
  { gate: 'tests', result: 'fail', commit: 'abc1234def' },
]

// A copy of the DEMO-1 run folder, whose meta-review.md has front matter, a title, and the Synthesis
// model, Mode and Meta-review lines, with the data files given written beside it.
function makeRun({ dependencies, gates } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'write-front-matter-'))
  const dir = join(root, DEMO_1)
  cpSync(join(RUNS, DEMO_1), dir, { recursive: true })
  if (dependencies !== undefined) writeFileSync(join(dir, 'dependencies.json'), JSON.stringify(dependencies))
  if (gates !== undefined) writeFileSync(join(dir, 'gates.json'), JSON.stringify(gates))
  return { dir, file: join(dir, 'meta-review.md') }
}

const write = (file) => {
  const r = spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' })
  return { status: r.status, output: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr }
}

const validate = (file) => spawnSync(process.execPath, [VALIDATE, file], { encoding: 'utf8' })

const bodyLines = (text) => bodyOf(text).split('\n')

test('writes both fields and both body lines from the data files', () => {
  const { file } = makeRun({ dependencies: DEPENDENCIES, gates: GATES })
  const r = write(file)
  assert.equal(r.status, 0, r.stderr)
  const text = readFileSync(file, 'utf8')
  const fm = readFrontMatter(text)
  assert.deepEqual(fm.reviewed.dependencies, DEPENDENCIES)
  assert.deepEqual(fm.reviewed.gates, GATES)
  const lines = bodyLines(text)
  const meta = lines.findIndex((l) => l.startsWith('**Meta-review:**'))
  assert.deepEqual(lines.slice(meta + 1, meta + 5), [
    '',
    `**Dependencies:** review worktree; linked frontend/app-a; skipped frontend/app-b (${SKIPPED_REASON})`,
    '',
    '**Gates:** type check pass, lint pass, tests fail, on abc1234def',
  ])
  assert.deepEqual(r.output.body, [lines[meta + 2], lines[meta + 4]])
})

test('running it again leaves the file unchanged, and new data replaces the lines', () => {
  const { dir, file } = makeRun({ dependencies: DEPENDENCIES, gates: GATES })
  write(file)
  const once = readFileSync(file, 'utf8')
  write(file)
  assert.equal(readFileSync(file, 'utf8'), once)
  writeFileSync(join(dir, 'gates.json'), JSON.stringify([{ gate: 'lint', result: 'pass', commit: 'def5678abc' }]))
  write(file)
  const lines = bodyLines(readFileSync(file, 'utf8'))
  assert.deepEqual(lines.filter((l) => l.startsWith('**Gates:**')), ['**Gates:** lint pass, on def5678abc'])
  assert.equal(lines.filter((l) => l.startsWith('**Dependencies:**')).length, 1)
})

test('with no data files, both fields are null and both lines say not recorded', () => {
  const { file } = makeRun()
  const r = write(file)
  assert.equal(r.status, 0, r.stderr)
  const text = readFileSync(file, 'utf8')
  const fm = readFrontMatter(text)
  assert.equal(fm.reviewed.dependencies, null)
  assert.equal(fm.reviewed.gates, null)
  const lines = bodyLines(text)
  assert.ok(lines.includes('**Dependencies:** not recorded'))
  assert.ok(lines.includes('**Gates:** not recorded'))
})

test('a review in the checkout, and gates with none available', () => {
  const { file } = makeRun({ dependencies: { where: 'checkout' }, gates: null })
  const r = write(file)
  assert.equal(r.status, 0, r.stderr)
  const text = readFileSync(file, 'utf8')
  const fm = readFrontMatter(text)
  assert.deepEqual(fm.reviewed.dependencies, { where: 'checkout', linked: null, skipped: null })
  assert.deepEqual(fm.reviewed.gates, [])
  const lines = bodyLines(text)
  assert.ok(lines.includes('**Dependencies:** reviewed in the checkout'))
  assert.ok(lines.includes('**Gates:** none available'))
})

test('gates on different commits name each commit', () => {
  const { file } = makeRun({
    gates: [
      { gate: 'type check', result: 'pass', commit: 'abc1234def' },
      { gate: 'tests', result: 'fail', commit: 'def5678abc' },
    ],
  })
  write(file)
  assert.ok(bodyLines(readFileSync(file, 'utf8')).includes('**Gates:** type check pass on abc1234def, tests fail on def5678abc'))
})

test('the body lines go after a Reviewed as block in a later round', () => {
  const { file } = makeRun({ dependencies: DEPENDENCIES, gates: GATES })
  const text = readFileSync(file, 'utf8')
  const block = '\n\n**Reviewed as:**\n\n- Synthetic commit: `9f8e7d6c5b`\n- Built from `HEAD`: `abc1234def`\n\n## Decisions\n'
  writeFileSync(file, text.replace(/(\*\*Meta-review:\*\*[^\n]*)\n?/, `$1${block}`))
  write(file)
  const lines = bodyLines(readFileSync(file, 'utf8'))
  const built = lines.findIndex((l) => l.startsWith('- Built from'))
  assert.equal(lines[built + 2].startsWith('**Dependencies:**'), true)
  assert.equal(lines[built + 4].startsWith('**Gates:**'), true)
  assert.equal(lines[built + 6], '## Decisions')
})

test('a data file in the wrong form is an error that names the field and run-files.md', () => {
  const { file } = makeRun({ dependencies: { where: 'somewhere' } })
  const before = readFileSync(file, 'utf8')
  const r = write(file)
  assert.equal(r.status, 1)
  assert.match(r.stderr, /reviewed\.dependencies: .*see run-files\.md, section `meta-review\.md`/)
  assert.equal(readFileSync(file, 'utf8'), before)
  const g = makeRun({ gates: [{ gate: 'lint', result: 'ok', commit: 'abc1234def' }] })
  const rg = write(g.file)
  assert.equal(rg.status, 1)
  assert.match(rg.stderr, /reviewed\.gates: .*"result" must be "pass" or "fail".*run-files\.md/)
})

test('a wrong argument count is a usage error', () => {
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2)
})

test('the schema accepts a run with the fields, with them null, and without them', () => {
  const without = makeRun()
  const r0 = validate(without.file)
  assert.equal(r0.status, 0, r0.stdout + r0.stderr)
  for (const data of [{ dependencies: DEPENDENCIES, gates: GATES }, { dependencies: { where: 'checkout' }, gates: null }, {}]) {
    const { file } = makeRun(data)
    write(file)
    const r = validate(file)
    assert.equal(r.status, 0, JSON.stringify(data) + r.stdout + r.stderr)
  }
})

test('the schema rejects a gate result outside pass and fail', () => {
  const { file } = makeRun({ gates: GATES })
  write(file)
  writeFileSync(file, readFileSync(file, 'utf8').replace('result: "fail"', 'result: "flaky"'))
  const r = validate(file)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /gates\[2\]\.result/)
})
