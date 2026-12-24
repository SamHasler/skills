import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/link-dependencies.mjs', import.meta.url))

function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}

function write(file, text) {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}

// A monorepo with no root package. At the fixed point, app-a, app-b and app-d each have a lockfile
// and installed packages, app-c has a lockfile and nothing installed, and app-e/sub has a lockfile
// of its own inside app-e. The reviewed commit changes the files in `changes`; by default one source
// file in each of app-a, app-b and app-c, so app-d is a folder with a matching lockfile that the diff
// does not touch. The review worktree is a detached worktree at the reviewed commit, as the skill
// makes one.
function setUp({ autocrlf = false, changes = ['app-a/src/index.js', 'app-b/src/index.js', 'app-c/src/index.js'] } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'link-dependencies-'))
  const checkout = join(base, 'checkout')
  mkdirSync(checkout)
  git(checkout, 'init', '-q')
  git(checkout, 'config', 'core.autocrlf', autocrlf ? 'true' : 'false')
  write(join(checkout, '.gitignore'), 'node_modules/\n')
  for (const app of ['app-a', 'app-b', 'app-d']) write(join(checkout, app, 'package-lock.json'), `{"name":"${app}"}\n`)
  write(join(checkout, 'app-c', 'yarn.lock'), '# yarn\n')
  write(join(checkout, 'app-e', 'package-lock.json'), '{"name":"app-e"}\n')
  write(join(checkout, 'app-e', 'sub', 'package-lock.json'), '{"name":"sub"}\n')
  git(checkout, 'add', '.')
  git(checkout, 'commit', '-q', '-m', 'Initial')
  const fixedPoint = git(checkout, 'rev-parse', 'HEAD')
  for (const file of changes) write(join(checkout, file), `// ${file}\n`)
  git(checkout, 'add', '.')
  git(checkout, 'commit', '-q', '-m', 'Change')
  const sha = git(checkout, 'rev-parse', 'HEAD')
  for (const app of ['app-a', 'app-b', 'app-d', 'app-e', 'app-e/sub']) {
    write(join(checkout, app, 'node_modules', 'lib', 'index.js'), `// ${app}\n`)
  }
  const review = join(base, 'review')
  git(checkout, 'worktree', 'add', '-q', '--detach', review, sha)
  return { base, checkout, review, fixedPoint, sha }
}

function run(...args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { status: r.status, output: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr }
}

const link = (p, ...more) => run('link', p.checkout, p.review, p.fixedPoint, p.sha, ...more)

test('links node_modules beside a matching lockfile, and skips folders with nothing installed', () => {
  const p = setUp()
  const { status, output } = link(p)
  assert.equal(status, 0)
  assert.equal(output.where, 'worktree')
  assert.deepEqual(output.linked.sort(), ['app-a', 'app-b'])
  assert.deepEqual(output.skipped, [{ folder: 'app-c', reason: 'not installed in the checkout' }])
  assert.ok(lstatSync(join(p.review, 'app-a', 'node_modules')).isSymbolicLink())
  assert.equal(readFileSync(join(p.review, 'app-a', 'node_modules', 'lib', 'index.js'), 'utf8'), '// app-a\n')
})

test('a folder the diff does not touch is neither linked nor listed, though its lockfile matches', () => {
  const p = setUp()
  const { output } = link(p)
  const listed = [...output.linked, ...output.skipped.map((s) => s.folder)]
  for (const untouched of ['app-d', 'app-e', 'app-e/sub']) assert.ok(!listed.includes(untouched), untouched)
  assert.equal(existsSync(join(p.review, 'app-d', 'node_modules')), false)
})

test('a changed file in a subfolder belongs to the nearest folder above it with a lockfile', () => {
  const p = setUp({ changes: ['app-e/sub/src/deep/file.js', 'app-a/src/deep/nested/file.js'] })
  const { status, output } = link(p)
  assert.equal(status, 0)
  assert.deepEqual(output.linked.sort(), ['app-a', 'app-e/sub'])
  assert.deepEqual(output.skipped, [])
  assert.equal(existsSync(join(p.review, 'app-e', 'node_modules')), false)
})

test('a change to a lockfile itself belongs to that lockfile\'s folder', () => {
  const p = setUp({ changes: ['app-d/package-lock.json'] })
  const { output } = link(p)
  assert.deepEqual(output.linked, ['app-d'])
  assert.deepEqual(output.skipped, [])
})

test('skips a folder whose lockfile in the checkout differs from the reviewed commit', () => {
  const p = setUp()
  write(join(p.checkout, 'app-b', 'package-lock.json'), '{"name":"app-b","changed":true}\n')
  const { status, output } = link(p)
  assert.equal(status, 0)
  assert.deepEqual(output.linked, ['app-a'])
  assert.deepEqual(output.skipped.find((s) => s.folder === 'app-b'), {
    folder: 'app-b',
    reason: `package-lock.json differs from ${p.sha}`,
  })
  assert.equal(existsSync(join(p.review, 'app-b', 'node_modules')), false)
})

test('a lockfile that differs only by line endings git converts counts as the same', () => {
  const p = setUp({ autocrlf: true })
  write(join(p.checkout, 'app-a', 'package-lock.json'), '{"name":"app-a"}\r\n')
  const { status, output } = link(p)
  assert.equal(status, 0)
  assert.ok(output.linked.includes('app-a'))
})

test('--out writes where, linked and skipped to the file, creating its folder', () => {
  const p = setUp()
  const out = join(p.base, 'run-folder', 'dependencies.json')
  const { status } = link(p, '--out', out)
  assert.equal(status, 0)
  const recorded = JSON.parse(readFileSync(out, 'utf8'))
  assert.deepEqual(Object.keys(recorded), ['where', 'linked', 'skipped'])
  assert.equal(recorded.where, 'worktree')
  assert.deepEqual(recorded.linked.sort(), ['app-a', 'app-b'])
  assert.deepEqual(recorded.skipped, [{ folder: 'app-c', reason: 'not installed in the checkout' }])
})

test('unlink removes only the links and leaves the checkout\'s packages intact', () => {
  const p = setUp()
  link(p)
  const { status, output } = run('unlink', p.review)
  assert.equal(status, 0)
  assert.deepEqual(output.unlinked.map((u) => u.folder).sort(), ['app-a', 'app-b'])
  for (const app of ['app-a', 'app-b']) {
    assert.equal(existsSync(join(p.review, app, 'node_modules')), false)
    assert.equal(readFileSync(join(p.checkout, app, 'node_modules', 'lib', 'index.js'), 'utf8'), `// ${app}\n`)
  }
  git(p.checkout, 'worktree', 'remove', '--force', p.review)
  assert.equal(readFileSync(join(p.checkout, 'app-a', 'node_modules', 'lib', 'index.js'), 'utf8'), '// app-a\n')
})

test('unlink also removes a link in a folder that link did not consider', () => {
  const p = setUp()
  link(p)
  symlinkSync(realpathSync(join(p.checkout, 'app-d', 'node_modules')), join(p.review, 'app-d', 'node_modules'), 'junction')
  const { status, output } = run('unlink', p.review)
  assert.equal(status, 0)
  assert.deepEqual(output.unlinked.map((u) => u.folder).sort(), ['app-a', 'app-b', 'app-d'])
  assert.equal(existsSync(join(p.review, 'app-d', 'node_modules')), false)
  assert.equal(readFileSync(join(p.checkout, 'app-d', 'node_modules', 'lib', 'index.js'), 'utf8'), '// app-d\n')
})

test('unlink leaves a node_modules that is a real folder in place', () => {
  const p = setUp()
  write(join(p.review, 'app-a', 'node_modules', 'own.js'), '// own\n')
  const { status, output } = run('unlink', p.review)
  assert.equal(status, 0)
  assert.deepEqual(output.unlinked, [])
  assert.deepEqual(output.notLinks.map((n) => n.folder), ['app-a'])
  assert.ok(existsSync(join(p.review, 'app-a', 'node_modules', 'own.js')))
})

test('link does not replace a node_modules already in the review worktree', () => {
  const p = setUp()
  write(join(p.review, 'app-a', 'node_modules', 'own.js'), '// own\n')
  const { output } = link(p)
  assert.deepEqual(output.skipped.find((s) => s.folder === 'app-a'), {
    folder: 'app-a',
    reason: 'node_modules already present in the review worktree',
  })
})

test('a wrong argument count or option is a usage error', () => {
  assert.equal(run('link', 'a').status, 2)
  assert.equal(run('link', 'a', 'b', 'c').status, 2)
  assert.equal(run('unlink').status, 2)
  assert.equal(run('unlink', 'a', '--out', 'x').status, 2)
  assert.equal(run('link', 'a', 'b', 'c', 'd', '--out').status, 2)
})
