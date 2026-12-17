import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/score-judges.mjs', import.meta.url))
const RUNS = fileURLToPath(new URL('./fixtures/runs', import.meta.url))
const RUN_ID = 'DEMO-1-add-widget-abc1234def-1'

function run(args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

const emptyDir = () => mkdtemp(join(tmpdir(), 'score-judges-'))

test('rank with an empty root falls back to the seed and the published default', async () => {
  const root = await emptyDir()
  const project = await emptyDir()
  const output = run(['rank', '--root', root, '--project', project])
  assert.equal(output.previousRuns, 0)
  assert.equal(output.settledOutcomeReports, 0)
  assert.equal(output.sources.local, 0)
  assert.equal(output.sources.summary, 0)
  assert.ok(output.sources.seed > 0, 'expected runs from the seed')
  assert.equal(output.defaultSource, 'published')
  assert.deepEqual(output.defaultSet, ['code-review', 'cohesion', 'complexity'])
  assert.ok(output.qualifyingRuns > 0, 'expected qualifying runs from the seed')
  assert.ok(Array.isArray(output.quickSet))
  assert.deepEqual(output.quickSet.slice(0, 3), ['code-review', 'cohesion', 'complexity'])
})

test('rank reads settled local runs and skips pending ones', async () => {
  const project = await emptyDir()
  const output = run(['rank', '--root', RUNS, '--project', project])
  assert.equal(output.previousRuns, 2)
  assert.equal(output.settledOutcomeReports, 1)
  assert.equal(output.sources.local, 1)
  assert.deepEqual(output.notes.skipped.map(s => s.why), ['status pending'])
})

test('summary writes the Runs rows for a settled run and skips a pending one', async () => {
  const project = await emptyDir()
  const out = join(await emptyDir(), 'outcome-summary.md')
  const output = run(['summary', '--root', RUNS, '--project', project, '--out', out])
  assert.equal(output.wrote, out)
  assert.equal(output.runs, 1)
  assert.equal(output.rows, 2)
  assert.equal(output.skipped, 1)

  const text = await readFile(out, 'utf8')
  assert.match(text, /^# Outcome summary\n/)
  assert.ok(
    text.includes(
      `| \`${RUN_ID}\` | 2026-01-15 | \`code-review\` | code | Sonnet 5 | standard | 0.1.0 (fedcba9876, uncommitted changes) | 120,000 | code: 1 major, 1 minor | 1 | 0.500 | 0 | 1 | 0 | 2 / 4 | 3 | 0 |`,
    ),
    text,
  )
  assert.ok(
    text.includes(
      `| \`${RUN_ID}\` | 2026-01-15 | \`cohesion\` | code | Haiku 5 | light | 0.1.0 (fedcba9876, uncommitted changes) | 40,000 | code: 1 major, 1 minor | 2 | 1.500 | 1 | 0 | 0 | 2 / 4 | 4 | 1 |`,
    ),
    text,
  )
  assert.doesNotMatch(text, /DEMO-2/)
})

test('rank reports sole weighted fixes per 100k beside the credited figure', async () => {
  const project = await emptyDir()
  const output = run(['rank', '--root', RUNS, '--project', project, '--default', 'code-review'])
  const byJudge = Object.fromEntries(output.ranked.map(j => [j.judge, j]))
  assert.equal(byJudge.cohesion.soleWeightedFixes, 1, 'C02 is the only cluster only cohesion raised, and weighs 1')
  assert.equal(byJudge.cohesion.soleWeightedPerHundredK, 2.5, '1 over 40,000 tokens')
  assert.equal(byJudge['code-review'].soleWeightedFixes, 0)
  assert.ok(byJudge.cohesion.perHundredK !== undefined, 'the credited figure stays beside it')
})

test('summary merges rows already in the file by run id', async () => {
  const project = await emptyDir()
  const out = join(await emptyDir(), 'outcome-summary.md')
  run(['summary', '--root', RUNS, '--project', project, '--out', out])
  const output = run(['summary', '--root', RUNS, '--project', project, '--out', out])
  assert.equal(output.runs, 1)
  assert.equal(output.rows, 2)
})

test('summary --anonymise numbers runs and keeps only the month', async () => {
  const project = await emptyDir()
  const out = join(await emptyDir(), 'seed.md')
  run(['summary', '--root', RUNS, '--project', project, '--out', out, '--anonymise'])
  const text = await readFile(out, 'utf8')
  assert.match(text, /^# Outcome summary — seed\n/)
  assert.match(text, /\| `run-001` \| 2026-01 \| `code-review` \|/)
  assert.doesNotMatch(text, /DEMO-1|abc1234def/)
})

test('summary carries the meta-review version, and drops its commit details when anonymised', async () => {
  const project = await emptyDir()
  const dir = await emptyDir()
  const out = join(dir, 'outcome-summary.md')
  run(['summary', '--root', RUNS, '--project', project, '--out', out])
  const text = await readFile(out, 'utf8')
  assert.match(text, /\| Tier \| Meta-review \| Tokens \|/)

  const seed = join(dir, 'seed.md')
  run(['summary', '--root', RUNS, '--project', project, '--out', seed, '--anonymise'])
  const anonymised = await readFile(seed, 'utf8')
  assert.match(anonymised, /\| light \| 0\.1\.0 \| 40,000 \|/)
  assert.doesNotMatch(anonymised, /fedcba9876/)
})

test('summary keeps the version of rows already in the file and leaves old rows blank', async () => {
  const project = await emptyDir()
  const out = join(await emptyDir(), 'outcome-summary.md')
  const header = '| Run | Date | Judge | Group | Model | Tier | Tokens | Raised | Fixed | Credited | Sole | Passed | Escaped | Run fixed | Weighted |'
  const old = '| `OLD-1-abc-1` | 2026-01-01 | `cohesion` | code | Haiku 5 | light | 1,000 | none | 0 | 0.000 | 0 | 0 | 0 | 0 / 0 | 0 |'
  await writeFile(out, ['# Outcome summary', '', '## Runs', '', header, '| --- | --- | --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |', old, ''].join('\n'))
  run(['summary', '--root', RUNS, '--project', project, '--out', out])
  const text = await readFile(out, 'utf8')
  assert.ok(text.includes('| `OLD-1-abc-1` | 2026-01-01 | `cohesion` | code | Haiku 5 | light |  | 1,000 |'), text)
  assert.ok(text.includes('standard | 0.1.0 (fedcba9876, uncommitted changes) | 120,000'), text)
})

test('rank still reads an older run with a judge-scoring Support row, and a run with none', async () => {
  const root = await emptyDir()
  const project = await emptyDir()
  const folder = join(root, 'meta-review-DEMO-1-add-widget-abc1234def-1')
  await cp(join(RUNS, 'meta-review-DEMO-1-add-widget-abc1234def-1'), folder, { recursive: true })

  const without = run(['rank', '--root', root, '--project', project])
  assert.deepEqual(without.notes.unmatchedSupport, [], 'a run with no Support row has no unmatched support')

  const outcome = join(folder, 'outcome.md')
  const text = await readFile(outcome, 'utf8')
  const support = '## Support\n\n| Serves | Agent | Tokens |\n| ------ | ----- | -----: |\n| — | judge scoring | 100,000 |\n\n## Per cluster'
  await writeFile(outcome, text.replace('## Per cluster', support))

  const withRow = run(['rank', '--root', root, '--project', project])
  assert.equal(withRow.settledOutcomeReports, 1)
  assert.equal(withRow.notes.unmatchedSupport.length, 1)
  assert.equal(withRow.notes.unmatchedSupport[0].recorded, '100,000')
  assert.equal(
    JSON.stringify(withRow.ranked),
    JSON.stringify(without.ranked),
    'a Support row serving no judge adds no tokens to any judge',
  )
})

test('rank lists a panel, search or recorder Support row in notes.runSupport and adds its tokens to no judge', async () => {
  const root = await emptyDir()
  const project = await emptyDir()
  const folder = join(root, 'meta-review-DEMO-1-add-widget-abc1234def-1')
  await cp(join(RUNS, 'meta-review-DEMO-1-add-widget-abc1234def-1'), folder, { recursive: true })
  const without = run(['rank', '--root', root, '--project', project])
  assert.deepEqual(without.notes.runSupport, [], 'an older run with no such row has none')

  const outcome = join(folder, 'outcome.md')
  const text = await readFile(outcome, 'utf8')
  const rows = ['panel', 'search', 'recorder (triage)', 'recorder (triage)'].map((a, i) => `| — | ${a} | ${(i + 1) * 10},000 |`).join('\n')
  const support = `## Support\n\n| Serves | Agent | Tokens |\n| ------ | ----- | -----: |\n${rows}\n\n## Per cluster`
  await writeFile(outcome, text.replace('## Per cluster', support))

  const withRows = run(['rank', '--root', root, '--project', project])
  assert.deepEqual(withRows.notes.runSupport.map((r) => r.tokens), [10000, 20000, 30000, 40000])
  assert.deepEqual(withRows.notes.unmatchedSupport, [])
  assert.equal(JSON.stringify(withRows.ranked), JSON.stringify(without.ranked), 'run-level support adds no tokens to a judge')
})
