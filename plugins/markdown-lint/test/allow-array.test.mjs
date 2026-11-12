// link-target's `allow` option in its plain-array form, which applies to every
// file. No fixture exercises it: the fixtures config uses the map form, so this
// runs the rule directly on synthetic input.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { SKILL_ROOT, TEST_DIR, skillModule } from './helpers.mjs'

const linkTarget = skillModule('links.cjs').find((r) => r.names.includes('link-target'))
assert.ok(linkTarget, 'link-target rule not found in rules/links.cjs exports')

const run = (params) => {
  const errors = []
  linkTarget.function(params, (e) => errors.push(e))
  return errors
}

const lines = [
  '# doc',
  '',
  '[allowed](exact-fictional.md)',
  '[also allowed](examples/foo.md)',
  '[not allowed](not-allowed.md)',
]

test('array-form allow suppresses the allowed targets whichever file is linted', () => {
  const config = { allow: ['exact-fictional.md', 'examples/*.md'] }
  for (const name of [path.join(TEST_DIR, 'allow-array.test.mjs'), path.join(SKILL_ROOT, 'SKILL.md')]) {
    const targets = run({ name, lines, config }).map((e) => e.context)
    assert.deepEqual(targets, ['not-allowed.md'], name)
  }
})

test('without an allow config every missing target reports', () => {
  const errors = run({ name: path.join(TEST_DIR, 'allow-array.test.mjs'), lines, config: {} })
  assert.equal(errors.length, 3)
})
