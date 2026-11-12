// Drift guard: toc-depth-hint is meant to FOLLOW toc-required's `scope`, but a
// custom rule cannot read another rule's `params.config`, so each carries its own
// copy of the same globs. This checks the comparison within each config that holds
// both rules (the shipped default, the example user config and the fixtures config)
// and fails unless the two copies agree on everything both rules use: string entries, and `glob`,
// `withinFolderContaining`, `exclude` and `longerThan` of object entries.
// `threshold` belongs to toc-required alone (toc-depth-hint has no heading count
// and rejects the key), so it is ignored in that comparison.
//
// The shipped and fixtures configs differ on purpose: the fixtures config scopes
// its globs to the fixture folders and turns most built-in rules off. Only the
// skill-reference entry (the one with `withinFolderContaining`) must match between
// them, `threshold` included. The golden file exercises only the fixtures copy,
// so without that check a change to a value on the shipped entry alone, such as its
// heading `threshold`, would leave every test green. The example config's
// skill-reference entry is held to the shipped one too, so the example does not
// mislead anyone who copies it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { EXAMPLE_CONFIG, FIXTURES_CONFIG, SHIPPING_CONFIG, parseJsonc } from './helpers.mjs'

const load = (file) => {
  const errors = []
  const config = parseJsonc(fs.readFileSync(file, 'utf8'), errors, { allowTrailingComma: true })
  assert.deepEqual(errors, [], `could not parse ${file}`)
  return config
}

// The shipped and fixtures files are markdownlint-cli2 configs, with the rules under
// `config`; the example is a user config, which is the rules alone.
const scopeOf = (config, ruleName, where) => {
  const ruleConfig = (config.config ?? config)[ruleName]
  assert.ok(ruleConfig !== undefined, `${ruleName} is not configured in ${where}`)
  assert.ok(Array.isArray(ruleConfig.scope), `${ruleName} has no \`scope\` array in ${where}`)
  return ruleConfig.scope
}

// What both rules use of a scope entry: the string itself, or an object reduced to
// the keys they share (keys that are absent stay absent).
const SHARED_KEYS = ['glob', 'withinFolderContaining', 'exclude', 'longerThan']
const shared = (entry) =>
  typeof entry === 'object' && entry !== null
    ? Object.fromEntries(SHARED_KEYS.filter((k) => k in entry).map((k) => [k, entry[k]]))
    : entry

// Only the marker entries: the fixtures config has glob entries of its own.
const markerEntries = (scope) => scope.filter((e) => typeof e === 'object' && e !== null && 'withinFolderContaining' in e)

for (const [label, file] of [
  ['shipped', SHIPPING_CONFIG],
  ['example', EXAMPLE_CONFIG],
  ['fixtures', FIXTURES_CONFIG],
]) {
  test(`toc-depth-hint.scope follows toc-required.scope in the ${label} config`, () => {
    const config = load(file)
    const required = scopeOf(config, 'toc-required', `the ${label} config`)
    const depthHint = scopeOf(config, 'toc-depth-hint', `the ${label} config`)
    assert.deepEqual(depthHint.map(shared), required.map(shared))
  })
}

for (const ruleName of ['toc-required', 'toc-depth-hint']) {
  test(`${ruleName}: the skill-reference entry is the same in the shipped, example and fixtures configs`, () => {
    const shipped = markerEntries(scopeOf(load(SHIPPING_CONFIG), ruleName, 'the shipped config'))
    const example = markerEntries(scopeOf(load(EXAMPLE_CONFIG), ruleName, 'the example config'))
    const fixtures = markerEntries(scopeOf(load(FIXTURES_CONFIG), ruleName, 'the fixtures config'))
    assert.equal(shipped.length, 1, 'the shipped config must have exactly one skill-reference entry; the comparison is vacuous otherwise')
    assert.deepEqual(example, shipped)
    assert.deepEqual(fixtures, shipped)
  })
}
