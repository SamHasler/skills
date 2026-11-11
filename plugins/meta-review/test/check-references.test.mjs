import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/check-references.mjs', import.meta.url))
const BRIEF = fileURLToPath(new URL('./fixtures/brief/SKILL.md', import.meta.url))
const NOTES = fileURLToPath(new URL('./fixtures/brief/notes', import.meta.url))

function run(args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { status: result.status, output: JSON.parse(result.stdout) }
}

test('lists missing references and repository-relative ones, and exits 1', () => {
  const { status, output } = run([BRIEF])
  assert.equal(status, 1)
  assert.deepEqual(output.missingFolders, [])
  assert.equal(output.unresolved.length, 1)
  const [entry] = output.unresolved
  assert.equal(basename(entry.file), 'SKILL.md')
  assert.deepEqual([...entry.missing].sort(), ['notes/gone.md', 'rules.md'])
  assert.deepEqual(entry.maybeRepository, ['docs/style/guide.md'])
})

test('a folder whose references all resolve exits 0', () => {
  const { status, output } = run([NOTES])
  assert.equal(status, 0)
  assert.deepEqual(output.unresolved, [])
})

test('a dependency folder that does not exist is reported and exits 1', () => {
  const { status, output } = run([NOTES, `${NOTES}-missing`])
  assert.equal(status, 1)
  assert.deepEqual(output.missingFolders, [`${NOTES}-missing`])
})
