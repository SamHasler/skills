// scripts/lint.mjs: argument handling, the stray-config pre-flight, the tool
// check, folder expansion and --fix.
//
// Every scenario runs in a scratch directory OUTSIDE the plugin's tree. The
// pre-flight deliberately exempts configs inside the plugin (its shipping config
// and the test fixtures config are legitimate), so exercising it from inside that
// tree would prove nothing. Each run also uses the scratch directory as its
// working directory, because markdownlint-cli2 discovers a config from there too.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { runLint } from './helpers.mjs'

let scratch
const dir = (...parts) => path.join(scratch, ...parts)
const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  return file
}
const output = (result) => `${result.stdout}${result.stderr}`

const STRAY_CONFIG = '{ "config": { "default": true } }\n'
const CLEAN_DOC = '# Title\n\nSome prose.\n'

before(() => {
  scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mdlint-cli-')))
})
after(() => fs.rmSync(scratch, { recursive: true, force: true }))

test('--help prints the usage and exits 0; no arguments exits 2', () => {
  const help = runLint(['--help'], { cwd: scratch })
  assert.equal(help.status, 0)
  assert.match(help.stdout, /usage: node lint\.mjs \[--fix\] \[--allow-discovered-config\]/)
  const none = runLint([], { cwd: scratch })
  assert.equal(none.status, 2)
  assert.match(none.stderr, /usage:/)
})

test('a stray config above a linted file refuses the run, naming it and the rules it would drop', () => {
  const stray = write(dir('stray', '.markdownlint-cli2.jsonc'), STRAY_CONFIG)
  const file = write(dir('stray', 'sub', 'file.md'), CLEAN_DOC)
  const result = runLint([file], { cwd: scratch })
  assert.equal(result.status, 2, output(result))
  assert.ok(result.stderr.includes(stray), result.stderr)
  assert.match(result.stderr, /link-target/)
  assert.match(result.stderr, /toc-required/)
  assert.match(result.stderr, /--allow-discovered-config/)
})

test('a stray config of another kind above a linted file also refuses', () => {
  const stray = write(dir('stray-json', '.markdownlint.json'), '{ "default": true }\n')
  const file = write(dir('stray-json', 'sub', 'file.md'), CLEAN_DOC)
  const result = runLint([file], { cwd: scratch })
  assert.equal(result.status, 2, output(result))
  assert.ok(result.stderr.includes(stray), result.stderr)
})

test('a directory with no stray config above it lints normally', () => {
  const file = write(dir('clean', 'sub', 'file.md'), CLEAN_DOC)
  const result = runLint([file], { cwd: scratch })
  assert.equal(result.status, 0, output(result))
})

test('a stray config above the working directory refuses even when the file is clean', () => {
  const stray = write(dir('cwd-stray', '.markdownlint-cli2.jsonc'), STRAY_CONFIG)
  const file = write(dir('other', 'target', 'file.md'), CLEAN_DOC)
  fs.mkdirSync(dir('cwd-stray', 'sub'), { recursive: true })
  const result = runLint([file], { cwd: dir('cwd-stray', 'sub') })
  assert.equal(result.status, 2, output(result))
  assert.ok(result.stderr.includes(stray), result.stderr)
})

test('--allow-discovered-config warns and continues', () => {
  const stray = write(dir('allowed', '.markdownlint-cli2.jsonc'), STRAY_CONFIG)
  const file = write(dir('allowed', 'sub', 'file.md'), CLEAN_DOC)
  const result = runLint(['--allow-discovered-config', file], { cwd: scratch })
  assert.notEqual(result.status, 2, output(result))
  assert.equal(result.status, 0, output(result))
  assert.match(result.stderr, /warning/)
  assert.ok(result.stderr.includes(stray), result.stderr)
})

test('a folder expands to its .md files and skips node_modules and .git', () => {
  write(dir('tree', 'a.md'), '# A\n\n[missing](nope-a.md)\n')
  write(dir('tree', 'sub', 'b.md'), '# B\n\n[missing](nope-b.md)\n')
  write(dir('tree', 'notes.txt'), '[missing](nope-txt.md)\n')
  write(dir('tree', 'node_modules', 'pkg', 'c.md'), '# C\n\n[missing](nope-c.md)\n')
  write(dir('tree', '.git', 'd.md'), '# D\n\n[missing](nope-d.md)\n')
  const result = runLint([dir('tree')], { cwd: scratch })
  const text = output(result)
  assert.equal(result.status, 1, text)
  assert.match(text, /nope-a\.md/)
  assert.match(text, /nope-b\.md/)
  assert.doesNotMatch(text, /nope-c\.md|nope-d\.md|nope-txt\.md/)
})

test('--fix on a folder reformats .md files and leaves other files alone', () => {
  const table = '# T\n\n|a|b|\n|-|-|\n|1|2|\n'
  const md = write(dir('fixdir', 'a.md'), table)
  const script = 'const x   =  "a";\n'
  const mjs = write(dir('fixdir', 'b.mjs'), script)
  const result = runLint(['--fix', dir('fixdir')], { cwd: scratch })
  assert.equal(result.status, 0, output(result))
  assert.notEqual(fs.readFileSync(md, 'utf8'), table, 'Prettier should have padded the table')
  assert.equal(fs.readFileSync(mjs, 'utf8'), script)
})

test('--fix never hands Prettier a file that is not Markdown, even when named explicitly', () => {
  const script = 'const x   =  "a";\n'
  const mjs = write(dir('fixfile', 'b.mjs'), script)
  runLint(['--fix', mjs], { cwd: scratch })
  assert.equal(fs.readFileSync(mjs, 'utf8'), script)
})

/** A directory holding a fake tool that prints `banner`, as a script and as a Windows .cmd shim. */
function fakeTool(name, banner) {
  const bin = dir(`fake-${name}`)
  write(path.join(bin, name), `#!/bin/sh
echo "${banner}"
`)
  fs.chmodSync(path.join(bin, name), 0o755)
  write(path.join(bin, `${name}.cmd`), `@echo ${banner}
`)
  return bin
}

test('a missing tool exits 2 with the install command', () => {
  const file = write(dir('tools', 'file.md'), CLEAN_DOC)
  const empty = dir('empty-bin')
  fs.mkdirSync(empty, { recursive: true })
  const result = runLint([file], { cwd: scratch, bare: true, pathPrefix: [empty] })
  assert.equal(result.status, 2, output(result))
  assert.match(result.stderr, /markdownlint-cli2 is not on PATH/)
  assert.match(result.stderr, /npm i -g markdownlint-cli2 prettier/)
})

test('a markdownlint-cli2 older than the minimum exits 2', () => {
  const bin = fakeTool('markdownlint-cli2', 'markdownlint-cli2 v0.22.0 (markdownlint v0.40.0)')
  const file = write(dir('old', 'file.md'), CLEAN_DOC)
  const result = runLint([file], { cwd: scratch, pathPrefix: [bin] })
  assert.equal(result.status, 2, output(result))
  assert.match(result.stderr, /markdownlint-cli2 0.22.0 is older than the minimum 0.23.0/)
  assert.match(result.stderr, /npm i -g markdownlint-cli2 prettier/)
})

test('a Prettier older than the minimum exits 2, but only when --fix needs it', () => {
  const bin = fakeTool('prettier', '2.8.8')
  const file = write(dir('oldp', 'file.md'), CLEAN_DOC)
  const fixed = runLint(['--fix', file], { cwd: scratch, pathPrefix: [bin] })
  assert.equal(fixed.status, 2, output(fixed))
  assert.match(fixed.stderr, /prettier 2.8.8 is older than the minimum 3.0.0/)
  const plain = runLint([file], { cwd: scratch, pathPrefix: [bin] })
  assert.equal(plain.status, 0, output(plain))
})
