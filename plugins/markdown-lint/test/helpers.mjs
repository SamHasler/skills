// Shared by the tests. Not itself a test: the root `npm test` glob matches only *.test.mjs.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)

export const TEST_DIR = path.dirname(fileURLToPath(import.meta.url))
export const PLUGIN_ROOT = path.dirname(TEST_DIR)
export const SKILL_ROOT = path.join(PLUGIN_ROOT, 'skills', 'markdown-lint')
export const FIXTURES = path.join(TEST_DIR, 'fixtures')
export const GOLDEN = path.join(TEST_DIR, 'expected', 'findings.txt')
export const SHIPPING_CONFIG = path.join(SKILL_ROOT, '.markdownlint-cli2.jsonc')
export const EXAMPLE_CONFIG = path.join(SKILL_ROOT, 'examples', 'config.jsonc')
export const FIXTURES_CONFIG = path.join(FIXTURES, '.markdownlint-cli2.jsonc')
export const LINT_MJS = path.join(SKILL_ROOT, 'scripts', 'lint.mjs')

/** A rule module from the skill, by path under rules/ (for example `links.cjs` or `lib/glob.cjs`). */
export const skillModule = (rel) => require(path.join(SKILL_ROOT, 'rules', rel))

/** jsonc-parser, resolved from the workspace node_modules. */
export const { parse: parseJsonc } = require('jsonc-parser')

/** The directory of an installed package, found from its main entry. */
export function packageDir(name) {
  const entry = require.resolve(name)
  let dir = path.dirname(entry)
  for (;;) {
    const manifest = path.join(dir, 'package.json')
    if (fs.existsSync(manifest) && JSON.parse(fs.readFileSync(manifest, 'utf8')).name === name) return dir
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error(`no package.json named ${name} above ${entry}`)
    dir = parent
  }
}

/** The script a package's `bin` entry names, as an absolute path. */
export function binScript(name) {
  const dir = packageDir(name)
  const { bin } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  return path.join(dir, typeof bin === 'string' ? bin : bin[name])
}

/** Run markdownlint-cli2 through its package `bin` entry, under this Node. */
export function runCli2(args, options = {}) {
  return spawnSync(process.execPath, [binScript('markdownlint-cli2'), ...args], { encoding: 'utf8', ...options })
}

/** A copy of the environment with PATH replaced, whatever the platform calls the variable. */
function withPath(entries, extra = {}) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key]
  env[process.platform === 'win32' ? 'Path' : 'PATH'] = entries.join(path.delimiter)
  return { ...env, ...extra }
}

/**
 * The workspace .bin directories, so that lint.mjs finds markdownlint-cli2 and
 * Prettier 3 the way a global install would provide them. The plugin's own .bin
 * comes first: the repository root may hold an older Prettier hoisted from
 * another workspace.
 */
export const workspaceBins = () =>
  [path.join(PLUGIN_ROOT, 'node_modules', '.bin'), path.join(path.dirname(packageDir('markdownlint-cli2')), '.bin')].filter((p) =>
    fs.existsSync(p),
  )

/**
 * Run lint.mjs under this Node. PATH is `pathPrefix` (searched first), then the
 * workspace tools, then the inherited PATH. With `bare: true` it is `pathPrefix`
 * alone, so that tools can be made missing.
 */
export function runLint(args, { pathPrefix = [], bare = false, env, ...options } = {}) {
  const inherited = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).filter(Boolean)
  const entries = bare ? pathPrefix : [...pathPrefix, ...workspaceBins(), ...inherited]
  return spawnSync(process.execPath, [LINT_MJS, ...args], { encoding: 'utf8', env: withPath(entries, env), ...options })
}

/** Normalise line endings so that a golden comparison is the same on every platform. */
export const lf = (text) => text.replace(/\r\n/g, '\n')
