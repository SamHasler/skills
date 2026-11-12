#!/usr/bin/env node
// Lint Markdown with markdownlint-cli2 and this skill's config; with --fix,
// run Prettier first.
//
// Usage: node lint.mjs [--fix] [--allow-discovered-config] [--no-user-config] <file-or-folder> [...]
//        node lint.mjs --print-config [--no-user-config]
//
//   --fix                       run Prettier on the .md files, then lint with --fix
//   --allow-discovered-config   warn about a stray markdownlint config instead of refusing
//   --no-user-config            ignore the user config file
//   --print-config              print the effective config as JSON and exit
//   -h, --help                  print this text
//
// The effective config is the shipped default with the user config merged over it
// (see buildConfig). It is written to a temporary file for the run and deleted
// afterwards.
//
// A folder argument expands to the *.md files under it, skipping node_modules
// and .git. Prettier only ever receives .md files.
//
// The exit code is markdownlint-cli2's, which derives it from rule severity: a
// rule configured as "warning" reports without failing. Nothing here
// recomputes it. Exit code 2 means this script refused to run.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseJsonc } from './jsonc.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const skillRoot = path.dirname(here)
const pluginRoot = path.resolve(skillRoot, '..', '..')
const defaultConfigFile = path.join(skillRoot, '.markdownlint-cli2.jsonc')
const require = createRequire(import.meta.url)

const MIN_VERSIONS = { 'markdownlint-cli2': '0.23.0', prettier: '3.0.0' }
const INSTALL_HINT = 'npm i -g markdownlint-cli2 prettier'
const SKIPPED_DIRS = new Set(['node_modules', '.git'])
const IS_WINDOWS = process.platform === 'win32'

const CONFIG_NAMES = [
  '.markdownlint-cli2.jsonc',
  '.markdownlint-cli2.yaml',
  '.markdownlint-cli2.cjs',
  '.markdownlint-cli2.mjs',
  '.markdownlint.json',
  '.markdownlint.jsonc',
  '.markdownlint.yaml',
  '.markdownlint.yml',
  '.markdownlint.cjs',
  '.markdownlint.mjs',
]

function usage() {
  return [
    'usage: node lint.mjs [--fix] [--allow-discovered-config] [--no-user-config] <file-or-folder> [...]',
    '       node lint.mjs --print-config [--no-user-config]',
  ].join('\n')
}

function fail(lines) {
  for (const line of lines) console.error(line)
  process.exit(2)
}

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = { fix: false, allowDiscoveredConfig: false, userConfig: true, printConfig: false, inputs: [] }
  for (const arg of argv) {
    if (arg === '--fix') opts.fix = true
    else if (arg === '--allow-discovered-config') opts.allowDiscoveredConfig = true
    else if (arg === '--no-user-config') opts.userConfig = false
    else if (arg === '--print-config') opts.printConfig = true
    else if (arg === '-h' || arg === '--help') {
      console.log(usage())
      process.exit(0)
    } else if (arg.startsWith('-')) {
      fail([`lint.mjs: unknown option ${arg}`, usage()])
    } else opts.inputs.push(arg)
  }
  if (opts.inputs.length === 0 && !opts.printConfig) fail([usage()])
  return opts
}

// A folder expands recursively to its .md files; anything else passes through
// for markdownlint-cli2 to report.
function expandInputs(inputs) {
  const files = []
  const seen = new Set()
  const add = (file) => {
    const key = path.resolve(file)
    if (seen.has(key)) return
    seen.add(key)
    files.push(file)
  }
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) walk(full)
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) add(full)
    }
  }
  for (const input of inputs) {
    let isDir = false
    try {
      isDir = fs.statSync(input).isDirectory()
    } catch {
      // Missing: leave it for markdownlint-cli2 to report.
    }
    if (isDir) walk(input)
    else add(input)
  }
  return files
}

// ---------------------------------------------------------------------------
// Effective config.
//
// The shipped default (.markdownlint-cli2.jsonc beside SKILL.md) is a starting
// point. A user config at $XDG_CONFIG_HOME/markdown-lint/config.jsonc, or
// ~/.config/markdown-lint/config.jsonc when XDG_CONFIG_HOME is unset, empty or
// not an absolute path (the XDG rule), holds rule settings in the same shape as
// the default's `config` key. Each key replaces the default's value for that
// rule wholesale, as markdownlint's own config merging does; keys it omits keep
// the default.
//
// The merged result gets absolute `customRules` and `outputFormatters` paths, so
// it works from any folder, and is written outside any linted tree.
// ---------------------------------------------------------------------------

function userConfigPath() {
  const xdg = process.env.XDG_CONFIG_HOME
  const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.config')
  return path.join(base, 'markdown-lint', 'config.jsonc')
}

// markdownlint-cli2's top-level option keys. A user config holds rule settings only, so
// a file with any of these is the wrapper shape and its rules would be silently ignored.
const CLI2_OPTION_KEYS = [
  '$schema',
  'config',
  'customRules',
  'fix',
  'frontMatter',
  'gitignore',
  'globs',
  'ignores',
  'markdownItPlugins',
  'modulePaths',
  'noBanner',
  'noInlineConfig',
  'noProgress',
  'outputFormatters',
  'overrides',
  'showFound',
]

/** The user's rule settings, or null if there is no user config file. Exits 2 if it is unusable. */
function readUserConfig(file) {
  const advice = 'Fix the file, or pass --no-user-config to ignore it.'
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
    fail([`lint.mjs: cannot read the user config ${file}: ${error.message}`, advice])
  }
  let parsed
  try {
    parsed = parseJsonc(text)
  } catch (error) {
    fail([`lint.mjs: the user config ${file} is not valid JSONC: ${error.message}`, advice])
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail([`lint.mjs: the user config ${file} must be a JSON object of rule settings.`, advice])
  }
  const wrapper = CLI2_OPTION_KEYS.filter((key) => Object.hasOwn(parsed, key))
  if (wrapper.length > 0) {
    fail([
      `lint.mjs: the user config ${file} has markdownlint-cli2 option keys (${wrapper.join(', ')}) at its top level.`,
      "The file holds rule settings only, in the shape of the default config's `config` key,",
      'not the markdownlint-cli2 wrapper. See examples/config.jsonc.',
      advice,
    ])
  }
  return parsed
}

function buildConfig(useUserConfig) {
  const base = parseJsonc(fs.readFileSync(defaultConfigFile, 'utf8'))
  const user = useUserConfig ? readUserConfig(userConfigPath()) : null
  const inSkill = (p) => path.resolve(skillRoot, p)
  return {
    ...base,
    config: { ...base.config, ...(user ?? {}) },
    customRules: base.customRules.map(inSkill),
    outputFormatters: base.outputFormatters.map(([p, ...rest]) => [inSkill(p), ...rest]),
  }
}

// ---------------------------------------------------------------------------
// Pre-flight: stray config.
//
// markdownlint-cli2 deep-merges only a discovered config's `config` key;
// `customRules`, `overrides` and `outputFormatters` are replaced wholesale, and
// a discovered config beats the explicit --config passed below. So a stray
// .markdownlint-cli2.* or .markdownlint.* file above a linted file silently
// drops every custom rule here and reports the tree clean, with no error.
//
// markdownlint-cli2 discovers from two starting points: each linted file's own
// directory and the process's working directory. Both are walked, to the
// filesystem root. A false alarm is loud (exit 2); a miss is silent (a clean
// report that is wrong). Configs inside this plugin's own tree are exempt (the
// default config and the test fixtures config are legitimate), but the walk
// continues above it in case a real stray sits higher up. Visited directories
// are cached.
// ---------------------------------------------------------------------------

function isInside(dir, root) {
  const rel = path.relative(root, dir)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function findStrayConfigs(files) {
  const dirCache = new Map()
  const strays = []
  const seenStrays = new Set()

  const strayConfigsIn = (dir) => {
    if (dirCache.has(dir)) return dirCache.get(dir)
    let found = []
    if (!isInside(dir, pluginRoot)) {
      found = CONFIG_NAMES.map((name) => path.join(dir, name)).filter((p) => {
        try {
          return fs.statSync(p).isFile()
        } catch {
          return false
        }
      })
    }
    dirCache.set(dir, found)
    return found
  }

  const walkUp = (start) => {
    let dir = start
    for (;;) {
      for (const p of strayConfigsIn(dir)) {
        if (!seenStrays.has(p)) {
          seenStrays.add(p)
          strays.push(p)
        }
      }
      const parent = path.dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }

  for (const file of files) walkUp(path.dirname(path.resolve(file)))
  walkUp(process.cwd())
  return strays
}

// The custom rules a stray config would silently drop, by name.
function customRuleNames() {
  const rulesDir = path.join(skillRoot, 'rules')
  const names = []
  for (const file of fs.readdirSync(rulesDir).filter((f) => f.endsWith('.cjs')).sort()) {
    try {
      const rules = require(path.join(rulesDir, file))
      for (const rule of Array.isArray(rules) ? rules : [rules]) {
        if (rule && Array.isArray(rule.names)) names.push(rule.names[1] ?? rule.names[0])
      }
    } catch {
      names.push(`(rules in ${file})`)
    }
  }
  return names
}

function preflight(files, allow) {
  const strays = findStrayConfigs(files)
  if (strays.length === 0) return
  const dropped = customRuleNames()
  const lines = strays.map((p) => `  ${p}`)
  lines.push(
    '',
    "markdownlint-cli2 auto-discovers a config like this and it beats the --config this script passes,",
    "deep-merging only the discovered config's 'config' key. customRules, overrides and outputFormatters",
    `are replaced wholesale, so these custom rules would silently drop: ${dropped.join(', ')}.`,
  )
  if (allow) {
    console.error('lint.mjs: warning: a stray markdownlint config may hijack this run (continuing, as --allow-discovered-config was given).')
    for (const line of lines) console.error(line)
    return
  }
  fail([
    'lint.mjs: refusing to run: a stray markdownlint config would hijack this run.',
    ...lines,
    'Move or delete the file(s) above; linting from elsewhere will not help.',
    'To run anyway, with the custom rules possibly dropped, pass --allow-discovered-config.',
  ])
}

// ---------------------------------------------------------------------------
// Tools
//
// On Windows a globally installed npm tool is a .cmd shim, and Node refuses to
// spawn a .cmd file without a shell. Rather than route arguments (file paths,
// which may contain spaces) through cmd.exe, the shim is traced back to the
// package it belongs to and the package's `bin` script runs under this same
// Node. Only if that fails does the .cmd shim run through a shell, with each
// argument quoted.
// ---------------------------------------------------------------------------

function pathDirs() {
  const raw = process.env.PATH ?? process.env.Path ?? ''
  return raw.split(path.delimiter).filter(Boolean)
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile()
  } catch {
    return false
  }
}

function binScript(pkgDir, tool) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
    if (pkg.name !== tool) return null
    const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[tool]
    if (!bin) return null
    const script = path.join(pkgDir, bin)
    return isFile(script) ? script : null
  } catch {
    return null
  }
}

/** How to run `tool`: `{ command, prefix, shell }`, or null if it is not on PATH. */
function locateTool(tool) {
  for (const dir of pathDirs()) {
    if (!IS_WINDOWS) {
      const exe = path.join(dir, tool)
      if (isFile(exe)) return { command: exe, prefix: [], shell: false }
      continue
    }
    const shim = ['.cmd', '.exe', '.bat'].map((ext) => path.join(dir, tool + ext)).find(isFile)
    if (!shim) continue
    if (shim.endsWith('.exe')) return { command: shim, prefix: [], shell: false }
    // npm puts a global tool's package at <prefix>/node_modules/<tool> beside its
    // shim, and a local one at <project>/node_modules/<tool> beside .bin/.
    for (const pkgDir of [path.join(dir, 'node_modules', tool), path.join(dir, '..', tool)]) {
      const script = binScript(pkgDir, tool)
      if (script) return { command: process.execPath, prefix: [script], shell: false }
    }
    return { command: shim, prefix: [], shell: true }
  }
  return null
}

function quoteForCmd(arg) {
  return `"${arg.replace(/"/g, '""')}"`
}

function run(tool, args, options = {}) {
  const { command, prefix, shell } = tool
  const finalArgs = [...prefix, ...args]
  if (shell) {
    return spawnSync([quoteForCmd(command), ...finalArgs.map(quoteForCmd)].join(' '), { shell: true, ...options })
  }
  return spawnSync(command, finalArgs, options)
}

function compareVersions(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  }
  return 0
}

function requireTool(name) {
  const tool = locateTool(name)
  if (!tool) fail([`lint.mjs: ${name} is not on PATH.`, `Install it with: ${INSTALL_HINT}`])
  const result = run(tool, ['--version'], { encoding: 'utf8' })
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(`${result.stdout ?? ''}`)
  if (result.status !== 0 || !match) {
    fail([`lint.mjs: could not read the version of ${name}.`, `Install it with: ${INSTALL_HINT}`])
  }
  const version = match.slice(1, 4).join('.')
  if (compareVersions(version, MIN_VERSIONS[name]) < 0) {
    fail([`lint.mjs: ${name} ${version} is older than the minimum ${MIN_VERSIONS[name]}.`, `Update it with: ${INSTALL_HINT}`])
  }
  return tool
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const opts = parseArgs(process.argv.slice(2))
const effectiveConfig = buildConfig(opts.userConfig)
if (opts.printConfig) {
  console.log(JSON.stringify(effectiveConfig, null, 2))
  process.exit(0)
}
const files = expandInputs(opts.inputs)
if (files.length === 0) fail(['lint.mjs: no Markdown files found.', usage()])

preflight(files, opts.allowDiscoveredConfig)

const lintTool = requireTool('markdownlint-cli2')
const prettierTool = opts.fix ? requireTool('prettier') : null

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markdown-lint-'))
const configFile = path.join(tempDir, 'config.json')
fs.writeFileSync(configFile, JSON.stringify(effectiveConfig, null, 2))
const cleanUp = () => fs.rmSync(tempDir, { recursive: true, force: true })

const lint = (extra) => run(lintTool, ['--config', configFile, ...extra, ...files], { stdio: 'inherit' })

let status
if (opts.fix) {
  // Prettier first: it rewrites table padding, and running it after the lint
  // would report positions that no longer exist. It is given only .md files; a
  // non-Markdown file would be reformatted as Markdown. `proseWrap` is
  // "preserve" by default in Prettier 3; never pass "always", which reflows
  // paragraphs and joins deliberately separate short lines.
  const markdownFiles = files.filter((f) => /\.md$/i.test(f))
  if (markdownFiles.length > 0) {
    run(prettierTool, ['--write', '--prose-wrap', 'preserve', '--log-level', 'warn', ...markdownFiles], { stdio: 'inherit' })
  }
  lint(['--fix'])
  // A second pass: --fix can leave findings that only appear once earlier ones
  // are repaired, and the report should describe the file as it now stands.
  status = lint([]).status
} else {
  status = lint([]).status
}

cleanUp()
process.exit(status ?? 2)
