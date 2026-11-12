// The user config: lint.mjs merges $XDG_CONFIG_HOME/markdown-lint/config.jsonc over
// the shipped default, one rule key at a time, and writes the result to a temporary
// file for the run.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { EXAMPLE_CONFIG, SHIPPING_CONFIG, SKILL_ROOT, parseJsonc, runLint } from './helpers.mjs'

const { parseJsonc: parseJsoncScript } = await import(pathToFileURL(path.join(SKILL_ROOT, 'scripts', 'jsonc.mjs')))

const roots = []
const makeRoot = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdlint-user-config-'))
  roots.push(root)
  return root
}
after(() => {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true })
})

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
  return file
}

/** An environment in which the user config lives at `<xdg>/markdown-lint/config.jsonc`. */
const xdgEnv = (xdg, home) => ({ XDG_CONFIG_HOME: xdg, HOME: home, USERPROFILE: home })

/** A root holding a user config with `text` at the XDG location, and its environment. */
function withUserConfig(text) {
  const root = makeRoot()
  const xdg = path.join(root, 'xdg')
  const file = write(path.join(xdg, 'markdown-lint', 'config.jsonc'), text)
  return { root, file, env: xdgEnv(xdg, path.join(root, 'home')) }
}

const printConfig = (env, args = []) => {
  const result = runLint(['--print-config', ...args], { env })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

const defaults = parseJsonc(fs.readFileSync(SHIPPING_CONFIG, 'utf8'), [], { allowTrailingComma: true })

test('--print-config with no user config prints the default with absolute rule paths', () => {
  const { env } = withUserConfig('{}')
  const config = printConfig(env, ['--no-user-config'])
  assert.deepEqual(config.config, defaults.config)
  assert.equal(config.customRules.length, defaults.customRules.length)
  for (const rule of config.customRules) {
    assert.ok(path.isAbsolute(rule), `${rule} is not absolute`)
    assert.ok(fs.existsSync(rule), `${rule} does not exist`)
  }
  const [[formatter]] = config.outputFormatters
  assert.ok(path.isAbsolute(formatter) && fs.existsSync(formatter), formatter)
  assert.equal(config.noProgress, true)
})

test('a user config key replaces the default for that rule and leaves the rest', () => {
  const { env } = withUserConfig(`{
    // a comment
    "MD013": true,
    "toc-text-drift": false, /* block comment */
  }`)
  const { config } = printConfig(env)
  assert.equal(config.MD013, true)
  assert.equal(config['toc-text-drift'], false)
  const { MD013, 'toc-text-drift': drift, ...rest } = config
  const { MD013: _a, 'toc-text-drift': _b, ...defaultRest } = defaults.config
  assert.deepEqual(rest, defaultRest)
})

test('a user config key replaces an object value wholesale, not key by key', () => {
  const { env } = withUserConfig('{ "toc-required": { "threshold": 3 } }')
  assert.deepEqual(printConfig(env).config['toc-required'], { threshold: 3 })
})

test('a user config may add a rule the default does not mention', () => {
  const { env } = withUserConfig('{ "MD041": false }')
  assert.equal(printConfig(env).config.MD041, false)
})

test('the user config is read from XDG_CONFIG_HOME when it is set', () => {
  const root = makeRoot()
  const xdg = path.join(root, 'xdg')
  const home = path.join(root, 'home')
  write(path.join(xdg, 'markdown-lint', 'config.jsonc'), '{ "MD013": "from-xdg" }')
  write(path.join(home, '.config', 'markdown-lint', 'config.jsonc'), '{ "MD013": "from-home" }')
  assert.equal(printConfig(xdgEnv(xdg, home)).config.MD013, 'from-xdg')
})

for (const [label, xdg] of [
  ['unset', undefined],
  ['empty', ''],
  ['not absolute', 'relative/dir'],
]) {
  test(`the user config falls back to ~/.config when XDG_CONFIG_HOME is ${label}`, () => {
    const root = makeRoot()
    const home = path.join(root, 'home')
    write(path.join(home, '.config', 'markdown-lint', 'config.jsonc'), '{ "MD013": "from-home" }')
    // An undefined value removes the variable from the child's environment.
    const env = { HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: xdg }
    assert.equal(printConfig(env).config.MD013, 'from-home')
  })
}

test('no user config file is not an error', () => {
  const root = makeRoot()
  const env = xdgEnv(path.join(root, 'xdg'), path.join(root, 'home'))
  assert.deepEqual(printConfig(env).config, defaults.config)
})

for (const [label, text] of [
  ['unparseable', '{ "MD013": '],
  ['an unterminated comment', '{ /* never closed "MD013": true }'],
  ['an array', '[]'],
  ['null', 'null'],
  ['a string', '"MD013"'],
  ['a number', '3'],
]) {
  test(`a user config that is ${label} exits 2 and names the file`, () => {
    const { env, file } = withUserConfig(text)
    const result = runLint(['--print-config'], { env })
    assert.equal(result.status, 2)
    assert.equal(result.stdout, '')
    assert.ok(result.stderr.includes(file), result.stderr)
    assert.match(result.stderr, /--no-user-config/)
  })
}

for (const key of ['config', 'customRules', 'outputFormatters', 'globs', 'ignores', 'overrides']) {
  test(`a user config with the markdownlint-cli2 key "${key}" exits 2, names the file and points to the example`, () => {
    const { env, file } = withUserConfig(`{ "${key}": {}, "MD013": false }`)
    const result = runLint(['--print-config'], { env })
    assert.equal(result.status, 2)
    assert.equal(result.stdout, '')
    assert.ok(result.stderr.includes(file), result.stderr)
    assert.ok(result.stderr.includes(`(${key})`), result.stderr)
    assert.match(result.stderr, /examples\/config\.jsonc/)
  })
}

test('a user config wrapped as { "config": { ... } } is refused, not silently ignored', () => {
  const { env } = withUserConfig('{ "config": { "MD013": false } }')
  assert.equal(runLint(['--print-config'], { env }).status, 2)
  assert.equal(runLint(['--print-config', '--no-user-config'], { env }).status, 0)
})

test('--no-user-config ignores even a malformed user config', () => {
  const { env } = withUserConfig('{ "MD013": ')
  const result = runLint(['--print-config', '--no-user-config'], { env })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).config, defaults.config)
})

test('--no-user-config ignores a valid user config', () => {
  const { env } = withUserConfig('{ "MD013": true }')
  assert.equal(printConfig(env, ['--no-user-config']).config.MD013, false)
})

test('the example config is a valid user config', () => {
  const { env, file } = withUserConfig('{}')
  fs.copyFileSync(EXAMPLE_CONFIG, file)
  const { config } = printConfig(env)
  assert.equal(config['link-line-form'], true)
  assert.equal(config.MD025, false)
  assert.equal(config.MD013, defaults.config.MD013)
})

// A run, not only a printout: the user config changes what is reported, and the
// temporary file is gone afterwards.
test('a run uses the merged config and deletes its temporary file', () => {
  const { root, env } = withUserConfig('{ "link-target": false }')
  const doc = write(path.join(root, 'docs', 'a.md'), '# A\n\nA [broken link](nope.md).\n')
  const tmp = path.join(root, 'tmp')
  fs.mkdirSync(tmp)
  const tempEnv = { ...env, TMPDIR: tmp, TEMP: tmp, TMP: tmp }

  const merged = runLint([doc], { env: tempEnv, cwd: root })
  assert.equal(merged.status, 0, `${merged.stdout}${merged.stderr}`)
  assert.deepEqual(fs.readdirSync(tmp), [], 'the temporary config was left behind')

  const plain = runLint(['--no-user-config', doc], { env: tempEnv, cwd: root })
  assert.equal(plain.status, 1, `${plain.stdout}${plain.stderr}`)
  assert.match(plain.stdout, /link-target/)
  assert.deepEqual(fs.readdirSync(tmp), [], 'the temporary config was left behind')
})

test('lint.mjs from another working directory uses the absolute rule paths', () => {
  const root = makeRoot()
  const doc = write(path.join(root, 'docs', 'a.md'), '# A\n\nA [broken link](nope.md).\n')
  const result = runLint(['--no-user-config', doc], { cwd: root })
  assert.equal(result.status, 1, `${result.stdout}${result.stderr}`)
  assert.match(result.stdout, /link-target/)
})

// The JSONC reader.
test('jsonc: comment markers inside strings are kept', () => {
  const text = `{
    "url": "http://example.com/a//b", // trailing comment
    "glob": "**/docs/*/x.md", /* c */ "star": "/* not a comment */",
    "esc": "quote \\" // still inside", "after": 1
  }`
  assert.deepEqual(parseJsoncScript(text), {
    url: 'http://example.com/a//b',
    glob: '**/docs/*/x.md',
    star: '/* not a comment */',
    esc: 'quote " // still inside',
    after: 1,
  })
})

test('jsonc: trailing commas go, commas inside strings stay', () => {
  assert.deepEqual(parseJsoncScript('{ "a": [1, 2, ], "b": "x, ]", "c": { "d": 1, }, }'), { a: [1, 2], b: 'x, ]', c: { d: 1 } })
})

test('jsonc: a comment between a comma and a closing bracket', () => {
  assert.deepEqual(parseJsoncScript('{ "a": [1, // last\n ] }'), { a: [1] })
})

test('jsonc: a leading byte order mark is accepted', () => {
  assert.deepEqual(parseJsoncScript('﻿{ "a": 1 }'), { a: 1 })
})

test('jsonc: the shipped config parses to the same value as jsonc-parser gives', () => {
  const text = fs.readFileSync(SHIPPING_CONFIG, 'utf8')
  assert.deepEqual(parseJsoncScript(text), parseJsonc(text, [], { allowTrailingComma: true }))
  const example = fs.readFileSync(EXAMPLE_CONFIG, 'utf8')
  assert.deepEqual(parseJsoncScript(example), parseJsonc(example, [], { allowTrailingComma: true }))
})
