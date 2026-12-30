import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { classifyDisposition, readDispositions } from '../skills/meta-review/scripts/dispositions.mjs'

const SCRIPTS = fileURLToPath(new URL('../skills/meta-review/scripts/', import.meta.url))
const LINKS = join(SCRIPTS, 'link-comments.mjs')
const VALIDATE = join(SCRIPTS, 'validate-front-matter.mjs')
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const DEMO_1 = 'meta-review-DEMO-1-add-widget-abc1234def-1'
const FOLDER = 'meta-review-DEMO-5-dispositions-aaaa111bbb-1'

const node = (script, args) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}
const report = stdout => JSON.parse(stdout.slice(stdout.indexOf('{\n')))

// --- classifyDisposition and readDispositions ---

test('classifyDisposition accepts the five values, separate work with a reason and passed in round N', () => {
  const cases = {
    fixed: 'fixed',
    Fixed: 'fixed',
    'partly fixed': 'partly_fixed',
    'separate work': 'separate',
    'separate work (PROJ-1234)': 'separate',
    passed: 'passed',
    'passed in round 2': 'passed',
    'for the user': 'for_user',
  }
  for (const [cell, key] of Object.entries(cases)) assert.equal(classifyDisposition(cell), key, cell)
})

test('classifyDisposition rejects praise and near misses', () => {
  for (const cell of ['praise', '', 'fixed in round 2', 'passed in round', 'separate', 'partly', 'for user', 'continue past the cap']) {
    assert.equal(classifyDisposition(cell), null, JSON.stringify(cell))
  }
})

const TABLE = `---
schema: "meta-review-triage/1"
---

# Triage

## Comments

| Comment | Judge | Disposition | Reason |
| ------- | ----- | ----------- | ------ |
| [C01](aggregate-by-priority.md#C01) | [J1 x](J1-x.md) | fixed | A \\| pipe and \`x|y\`. |
| C02 | | passed | B. |
| C03 | | praise | C. |
| C02 | | fixed | Later row wins. |
| — | | continue past the cap | D. |
| C04 | | separate work (PROJ-1) | E. |
`

test('readDispositions finds the column by name, takes each comment’s latest row and lists the values not allowed', () => {
  const r = readDispositions(TABLE)
  assert.deepEqual(r.counts, { fixed: 2, partly_fixed: 0, separate: 1, passed: 0, for_user: 0 })
  assert.deepEqual(r.bad, [{ line: 13, comment: 'C03', value: 'praise' }])
  assert.deepEqual(
    r.latest.map(x => [x.comment, x.key]),
    [['C01', 'fixed'], ['C02', 'fixed'], ['C03', null], ['C04', 'separate']],
  )
  assert.equal(TABLE.split('\n')[12].includes('praise'), true, 'the reported line is the row’s line in the file')
})

test('readDispositions reads a table with no Judge column, and returns null with no Disposition column', () => {
  assert.equal(readDispositions('| Comment | Disposition |\n| --- | --- |\n| C01 | fixed |\n').counts.fixed, 1)
  assert.equal(readDispositions('| Comment | Status |\n| --- | --- |\n| C01 | fixed |\n'), null)
  assert.equal(readDispositions('# No table\n'), null)
})

// --- link-comments.mjs links ---

const AGGREGATE = `# Aggregate

<a id="C01"></a>

### C01 — one

- [J1](J1-x.md)

<a id="C02"></a>

### C02 — two

- [J1](J1-x.md)
`

function runFolder(dispositions) {
  const root = mkdtempSync(join(tmpdir(), 'dispositions-'))
  const dir = join(root, FOLDER)
  mkdirSync(dir)
  writeFileSync(join(dir, 'aggregate-by-priority.md'), AGGREGATE)
  writeFileSync(join(dir, 'J1-x.md'), '# J1\n')
  const rows = dispositions.map((d, i) => `| C0${i + 1} | ${d} | Because. |`).join('\n')
  writeFileSync(join(dir, 'triage.md'), `# Triage\n\n## Comments\n\n| Comment | Disposition | Reason |\n| --- | --- | --- |\n${rows}\n`)
  return dir
}

test('links --check fails on a disposition outside the allowed values, reports it, and never rewrites the cell', () => {
  const dir = runFolder(['fixed', 'praise'])
  assert.equal(node(LINKS, ['links', dir]).status, 0, 'writing does not fail on a bad cell')
  const before = readFileSync(join(dir, 'triage.md'), 'utf8')
  const r = node(LINKS, ['links', dir, '--check'])
  assert.equal(r.status, 1, r.stdout + r.stderr)
  const { badDispositions } = report(r.stdout).files['triage.md']
  assert.equal(badDispositions.length, 1)
  assert.equal(badDispositions[0].comment, 'C02')
  assert.equal(badDispositions[0].value, 'praise')
  assert.ok(before.split('\n')[badDispositions[0].line - 1].includes('praise'))
  assert.equal(readFileSync(join(dir, 'triage.md'), 'utf8'), before)
})

test('links --check passes when every disposition is allowed', () => {
  const dir = runFolder(['fixed', 'passed in round 2'])
  node(LINKS, ['links', dir])
  const r = node(LINKS, ['links', dir, '--check'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.deepEqual(report(r.stdout).files['triage.md'].badDispositions, [])
})

// --- validate-front-matter.mjs ---

function copyDemo() {
  const root = mkdtempSync(join(tmpdir(), 'dispositions-validate-'))
  cpSync(join(RUNS, DEMO_1), join(root, DEMO_1), { recursive: true })
  return join(root, DEMO_1, 'triage.md')
}
const edit = (file, from, to) => {
  const text = readFileSync(file, 'utf8')
  assert.ok(text.includes(from), from)
  writeFileSync(file, text.replace(from, to))
}

test('validate-front-matter accepts the demo triage.md, whose counts match its table', () => {
  assert.equal(node(VALIDATE, [copyDemo()]).status, 0)
})

test('a disposition outside the allowed values makes the file invalid, naming the line, comment and value', () => {
  const file = copyDemo()
  edit(file, '| passed      |', '| praise      |')
  const r = node(VALIDATE, [file])
  assert.equal(r.status, 1, r.stdout)
  assert.match(r.stdout, /triage\.md: invalid: line \d+: comment C03 has disposition "praise", which is not one of fixed, partly fixed/)
  assert.match(r.stdout, /dispositions\.passed is 1 but the Comments table counts 0/)
})

test('a count that differs from the table is an error naming the key and both numbers', () => {
  const file = copyDemo()
  edit(file, '  fixed: 2\n', '  fixed: 3\n')
  const r = node(VALIDATE, [file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /dispositions\.fixed is 3 but the Comments table counts 2/)
})

test('null counts are not compared, but a bad value is still an error', () => {
  const file = copyDemo()
  edit(
    file,
    '  fixed: 2\n  partly_fixed: 0\n  separate: 0\n  passed: 1\n  for_user: 0\n',
    '  fixed: null\n  partly_fixed: null\n  separate: null\n  passed: null\n  for_user: null\n',
  )
  assert.equal(node(VALIDATE, [file]).status, 0)
  edit(file, '| passed      |', '| praise      |')
  const r = node(VALIDATE, [file])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /comment C03 has disposition "praise"/)
  assert.doesNotMatch(r.stdout, /counts/)
})

test('the Disposition column is found by name when a Judge column sits before it', () => {
  const file = copyDemo()
  const text = readFileSync(file, 'utf8')
    .replace('| Comment                             | Disposition |', '| Comment                             | Judge | Disposition |')
    .replace('| ----------------------------------- | ----------- |', '| ----------------------------------- | ----- | ----------- |')
    .replace(/(\| \[C0\d\]\([^)]*\)) \|/g, '$1 | [J1 x](J1-x.md) |')
  writeFileSync(file, text)
  assert.equal(node(VALIDATE, [file]).status, 0)
  writeFileSync(file, text.replace('| passed      |', '| praise      |'))
  assert.equal(node(VALIDATE, [file]).status, 1)
})

test('a triage.md with no Disposition column skips the body check', () => {
  const file = copyDemo()
  edit(file, '| Disposition |', '| Status      |')
  edit(file, '| passed      |', '| praise      |')
  assert.equal(node(VALIDATE, [file]).status, 0)
})
