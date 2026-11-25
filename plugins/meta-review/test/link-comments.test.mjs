import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/link-comments.mjs', import.meta.url))
const FIXTURES = fileURLToPath(new URL('./fixtures/links', import.meta.url))
const ROUND_1 = 'meta-review-DEMO-3-links-aaaa111bbb-1'
const ROUND_2 = 'meta-review-DEMO-3-links-cccc222ddd-2'
const AGG_1 = `../${ROUND_1}/aggregate-by-priority.md`

function run(args, status = 0) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  assert.equal(result.status, status, result.stderr + result.stdout)
  return result.stdout
}
const report = stdout => JSON.parse(stdout.slice(stdout.indexOf('{\n')))

async function copy() {
  const root = await mkdtemp(join(tmpdir(), 'link-comments-'))
  cpSync(FIXTURES, root, { recursive: true })
  return root
}
const read = (...p) => readFileSync(join(...p), 'utf8')

test('anchors adds an anchor above each comment heading that lacks one, once', async () => {
  const root = await copy()
  const agg = join(root, ROUND_2, 'aggregate-by-priority.md')
  assert.deepEqual(report(run(['anchors', agg, '--check'], 1)).missing.map(m => m.c), ['C02'])
  run(['anchors', agg])
  assert.match(read(agg), /<a id="C01"><\/a>\n\n### 🙋‍♂️ C01 — First again\n\n<a id="C02"><\/a>\n\n### 🙋‍♂️ C02 — Second again\n\n<a id="C03"><\/a>\n/)
  const once = read(agg)
  run(['anchors', agg])
  assert.equal(read(agg), once)
  run(['anchors', agg, '--check'])
})

test('links links plain and cross-round numbers, and copied round blocks into their own round', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  const out = report(run(['links', dir]))
  assert.deepEqual(out.rounds, { 1: ROUND_1, 2: ROUND_2 })
  const text = read(dir, 'triage.md')
  assert.ok(text.includes(`- Next: fix [C01](${AGG_1}#C01), pass [C04](${AGG_1}#C04)`), text)
  assert.ok(text.includes(`- Why: the fix for [round 1's C01](${AGG_1}#C01)`), text)
  assert.ok(text.includes(`| [C01](aggregate-by-priority.md#C01)           | | fixed`), text)
  assert.ok(text.includes(`Same as [Round 1's C04](${AGG_1}#C04), and see \`C01\` in code and "C01" in quotes.`), text)
  assert.ok(text.includes('| [C03](aggregate-by-priority.md#C03)           | | passed'), text)
  assert.equal(read(dir, 'remedies.md').includes('An entry for [C01](aggregate-by-priority.md#C01).'), true)
})

test('links leaves headings, quotations, code blocks and front matter alone', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  run(['links', dir])
  const text = read(dir, 'triage.md')
  assert.ok(text.includes('# Triage — DEMO-3 — links — cccc222ddd C01\n'))
  assert.ok(text.includes('> C01 in a quotation stays as it is.'))
  assert.ok(text.includes('```text\nC01 in a code block stays as it is.\n```'))
  assert.ok(text.startsWith('---\nschema: "meta-review-triage/1"\n'))
  assert.ok(text.includes('Raised again; [C01](aggregate-by-priority.md#C01) covers it.'), 'an existing link is kept as it is')
})

test('links leaves a number plain and reports it when its anchor or round is missing', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  const out = report(run(['links', dir]))
  assert.deepEqual(
    out.files['triage.md'].unlinked.map(u => u.ref),
    ['C02', "round 1's C09", "round 7's C01"],
  )
  assert.match(out.files['triage.md'].unlinked[0].why, /no anchor C02/)
  const text = read(dir, 'triage.md')
  assert.ok(text.includes("| C02           | | passed      | —      | Anchor missing; round 1's C09 has none either; round 7's C01 too."))
})

test('--check reports unlinked numbers and links to missing anchors, and exits 1', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  const before = read(dir, 'triage.md')
  const out = report(run(['links', dir, '--check'], 1))
  assert.equal(read(dir, 'triage.md'), before)
  const refs = out.files['triage.md'].unlinked.map(u => u.ref)
  for (const r of ['C01', 'C03', "round 1's C01", "Round 1's C04", 'C02', "round 1's C09"]) assert.ok(refs.includes(r), r)

  appendFileSync(join(dir, 'remedies.md'), '\nSee [C07](aggregate-by-priority.md#C07).\n')
  const broken = report(run(['links', dir, '--check', '--only', 'remedies.md'], 1))
  assert.deepEqual(broken.files['remedies.md'].brokenLinks.map(b => b.link), ['[C07](aggregate-by-priority.md#C07)'])
})

test('--dry-run prints the changes and writes nothing; --only limits the files', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  const triage = read(dir, 'triage.md')
  const remedies = read(dir, 'remedies.md')
  const stdout = run(['links', dir, '--dry-run'])
  assert.match(stdout, /\+ \| L01 \| 1 {5}\| \[C01\]\(aggregate-by-priority\.md#C01\) fixed/)
  assert.equal(read(dir, 'triage.md'), triage)
  assert.equal(read(dir, 'remedies.md'), remedies)

  run(['links', dir, '--only', 'remedies.md'])
  assert.equal(read(dir, 'triage.md'), triage)
  assert.notEqual(read(dir, 'remedies.md'), remedies)
})

test('a number linked after its anchor is added', async () => {
  const root = await copy()
  const dir = join(root, ROUND_2)
  run(['anchors', join(dir, 'aggregate-by-priority.md')])
  run(['links', dir])
  assert.ok(read(dir, 'triage.md').includes('| [C02](aggregate-by-priority.md#C02)           | | passed'))
})

test('a file holding only its own round block resolves an earlier round through Previous round lines', async () => {
  const root = await mkdtemp(join(tmpdir(), 'link-comments-prev-'))
  const names = [1, 2, 3].map(n => `meta-review-DEMO-4-prev-${String(n).repeat(10)}-${n}`)
  for (const name of names) mkdirSync(join(root, name))
  writeFileSync(join(root, names[0], 'aggregate-by-priority.md'), '# Aggregate\n\n<a id="C01"></a>\n\n### C01 — First\n')
  writeFileSync(join(root, names[0], 'triage.md'), `---\nschema: "meta-review-triage/1"\nround: 1\n---\n\n# Triage\n\n- **Previous round:** none\n- **Next round:** [\`${names[1]}\`](../${names[1]}/triage.md)\n`)
  writeFileSync(join(root, names[1], 'triage.md'), `---\nschema: "meta-review-triage/1"\nround: 2\n---\n\n# Triage\n\n- **Previous round:** [\`${names[0]}\`](../${names[0]}/triage.md)\n- **Next round:** [\`${names[2]}\`](../${names[2]}/triage.md)\n`)
  writeFileSync(join(root, names[2], 'aggregate-by-priority.md'), '# Aggregate\n\n<a id="C01"></a>\n\n### C01 — Third\n')
  writeFileSync(
    join(root, names[2], 'triage.md'),
    `---\nschema: "meta-review-triage/1"\nround: 3\n---\n\n# Triage\n\n- **Previous round:** [\`${names[1]}\`](../${names[1]}/triage.md)\n- **Next round:** none\n\n## Rounds\n\n🔁 Round 3 of 5 — DEMO-4 — x\n\n- Result: 1 comment — [triage.md](triage.md)\n\n## Comments\n\n| Comment | Disposition | Reason |\n| ------- | ----------- | ------ |\n| C01 | passed | Same as round 1's C01. |\n`,
  )
  const dir = join(root, names[2])
  const out = report(run(['links', dir]))
  assert.deepEqual(out.rounds, { 1: names[0], 2: names[1], 3: names[2] })
  assert.deepEqual(out.files['triage.md'].unlinked, [])
  const text = read(dir, 'triage.md')
  assert.ok(text.includes(`[round 1's C01](../${names[0]}/aggregate-by-priority.md#C01)`), text)
  assert.ok(text.includes('| [C01](aggregate-by-priority.md#C01)'), text)
})
