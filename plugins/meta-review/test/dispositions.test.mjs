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
    'separate work (NP-1234)': 'separate',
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
| C04 | | separate work (NP-1) | E. |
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
