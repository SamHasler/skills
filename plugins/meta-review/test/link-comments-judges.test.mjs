import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/link-comments.mjs', import.meta.url))
const { pipesOf } = await import(pathToFileURL(SCRIPT).href)

const ROUND_1 = 'meta-review-DEMO-4-judges-aaaa111bbb-1'
const ROUND_2 = 'meta-review-DEMO-4-judges-cccc222ddd-2'

const AGGREGATE_1 = `# Aggregate by priority

## Issues

<a id="C01"></a>

### C01 — one judge, with a fragment

- Where: \`src/a.ts:1\`
- [J2](J2-review-commit-message.md#wording)

Prose that mentions [J1](J1-commit-message.md#elsewhere) does not count.

<a id="C02"></a>

### C02 — several judges, with markers

- [J2](J2-review-commit-message.md#wording)★ [J1](J1-commit-message.md) [J3](J3-code-review.md#late)~

<a id="C03"></a>

### C03 — no judge lines

Only prose here.

<a id="C04"></a>

### C04 — nothing anywhere

Only prose here.
`

const COVERAGE = `
| | C | File:line | [J1 \`commit-message\`](J1-commit-message.md) | [J2 \`review-commit-message\`](J2-review-commit-message.md) | [J3 \`code-review\`](J3-code-review.md) |
| --- | --- | --- | :-: | :-: | :-: |
| _Code_ | | | | | |
| a thing | C03 | \`src/a.ts:2\` | · | ★ | ✓ |
| other | C05 | — | · | · | · |
`

const TABLE = `| Comment | Disposition | Reason |
| ------- | ----------- | ------ |
| [C01](aggregate-by-priority.md#C01) | fixed | A. |
| [C02](aggregate-by-priority.md#C02) | passed | B \`x|y\`. |
| [C03](aggregate-by-priority.md#C03) | passed | C. |
| [C04](aggregate-by-priority.md#C04) | passed | D. |
| [round 1's C02](../${ROUND_1}/aggregate-by-priority.md#C02) | passed | E. |
| — | continue past the cap | F. |
`

function run(args, status = 0) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  assert.equal(result.status, status, result.stderr + result.stdout)
  return result.stdout
}
const report = stdout => JSON.parse(stdout.slice(stdout.indexOf('{\n')))
const read = (...p) => readFileSync(join(...p), 'utf8')

// Round 2's folder holds the triage.md; round 1's holds the aggregate and judge files the table cites.
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'link-judges-'))
  const one = join(root, ROUND_1)
  const two = join(root, ROUND_2)
  mkdirSync(one)
  mkdirSync(two)
  writeFileSync(join(two, 'aggregate-by-priority.md'), AGGREGATE_1)
  writeFileSync(join(two, 'meta-review.md'), COVERAGE)
  writeFileSync(join(two, 'J1-commit-message.md'), '# J1\n')
  writeFileSync(join(two, 'J2-review-commit-message.md'), '---\nname: "review-commit-message"\n---\n# J2\n')
  writeFileSync(join(two, 'J3-code-review.md'), '---\nname: "cr"\n---\n# J3\n')
  writeFileSync(join(one, 'aggregate-by-priority.md'), '# Aggregate\n\n<a id="C02"></a>\n\n### C02 — x\n\n- [J1](J1-commit-message.md#early)★ [J4](J4-complexity.md)\n')
  writeFileSync(join(one, 'J1-commit-message.md'), '# J1\n')
  writeFileSync(join(one, 'J4-complexity.md'), '# J4\n')
  writeFileSync(
    join(one, 'triage.md'),
    `---\nschema: "meta-review-triage/1"\n---\n\n# Triage\n\n**Next round:** [\`${ROUND_2}\`](../${ROUND_2}/triage.md)\n\n## Comments\n\nx\n`,
  )
  writeFileSync(
    join(two, 'triage.md'),
    `---\nschema: "meta-review-triage/1"\n---\n\n# Triage\n\n## Rounds\n\n🔁 Round 1 of 5 — x\n\n- Result: 1 comment — [triage.md](../${ROUND_1}/triage.md)\n\n🔁 Round 2 of 5 — x\n\n- Result: 4 comments — [triage.md](triage.md)\n\n## Comments\n\n${TABLE}`,
  )
  return join(root, ROUND_2)
}

// The Judge cell (second) of the table row containing `needle`.
function judgeCell(text, needle) {
  const row = text.split('\n').find(l => l.startsWith('|') && l.includes(needle))
  const pipes = pipesOf(row)
  return row.slice(pipes[1] + 1, pipes[2]).trim()
}

test('a single judge links to its file with the aggregate fragment and is named from the file name', async () => {
  const dir = await setup()
  run(['links', dir])
  const text = read(dir, 'triage.md')
  assert.equal(judgeCell(text, '#C01)'), '[J2 review-commit-message](J2-review-commit-message.md#wording)')
  assert.ok(text.includes('| Comment | Judge | Disposition | Reason |'), text)
  assert.ok(text.includes('| ------- | --- | ----------- | ------ |'), text)
})

test('several judges keep the aggregate order and markers, and a front matter name wins', async () => {
  const dir = await setup()
  run(['links', dir])
  assert.equal(
    judgeCell(read(dir, 'triage.md'), '(aggregate-by-priority.md#C02)'),
    '[J2 review-commit-message](J2-review-commit-message.md#wording)★<br>[J1 commit-message](J1-commit-message.md)<br>[J3 cr](J3-code-review.md#late)~',
  )
})

test('a row citing an earlier round takes that round’s judges, with the folder prefix', async () => {
  const dir = await setup()
  run(['links', dir])
  assert.equal(
    judgeCell(read(dir, 'triage.md'), "round 1's C02"),
    `[J1 commit-message](../${ROUND_1}/J1-commit-message.md#early)★<br>[J4 complexity](../${ROUND_1}/J4-complexity.md)`,
  )
})

test('the coverage table fills a comment whose entry has no judge lines, without a fragment', async () => {
  const dir = await setup()
  const out = report(run(['links', dir, '--check'], 1))
  assert.equal(out.files['triage.md'].judges.fromCoverage, 1)
  run(['links', dir])
  assert.equal(
    judgeCell(read(dir, 'triage.md'), '#C03)'),
    '[J2 review-commit-message](J2-review-commit-message.md)★<br>[J3 cr](J3-code-review.md)✓',
  )
})

test('a comment no source covers stays empty and is reported; --check fails on it', async () => {
  const dir = await setup()
  const judges = report(run(['links', dir])).files['triage.md'].judges
  assert.deepEqual(judges.empty.map(e => e.comment), ['C04'])
  assert.equal(judgeCell(read(dir, 'triage.md'), '#C04)'), '')
  assert.equal(judges.fromLinks, 3)
  const again = report(run(['links', dir, '--check'], 1)).files['triage.md'].judges
  assert.deepEqual(again.wouldChange, [])
  assert.deepEqual(again.empty.map(e => e.comment), ['C04'])
})

test('a second run changes nothing, and the rest of each row is as it was', async () => {
  const dir = await setup()
  run(['links', dir])
  const once = read(dir, 'triage.md')
  const out = report(run(['links', dir]))
  assert.equal(read(dir, 'triage.md'), once)
  assert.equal(out.files['triage.md'].judges.written, 0)
  const row = once.split('\n').find(l => l.includes('B `x|y`.'))
  assert.ok(row.endsWith('| passed | B `x|y`. |'), row)
  const dash = once.split('\n').find(l => l.startsWith('| —'))
  assert.equal(dash, '| — | | continue past the cap | F. |')
})

test('--check fails on a missing column and writes nothing; --dry-run prints the changed rows', async () => {
  const dir = await setup()
  const before = read(dir, 'triage.md')
  const check = report(run(['links', dir, '--check'], 1)).files['triage.md'].judges
  assert.equal(check.columnAdded, true)
  assert.ok(check.wouldChange.length > 0)
  assert.equal(read(dir, 'triage.md'), before)
  const stdout = run(['links', dir, '--dry-run'])
  assert.match(stdout, /judges\n {2}- \| Comment \| Disposition \| Reason \|\n {2}\+ \| Comment \| Judge \| Disposition \| Reason \|/)
  assert.equal(read(dir, 'triage.md'), before)
})

test('a wrong existing cell is corrected, and --check reports it', async () => {
  const dir = await setup()
  run(['links', dir])
  const good = read(dir, 'triage.md')
  const bad = good.replace('[J2 review-commit-message](J2-review-commit-message.md#wording) |', '[J9 wrong](J9-wrong.md) |')
  assert.notEqual(bad, good)
  writeFileSync(join(dir, 'triage.md'), bad)
  assert.equal(report(run(['links', dir, '--check'], 1)).files['triage.md'].judges.wouldChange.length, 1)
  run(['links', dir])
  assert.equal(read(dir, 'triage.md'), good)
})
