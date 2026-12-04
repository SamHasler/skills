import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changelogSection, parseTag } from './release.mjs'

const changelog = ['# Changelog', '', '## 0.3.0', '', '### Minor Changes', '', '- abc1234: New thing.', '', '## 0.2.3', '', '### Patch Changes', '', '- def5678: Old fix.', ''].join('\n')

test('changelogSection returns the lines under the version heading, up to the next one', () => {
  assert.equal(changelogSection(changelog, '0.3.0'), '### Minor Changes\n\n- abc1234: New thing.\n')
})

test('changelogSection reads the last version to the end of the file', () => {
  assert.equal(changelogSection(changelog, '0.2.3'), '### Patch Changes\n\n- def5678: Old fix.\n')
})

test('changelogSection reads a changelog with CRLF line endings', () => {
  assert.equal(changelogSection(changelog.replace(/\n/g, '\r\n'), '0.3.0'), '### Minor Changes\n\n- abc1234: New thing.\n')
})

test('changelogSection returns null for a version with no heading', () => {
  assert.equal(changelogSection(changelog, '0.4.0'), null)
})

test('changelogSection does not match a version that only starts the same', () => {
  assert.equal(changelogSection('## 0.3.0-beta\n\n- x\n', '0.3.0'), null)
})

test('parseTag splits a tag at its last @', () => {
  assert.deepEqual(parseTag('reference-points@0.3.0'), { plugin: 'reference-points', version: '0.3.0' })
  assert.deepEqual(parseTag('@scope/name@1.0.0'), { plugin: '@scope/name', version: '1.0.0' })
})

test('parseTag returns null for a tag without a plugin name', () => {
  assert.equal(parseTag('v1.0.0'), null)
  assert.equal(parseTag('@1.0.0'), null)
})
