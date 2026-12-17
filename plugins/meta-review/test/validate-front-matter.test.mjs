import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { bodyOf } from '../skills/meta-review/scripts/front-matter.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/validate-front-matter.mjs', import.meta.url))
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const DEMO_1 = 'meta-review-DEMO-1-add-widget-abc1234def-1'

const run = args => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}

const copyDemo = () => {
  const root = mkdtempSync(join(tmpdir(), 'validate-front-matter-'))
  cpSync(join(RUNS, DEMO_1), join(root, DEMO_1), { recursive: true })
  return join(root, DEMO_1)
}

test('a valid file is reported valid and exits 0', () => {
  const r = run([join(RUNS, DEMO_1, 'triage.md')])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /triage\.md: valid/)
  assert.match(r.stdout, /1 valid, 0 invalid, 0 skipped/)
})

test('an invalid file is reported with its reason and exits 1', () => {
  const dir = copyDemo()
  const file = join(dir, 'triage.md')
  writeFileSync(file, readFileSync(file, 'utf8').replace('round: 1\n', 'round: "one"\nextra: 1\n'))
  const r = run([file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /triage\.md: invalid: .*\$\.round: expected integer or null, got string/)
  assert.match(r.stdout, /unexpected extra/)
})

test('a run file with no front matter is invalid and exits 1', () => {
  const dir = copyDemo()
  const file = join(dir, 'outcome.md')
  writeFileSync(file, bodyOf(readFileSync(file, 'utf8')))
  const r = run([file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /outcome\.md: invalid: no front matter/)
})

test('a schema value that belongs to another kind of file is invalid', () => {
  const dir = copyDemo()
  const file = join(dir, 'triage.md')
  writeFileSync(file, readFileSync(file, 'utf8').replace('meta-review-triage/1', 'meta-review-remedies/1'))
  const r = run([file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /does not belong to triage\.md/)
})

test('an unknown schema value is invalid', () => {
  const dir = copyDemo()
  const file = join(dir, 'triage.md')
  writeFileSync(file, readFileSync(file, 'utf8').replace('meta-review-triage/1', 'meta-review-triage/9'))
  const r = run([file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /unknown schema "meta-review-triage\/9"/)
})

test('a front matter block that cannot be parsed is invalid', () => {
  const dir = copyDemo()
  const file = join(dir, 'triage.md')
  writeFileSync(file, '---\nschema: "meta-review-triage/1\n---\n\n# Triage\n')
  const r = run([file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /front matter cannot be read/)
})

test('a run folder checks its run files and skips the rest', () => {
  const r = run(['--json', join(RUNS, DEMO_1)])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const { results, summary } = JSON.parse(r.stdout)
  const status = Object.fromEntries(results.map(x => [x.file.split(/[\\/]/).pop(), x.status]))
  assert.deepEqual(status, {
    'J1-code-review.md': 'valid',
    'J2-cohesion.md': 'valid',
    'aggregate-by-priority.md': 'skipped',
    'meta-review.md': 'valid',
    'outcome.md': 'valid',
    'remedies.md': 'valid',
    'triage.md': 'valid',
  })
  assert.deepEqual(summary, { valid: 6, invalid: 0, skipped: 1 })
})

test('a file with no schema is skipped, not invalid', () => {
  const r = run([join(RUNS, DEMO_1, 'aggregate-by-priority.md')])
  assert.equal(r.status, 0)
  assert.match(r.stdout, /aggregate-by-priority\.md: skipped/)
  assert.match(r.stdout, /0 valid, 0 invalid, 1 skipped/)
})

test('several inputs exit 1 when any file is invalid, and --json lists each result', () => {
  const dir = copyDemo()
  const file = join(dir, 'remedies.md')
  writeFileSync(file, bodyOf(readFileSync(file, 'utf8')))
  const r = run(['--json', join(RUNS, DEMO_1, 'triage.md'), file])
  assert.equal(r.status, 1)
  const { results, summary } = JSON.parse(r.stdout)
  assert.deepEqual(results.map(x => x.status), ['valid', 'invalid'])
  assert.equal(results[1].schema, null)
  assert.match(results[1].errors[0], /no front matter/)
  assert.deepEqual(summary, { valid: 1, invalid: 1, skipped: 0 })
})

test('a usage error exits 2', () => {
  for (const args of [[], ['--json'], ['--bogus', join(RUNS, DEMO_1)], [join(RUNS, 'no-such-folder')]]) {
    const r = run(args)
    assert.equal(r.status, 2, args.join(' '))
    assert.match(r.stderr, /usage: validate-front-matter\.mjs/)
  }
})

const PANEL_CHANGE = `panel_changes:
  - judge: "complexity"
    position: "later-code"
    change: "dropped"
    rule: "rule-a"
    figure: "0.31"
    threshold: "0.48"
    runs: 32
  - judge: "cohesion"
    position: "later-code"
    change: "added"
    rule: "exploration"
    figure: "4"
    threshold: "5"
    runs: 20
`

test('panel_changes is optional, so a run made before the field existed stays valid', () => {
  const r = run([join(RUNS, DEMO_1, 'meta-review.md')])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.doesNotMatch(readFileSync(join(RUNS, DEMO_1, 'meta-review.md'), 'utf8'), /panel_changes/)
})

test('panel_changes accepts a list of changes, and an empty list', () => {
  const dir = copyDemo()
  const file = join(dir, 'meta-review.md')
  const text = readFileSync(file, 'utf8')
  writeFileSync(file, text.replace('panel: "custom"\n', `panel: "custom"\n${PANEL_CHANGE}`))
  assert.equal(run([file]).status, 0)
  writeFileSync(file, text.replace('panel: "custom"\n', 'panel: "custom"\npanel_changes: []\n'))
  assert.equal(run([file]).status, 0)
})

test('panel_changes rejects an unknown rule, a missing field and free text', () => {
  const dir = copyDemo()
  const file = join(dir, 'meta-review.md')
  const text = readFileSync(file, 'utf8')
  const bad = edit => {
    writeFileSync(file, text.replace('panel: "custom"\n', `panel: "custom"\n${edit(PANEL_CHANGE)}`))
    return run([file])
  }
  let r = bad(p => p.replace('"rule-a"', '"rule A"'))
  assert.equal(r.status, 1)
  assert.match(r.stdout, /panel_changes\[0\]\.rule/)
  r = bad(p => p.replace('    threshold: "0.48"\n', ''))
  assert.equal(r.status, 1)
  assert.match(r.stdout, /threshold/)
  r = bad(p => p.replace('position: "later-code"', 'position: "later code rounds"'))
  assert.equal(r.status, 1)
  assert.match(r.stdout, /panel_changes\[0\]\.position/)
})
