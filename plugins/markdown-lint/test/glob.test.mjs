// rules/lib/glob.cjs: the path-glob matcher that `scope` and the `allow`-map keys are built on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { skillModule } from './helpers.mjs'

const { matchesAny } = skillModule('lib/glob.cjs')

const WORKING_CLAUDE = ['**/working/**', '**/claude/**']
const SHARED_NOTES = ['**/NOTES.shared.md']

const matching = [
  ['plain working/ segment', 'C:/proj/repo/working/x.md', WORKING_CLAUDE],
  ['nested under working/', 'C:/proj/repo/working/a/b/x.md', WORKING_CLAUDE],
  ['plain claude/ segment', 'C:/proj/repo/claude/notes/x.md', WORKING_CLAUDE],
  ['posix-form absolute path', '/c/proj/repo/working/x.md', WORKING_CLAUDE],
  ['literal filename glob', 'C:/home/shared/NOTES.shared.md', SHARED_NOTES],
]
const notMatching = [
  ['"networking" is not "working"', 'C:/proj/repo/networking/x.md', WORKING_CLAUDE],
  ['"working.md" is not a working/ segment', 'C:/proj/repo/working.md', WORKING_CLAUDE],
  ['"not-working" is not "working"', 'C:/proj/repo/not-working/x.md', WORKING_CLAUDE],
  ['".claude" is not "claude"', 'C:/home/someone/.claude/skills/x.md', WORKING_CLAUDE],
  ['no working/claude segment at all', 'C:/proj/repo/docs/adr/x.md', WORKING_CLAUDE],
  ['"NOTNOTES.shared.md" is not "NOTES.shared.md"', 'C:/x/NOTNOTES.shared.md', SHARED_NOTES],
]

for (const [desc, p, globs] of matching) {
  test(`matches: ${desc}`, () => assert.equal(matchesAny(p, globs), true))
}
for (const [desc, p, globs] of notMatching) {
  test(`does not match: ${desc}`, () => assert.equal(matchesAny(p, globs), false))
}

// glob.cjs compares case-insensitively on win32, matching that filesystem, and
// byte for byte elsewhere.
test(`case sensitivity follows the platform (${process.platform})`, () => {
  const expected = process.platform === 'win32'
  assert.equal(matchesAny('C:/PROJ/REPO/WORKING/X.md', WORKING_CLAUDE), expected)
})

test('an empty or absent glob list matches nothing', () => {
  assert.equal(matchesAny('C:/a/b.md', []), false)
  assert.equal(matchesAny('C:/a/b.md', undefined), false)
})

test('a list matches when any one glob does', () => {
  assert.equal(matchesAny('C:/a/working/b.md', ['**/nope/**', '**/working/**']), true)
})
