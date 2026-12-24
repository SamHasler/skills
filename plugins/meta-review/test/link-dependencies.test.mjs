import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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

// A monorepo with no root package: app-a and app-b each have a lockfile and installed packages,
// app-c has a lockfile and nothing installed. The review worktree is a detached worktree at the
// commit, as the skill makes one.
function setUp({ autocrlf = false } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'link-dependencies-'))
  const checkout = join(base, 'checkout')
  mkdirSync(checkout)
  git(checkout, 'init', '-q')
  git(checkout, 'config', 'core.autocrlf', autocrlf ? 'true' : 'false')
  write(join(checkout, '.gitignore'), 'node_modules/\n')
  for (const app of ['app-a', 'app-b']) write(join(checkout, app, 'package-lock.json'), `{"name":"${app}"}\n`)
  write(join(checkout, 'app-c', 'yarn.lock'), '# yarn\n')
  git(checkout, 'add', '.')
  git(checkout, 'commit', '-q', '-m', 'Initial')
  const sha = git(checkout, 'rev-parse', 'HEAD')
  for (const app of ['app-a', 'app-b']) write(join(checkout, app, 'node_modules', 'lib', 'index.js'), `// ${app}\n`)
  const review = join(base, 'review')
  git(checkout, 'worktree', 'add', '-q', '--detach', review, sha)
  return { base, checkout, review, sha }
}

function run(...args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { status: r.status, output: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr }
}

test('links node_modules beside a matching lockfile, and skips folders with nothing installed', () => {
  const p = setUp()
  const { status, output } = run('link', p.checkout, p.review, p.sha)
  assert.equal(status, 0)
  assert.deepEqual(output.linked.map((l) => l.folder).sort(), ['app-a', 'app-b'])
  assert.deepEqual(output.skipped, [{ folder: 'app-c', reason: 'not installed in the checkout' }])
  assert.ok(lstatSync(join(p.review, 'app-a', 'node_modules')).isSymbolicLink())
  assert.equal(readFileSync(join(p.review, 'app-a', 'node_modules', 'lib', 'index.js'), 'utf8'), '// app-a\n')
})

test('skips a folder whose lockfile in the checkout differs from the reviewed commit', () => {
  const p = setUp()
  write(join(p.checkout, 'app-b', 'package-lock.json'), '{"name":"app-b","changed":true}\n')
  const { status, output } = run('link', p.checkout, p.review, p.sha)
  assert.equal(status, 0)
  assert.deepEqual(output.linked.map((l) => l.folder), ['app-a'])
  assert.deepEqual(output.skipped.find((s) => s.folder === 'app-b'), {
    folder: 'app-b',
    reason: `package-lock.json differs from ${p.sha}`,
  })
  assert.equal(existsSync(join(p.review, 'app-b', 'node_modules')), false)
})

test('a lockfile that differs only by line endings git converts counts as the same', () => {
  const p = setUp({ autocrlf: true })
  write(join(p.checkout, 'app-a', 'package-lock.json'), '{"name":"app-a"}\r\n')
  const { status, output } = run('link', p.checkout, p.review, p.sha)
  assert.equal(status, 0)
  assert.ok(output.linked.some((l) => l.folder === 'app-a'))
})

test('unlink removes only the links and leaves the checkout\'s packages intact', () => {
  const p = setUp()
  run('link', p.checkout, p.review, p.sha)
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
  const { output } = run('link', p.checkout, p.review, p.sha)
  assert.deepEqual(output.skipped.find((s) => s.folder === 'app-a'), {
    folder: 'app-a',
    reason: 'node_modules already present in the review worktree',
  })
})

test('a wrong argument count is a usage error', () => {
  assert.equal(run('link', 'a').status, 2)
  assert.equal(run('unlink').status, 2)
})
