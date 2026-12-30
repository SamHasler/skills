import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { bodyOf, readFrontMatter } from '../skills/meta-review/scripts/front-matter.mjs'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/write-front-matter.mjs', import.meta.url))
const VALIDATE = fileURLToPath(new URL('../skills/meta-review/scripts/validate-front-matter.mjs', import.meta.url))
const CHECK = fileURLToPath(new URL('../skills/meta-review/scripts/check-aggregate.mjs', import.meta.url))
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

const git = (repo, ...args) => {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' })
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

// A repository with a base commit (the fixed point) and the reviewed commit on top: two files
// changed, 3 insertions, 1 deletion.
function makeRepo() {
  const repo = mkdtempSync(join(tmpdir(), 'write-front-matter-repo-'))
  git(repo, 'init', '-q')
  git(repo, 'config', 'user.name', 'Test Author')
  git(repo, 'config', 'user.email', 'author@example.com')
  git(repo, 'config', 'core.autocrlf', 'false')
  writeFileSync(join(repo, 'a.ts'), 'one\ntwo\n')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'Add a')
  const base = git(repo, 'rev-parse', 'HEAD')
  writeFileSync(join(repo, 'a.ts'), 'one\nTWO\nthree\n')
  writeFileSync(join(repo, 'b.ts'), 'b\n')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'Add widget')
  return { repo, base, pinned: git(repo, 'rev-parse', 'HEAD') }
}

const REPO = makeRepo()
const FIRST_ROUND = ['--repo', REPO.repo, '--sha', REPO.pinned, '--fixed-point', REPO.base]

// A copy of the DEMO-1 run folder, whose meta-review.md has front matter, a title, and the Synthesis
// model, Mode and Meta-review lines, and whose aggregate has three comments, with the data files given
// written beside it.
function makeRun({ dependencies, gates, name = DEMO_1 } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'write-front-matter-'))
  const dir = join(root, name)
  cpSync(join(RUNS, DEMO_1), dir, { recursive: true })
  if (dependencies !== undefined) writeFileSync(join(dir, 'dependencies.json'), JSON.stringify(dependencies))
  if (gates !== undefined) writeFileSync(join(dir, 'gates.json'), JSON.stringify(gates))
  return { dir, file: join(dir, 'meta-review.md'), aggregate: join(dir, 'aggregate-by-priority.md') }
}

const write = (target, args = FIRST_ROUND) => {
  const r = spawnSync(process.execPath, [SCRIPT, target, ...args], { encoding: 'utf8' })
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

test('running it again leaves both files unchanged, and new data replaces the lines', () => {
  const { dir, file, aggregate } = makeRun({ dependencies: DEPENDENCIES, gates: GATES })
  write(file)
  const once = readFileSync(file, 'utf8')
  const aggregateOnce = readFileSync(aggregate, 'utf8')
  write(file)
  assert.equal(readFileSync(file, 'utf8'), once)
  assert.equal(readFileSync(aggregate, 'utf8'), aggregateOnce)
  writeFileSync(join(dir, 'gates.json'), JSON.stringify([{ gate: 'lint', result: 'pass', commit: 'def5678abc' }]))
  write(file)
  const lines = bodyLines(readFileSync(file, 'utf8'))
  assert.deepEqual(lines.filter((l) => l.startsWith('**Gates:**')), ['**Gates:** lint pass, on def5678abc'])
  assert.equal(lines.filter((l) => l.startsWith('**Dependencies:**')).length, 1)
  assert.deepEqual(readFrontMatter(readFileSync(aggregate, 'utf8')).reviewed.gates, [{ gate: 'lint', result: 'pass', commit: 'def5678abc' }])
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
  assert.equal(spawnSync(process.execPath, [SCRIPT, RUNS, '--sha'], { encoding: 'utf8' }).status, 2)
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

// ---- the aggregate ----

test('a first round writes the aggregate front matter from its body, git and the arguments', () => {
  const { dir, file, aggregate } = makeRun({ dependencies: { where: 'checkout' }, gates: GATES })
  const r = write(dir)
  assert.equal(r.status, 0, r.stderr)
  const fm = readFrontMatter(readFileSync(aggregate, 'utf8'))
  assert.deepEqual(fm, {
    schema: 'aggregate/1',
    run: { ticket: 'DEMO-1', slug: 'add-widget', sha: 'abc1234def', round: 1, folder: DEMO_1 },
    comments: {
      total: 3,
      by_priority: { issue: 1, suggestion: 2, question: 0, nitpick: 0, praise: 0 },
      recommended: 2,
      passed: 1,
      passed_in_earlier_round: 0,
    },
    reviewed: {
      synthetic: false,
      sha: REPO.pinned,
      tree: git(REPO.repo, 'rev-parse', `${REPO.pinned}^{tree}`),
      fixed_point: REPO.base,
      head: REPO.pinned,
      diff: { files: 2, insertions: 3, deletions: 1 },
      dependencies: { where: 'checkout', linked: null, skipped: null },
      gates: GATES,
      squashed: [],
      refs: null,
      message: null,
    },
  })
  assert.match(readFileSync(aggregate, 'utf8'), /^---\n[\s\S]*\n---\n\n# Aggregate by priority — DEMO-1/)
  assert.deepEqual(readFrontMatter(readFileSync(file, 'utf8')).reviewed, fm.reviewed)
  const check = spawnSync(process.execPath, [CHECK, dir], { encoding: 'utf8' })
  assert.equal(check.status, 0, check.stdout + check.stderr)
  const v = validate(file)
  assert.equal(v.status, 0, v.stdout + v.stderr)
})

// meta-review.md as synthesis leaves it: `null` for each `reviewed` field it writes.
function nullReviewed(file) {
  const text = readFileSync(file, 'utf8')
  const nulls = ['synthetic', 'sha', 'tree', 'fixed_point', 'head', 'diff'].map((k) => `  ${k}: null`).join('\n')
  const replaced = text.replace(/^reviewed:\r?\n(?: .*\r?\n)+/m, `reviewed:\n${nulls}\n`)
  assert.notEqual(replaced, text)
  writeFileSync(file, replaced)
}

test('null reviewed values in meta-review.md are filled in, in a first and a later round', () => {
  const first = makeRun()
  const later = makeLaterRound()
  for (const [run, args] of [[first, FIRST_ROUND], [later, ['--repo', later.repo]]]) {
    nullReviewed(run.file)
    const r = write(run.dir, args)
    assert.equal(r.status, 0, r.stderr)
    const reviewed = readFrontMatter(readFileSync(run.file, 'utf8')).reviewed
    assert.deepEqual(reviewed, readFrontMatter(readFileSync(run.aggregate, 'utf8')).reviewed)
    assert.match(reviewed.sha, /^[0-9a-f]{40}$/)
    const v = validate(run.file)
    assert.equal(v.status, 0, v.stdout + v.stderr)
  }
})

test('an aggregate without meta-review.md still gets its front matter', () => {
  const { dir, file, aggregate } = makeRun()
  rmSync(file)
  const r = write(dir)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.output.file, null)
  assert.equal(readFrontMatter(readFileSync(aggregate, 'utf8')).comments.total, 3)
})

test('a first round with an aggregate and no --sha is an error that names the field and the section', () => {
  const { file, aggregate } = makeRun()
  const before = readFileSync(aggregate, 'utf8')
  const r = write(file, ['--repo', REPO.repo])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /reviewed\.sha: .*pass --sha <pinned sha>; see run-files\.md, section `aggregate-by-<grouping>\.md`/)
  assert.equal(readFileSync(aggregate, 'utf8'), before)
})

// A later round: a fixup! commit on top of the reviewed one, the synthetic squash commit built from
// them, the two refs and squash-message.txt, as SKILL.md "Rounds after the first" builds them.
function makeLaterRound() {
  const { repo, base, pinned } = makeRepo()
  writeFileSync(join(repo, 'b.ts'), 'b\nc\n')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'fixup! Add widget')
  const head = git(repo, 'rev-parse', 'HEAD')
  const name = `meta-review-DEMO-1-add-widget-${head.slice(0, 10)}-2`
  const run = makeRun({ name })
  const message = 'Add widget\n\nThe widget lists items.\n'
  writeFileSync(join(run.dir, 'squash-message.txt'), message)
  const synthetic = git(repo, 'commit-tree', 'HEAD^{tree}', '-p', base, '-F', join(run.dir, 'squash-message.txt'))
  git(repo, 'update-ref', `refs/meta-review/${name}/squash`, synthetic)
  git(repo, 'update-ref', `refs/meta-review/${name}/head`, head)
  return { ...run, repo, base, pinned, head, name, synthetic }
}

test('a later round reads the reviewed commit from the squash refs and the run folder', () => {
  const l = makeLaterRound()
  const r = write(l.dir, ['--repo', l.repo])
  assert.equal(r.status, 0, r.stderr)
  const expected = {
    synthetic: true,
    sha: l.synthetic,
    tree: git(l.repo, 'rev-parse', 'HEAD^{tree}'),
    fixed_point: l.base,
    head: l.head,
    diff: { files: 2, insertions: 4, deletions: 1 },
    dependencies: null,
    gates: null,
    squashed: [
      { sha: l.pinned, subject: 'Add widget' },
      { sha: l.head, subject: 'fixup! Add widget' },
    ],
    refs: { squash: `refs/meta-review/${l.name}/squash`, head: `refs/meta-review/${l.name}/head` },
    message: 'Add widget\n\nThe widget lists items.',
  }
  const fm = readFrontMatter(readFileSync(l.aggregate, 'utf8'))
  assert.deepEqual(fm.reviewed, expected)
  assert.deepEqual(fm.run, { ticket: 'DEMO-1', slug: 'add-widget', sha: l.head.slice(0, 10), round: 2, folder: l.name })
  assert.deepEqual(readFrontMatter(readFileSync(l.file, 'utf8')).reviewed, expected)
  const once = readFileSync(l.aggregate, 'utf8')
  assert.equal(write(l.dir, ['--repo', l.repo, '--sha', l.synthetic, '--fixed-point', l.base]).status, 0)
  assert.equal(readFileSync(l.aggregate, 'utf8'), once)
})

test('a later round refuses a --sha that is not the squash ref, and a message without its refs', () => {
  const l = makeLaterRound()
  const r = write(l.dir, ['--repo', l.repo, '--sha', l.head])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /reviewed\.sha: --sha \S+ is not the commit refs\/meta-review\/.*\/squash points to/)
  git(l.repo, 'update-ref', '-d', `refs/meta-review/${l.name}/squash`)
  git(l.repo, 'update-ref', '-d', `refs/meta-review/${l.name}/head`)
  const r2 = write(l.dir, ['--repo', l.repo, '--sha', l.head, '--fixed-point', l.base])
  assert.equal(r2.status, 1)
  assert.match(r2.stderr, /reviewed\.refs: the run folder holds squash-message\.txt but .* do not exist/)
})
