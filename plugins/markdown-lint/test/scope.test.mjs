// rules/lib/scope.cjs: the `scope` entry forms used by toc-required and toc-depth-hint.
//
// The golden fixtures under behaviour/skills/ cover the skill-reference entry end
// to end, but they cannot show that a file outside any skill folder is out of
// scope, or that the answer is the same however a path is written. The
// `withinFolderContaining` tests can: they build their own directory trees under
// the OS temporary directory, outside any skill, so that no ancestor holds a
// SKILL.md except the ones made here.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { EXAMPLE_CONFIG, FIXTURES_CONFIG, SHIPPING_CONFIG, parseJsonc, skillModule } from './helpers.mjs'

const { matchesScope, resolveScope, lineCount, clearMarkerCache } = skillModule('lib/scope.cjs')
const tocRules = skillModule('toc.cjs')
const depthHintRule = tocRules.find((r) => r.names.includes('toc-depth-hint'))
const requiredRule = tocRules.find((r) => r.names.includes('toc-required'))

const SKILL_ENTRY = { glob: '**/skills/**/*.md', exclude: ['**/SKILL.md'], longerThan: 100 }
// The shipping entry: the same, with its own heading threshold.
const SKILL_ENTRY_T = { ...SKILL_ENTRY, threshold: 2 }
const SCOPE = ['**/working/**', '**/claude/**', SKILL_ENTRY]
const SCOPE_T = ['**/working/**', '**/claude/**', SKILL_ENTRY_T]
const DEFAULT = 8

/** `n` lines, as markdownlint hands them over for a file ending in a newline. */
const file = (n) => [...Array.from({ length: n }, (_, i) => `line ${i + 1}`), '']
const resolve = (p, n, scope) => resolveScope(p, file(n), scope, DEFAULT)
const options = (ruleName) => (ruleName === 'toc-required' ? {} : { allowThreshold: false })

test('membership by glob, exclude and longerThan', () => {
  const cases = [
    // [description, path, line count, scope, expected]
    ['reference of 101 lines', 'C:/home/x/.claude/skills/s/ref.md', 101, SCOPE, true],
    ['reference of 100 lines', 'C:/home/x/.claude/skills/s/ref.md', 100, SCOPE, false],
    ['reference of 1 line', 'C:/home/x/.claude/skills/s/ref.md', 1, SCOPE, false],
    ['nested reference of 200 lines', 'C:/x/skills/s/references/deep/ref.md', 200, SCOPE, true],
    ['SKILL.md of 500 lines is excluded', 'C:/home/x/.claude/skills/s/SKILL.md', 500, SCOPE, false],
    ['SKILL.md excluded in a nested skills dir', 'C:/x/repo/.claude/skills/s/SKILL.md', 500, SCOPE, false],
    ['file named MY-SKILL.md is not SKILL.md', 'C:/x/skills/s/MY-SKILL.md', 150, SCOPE, true],
    ['long file outside any skills dir', 'C:/x/docs/adr/0001.md', 500, SCOPE, false],
    ['"myskills" is not "skills"', 'C:/x/myskills/s/ref.md', 500, SCOPE, false],
    ['non-markdown file under skills/', 'C:/x/skills/s/ref.txt', 500, SCOPE, false],
    ['working/ keeps no length threshold', 'C:/x/working/a.md', 3, SCOPE, true],
    ['claude/ keeps no length threshold', 'C:/x/claude/a.md', 3, SCOPE, true],
    ['working/ SKILL.md is in scope via the plain glob', 'C:/x/working/SKILL.md', 3, SCOPE, true],
    ['a skill dir under working/ is in scope at any length', 'C:/x/working/skills/s/ref.md', 3, SCOPE, true],
    ['glob only', 'C:/x/skills/s/ref.md', 3, [{ glob: '**/skills/**/*.md' }], true],
    ['exclude only', 'C:/x/skills/s/SKILL.md', 3, [{ glob: '**/skills/**/*.md', exclude: ['**/SKILL.md'] }], false],
    ['longerThan: 0 puts a 1-line file in scope', 'C:/x/skills/s/ref.md', 1, [{ glob: '**/*.md', longerThan: 0 }], true],
    ['longerThan: 0 leaves an empty file out', 'C:/x/skills/s/ref.md', 0, [{ glob: '**/*.md', longerThan: 0 }], false],
  ]
  for (const [desc, p, n, scope, expected] of cases) {
    assert.equal(matchesScope(p, file(n), scope), expected, `${desc} (${p}, ${n} lines)`)
  }
})

test('an entry restrictions belong to that entry alone', () => {
  assert.equal(matchesScope('C:/x/skills/s/SKILL.md', file(5), ['**/skills/**', SKILL_ENTRY]), true)
})

test('no scope restricts nothing; an empty one admits nothing', () => {
  assert.equal(matchesScope('C:/x/a.md', file(5), undefined), true)
  assert.equal(matchesScope('C:/x/a.md', file(5), []), false)
})

test('line counting ignores the trailing empty element', () => {
  assert.equal(lineCount(['a', 'b', '']), 2)
  assert.equal(lineCount(['a', 'b']), 2)
  assert.equal(lineCount(['']), 0)
  assert.equal(lineCount([]), 0)
})

// `resolveScope` returns the lowest threshold among the matching entries; an
// entry without one contributes the rule-level default, and an entry that does
// not match contributes nothing.
test('heading threshold: the lowest matching entry wins', () => {
  const cases = [
    // [description, path, line count, scope, expected { inScope, threshold }]
    ['skills entry lowers the threshold to 2', 'C:/x/skills/s/ref.md', 284, SCOPE_T, { inScope: true, threshold: 2 }],
    ['skills entry at the 100-line limit is out of scope', 'C:/x/skills/s/ref.md', 100, SCOPE_T, { inScope: false, threshold: DEFAULT }],
    ['SKILL.md is out of scope whatever its threshold', 'C:/x/skills/s/SKILL.md', 500, SCOPE_T, { inScope: false, threshold: DEFAULT }],
    ['plain working/ glob keeps the rule-level default', 'C:/x/working/a.md', 3, SCOPE_T, { inScope: true, threshold: DEFAULT }],
    ['plain claude/ glob keeps the rule-level default', 'C:/x/claude/a.md', 3, SCOPE_T, { inScope: true, threshold: DEFAULT }],
    ['working/ AND skills entry: lowest wins', 'C:/x/working/skills/s/ref.md', 150, SCOPE_T, { inScope: true, threshold: 2 }],
    ['lowest wins whatever the entry order', 'C:/x/working/skills/s/ref.md', 150, [SKILL_ENTRY_T, '**/working/**'], { inScope: true, threshold: 2 }],
    ['a short file in working/skills/ is not lowered by the unmatched entry', 'C:/x/working/skills/s/ref.md', 50, SCOPE_T, { inScope: true, threshold: DEFAULT }],
    ['an entry without a threshold contributes the default', 'C:/x/skills/s/ref.md', 150, [{ glob: '**/skills/**/*.md' }], { inScope: true, threshold: DEFAULT }],
    ['an entry may raise the threshold on its own', 'C:/x/skills/s/ref.md', 150, [{ glob: '**/skills/**/*.md', threshold: 12 }], { inScope: true, threshold: 12 }],
    ['a plain glob caps an entry that raised it', 'C:/x/working/skills/s/ref.md', 150, ['**/working/**', { glob: '**/skills/**/*.md', threshold: 12 }], { inScope: true, threshold: DEFAULT }],
    ['two matching entries: the lower of 5 and 3', 'C:/x/skills/s/ref.md', 150, [{ glob: '**/*.md', threshold: 5 }, { glob: '**/skills/**', threshold: 3 }], { inScope: true, threshold: 3 }],
    ['no scope: default threshold, in scope', 'C:/x/a.md', 3, undefined, { inScope: true, threshold: DEFAULT }],
    ['empty scope: out of scope', 'C:/x/a.md', 3, [], { inScope: false, threshold: DEFAULT }],
  ]
  for (const [desc, p, n, scope, expected] of cases) {
    assert.deepEqual(resolve(p, n, scope), expected, `${desc} (${p}, ${n} lines)`)
  }
})

test('threshold does not change membership', () => {
  assert.equal(matchesScope('C:/x/skills/s/ref.md', file(150), SCOPE_T), true)
  assert.equal(matchesScope('C:/x/skills/s/ref.md', file(100), SCOPE_T), false)
})

test('a misspelt or wrongly typed key throws rather than widening the scope', () => {
  for (const bad of [
    { glob: '**/*.md', longerthan: 100 },
    { glob: '**/*.md', longerThan: '100' },
    { glob: '**/*.md', threshold: '2' },
    { glob: '**/*.md', threshold: 2.5 },
    { glob: '**/*.md', threshold: 0 },
    { glob: '**/*.md', threshold: -1 },
    { glob: '**/*.md', threshold: null },
    { glob: '**/*.md', Threshold: 2 },
    { glob: '**/*.md', exclude: '**/SKILL.md' },
    { exclude: ['**/SKILL.md'] },
    42,
  ]) {
    assert.throws(() => matchesScope('C:/x/a.md', file(5), [bad]), Error, JSON.stringify(bad))
  }
})

test('a bad entry throws even when an earlier entry already matches', () => {
  assert.throws(
    () => resolveScope('C:/x/a.md', file(5), ['**/*.md', { glob: '**/*.md', threshold: '2' }], DEFAULT),
    Error,
  )
})

// A rule with no heading count (toc-depth-hint) passes `allowThreshold: false`: a
// `threshold` key in its scope then throws, even behind a matching entry, while
// entries without one are unaffected and the default allows the key.
test('allowThreshold: false rejects a threshold key', () => {
  const NO_THRESHOLD = { allowThreshold: false }
  assert.throws(
    () => resolveScope('C:/x/skills/s/ref.md', file(150), ['**/working/**', SKILL_ENTRY_T], DEFAULT, NO_THRESHOLD),
    /threshold/,
  )
  assert.throws(
    () => resolveScope('C:/x/a.md', file(5), ['**/*.md', { glob: '**/*.md', threshold: 2 }], DEFAULT, NO_THRESHOLD),
    /threshold/,
  )
  assert.deepEqual(resolveScope('C:/x/skills/s/ref.md', file(150), SCOPE, DEFAULT, NO_THRESHOLD), {
    inScope: true,
    threshold: DEFAULT,
  })
  assert.deepEqual(resolveScope('C:/x/skills/s/ref.md', file(150), SCOPE_T, DEFAULT), { inScope: true, threshold: 2 })
})

test('the rules wire allowThreshold: toc-depth-hint rejects threshold, toc-required accepts it', () => {
  const ruleParams = (scope) => ({ name: 'C:/x/skills/s/ref.md', lines: file(150), config: { scope } })
  assert.throws(() => depthHintRule.function(ruleParams([SKILL_ENTRY_T]), () => {}), /threshold/)
  assert.doesNotThrow(() => depthHintRule.function(ruleParams([SKILL_ENTRY]), () => {}))
  assert.doesNotThrow(() => requiredRule.function(ruleParams([SKILL_ENTRY_T]), () => {}))
})

// ---------------------------------------------------------------------------
// withinFolderContaining. A file is in scope when its own directory or an
// ancestor holds a file of that name, checked on disk. The skill-reference entry
// uses it with `SKILL.md`, so the answer cannot depend on how a path is written.
// That matters because a skills folder is often reached through a link, and a
// file linted by its real path has no `skills` segment for a glob to match. Only
// the markers are created; the .md files named in the cases need not exist,
// because the check reads directories, not the file.
// ---------------------------------------------------------------------------

const MARKED = { withinFolderContaining: 'SKILL.md', exclude: ['**/SKILL.md'], longerThan: 100, threshold: 2 }
const MARKED_NO_THRESHOLD = { withinFolderContaining: 'SKILL.md', exclude: ['**/SKILL.md'], longerThan: 100 }

let root
const mkdir = (rel) => fs.mkdirSync(`${root}/${rel}`, { recursive: true })
const touch = (rel, name, content = '') => {
  mkdir(rel)
  fs.writeFileSync(`${root}/${rel}/${name}`, content)
}

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdlint-scope-')).replace(/\\/g, '/')
  // A skill with a deep reference folder, a skill whose reference sits beside its
  // marker, a `skills` folder with no marker, a plain folder, a marker that is a
  // directory, a differently named marker, and a skill under a folder name that
  // has no `skills` segment.
  touch('skill-a', 'SKILL.md')
  mkdir('skill-a/reference/deep/deeper')
  touch('skill-b', 'SKILL.md')
  mkdir('skills/not-a-skill/reference')
  mkdir('plain/docs')
  mkdir('plain/reference')
  mkdir('dir-marker/SKILL.md')
  touch('named', 'MARKER.txt')
  mkdir('library-store/s/reference')
  touch('library-store/s', 'SKILL.md')
})

after(() => fs.rmSync(root, { recursive: true, force: true }))

test('withinFolderContaining: membership against real trees', () => {
  const IN = { inScope: true, threshold: 2 }
  const OUT = { inScope: false, threshold: DEFAULT }
  const AT_DEFAULT = { inScope: true, threshold: DEFAULT }
  const cases = [
    // [description, path, line count, scope, expected { inScope, threshold }]
    ['ancestor marker: 101 lines is in scope', `${root}/skill-a/reference/ref.md`, 101, [MARKED], IN],
    ['ancestor marker: 100 lines is out', `${root}/skill-a/reference/ref.md`, 100, [MARKED], OUT],
    ['ancestor marker: 1 line is out', `${root}/skill-a/reference/ref.md`, 1, [MARKED], OUT],
    ['marker several levels up', `${root}/skill-a/reference/deep/deeper/ref.md`, 200, [MARKED], IN],
    ['the SKILL.md itself is excluded', `${root}/skill-a/SKILL.md`, 500, [MARKED], OUT],
    ['a nested SKILL.md is excluded too', `${root}/skill-a/reference/deep/SKILL.md`, 500, [MARKED], OUT],
    ["marker in the file's own directory", `${root}/skill-b/ref.md`, 101, [MARKED], IN],
    ['no marker anywhere up the tree', `${root}/plain/docs/ref.md`, 500, [MARKED], OUT],
    ['a folder named skills with no SKILL.md is out', `${root}/skills/not-a-skill/reference/ref.md`, 500, [MARKED], OUT],
    ['a directory called SKILL.md is not a marker', `${root}/dir-marker/ref.md`, 500, [MARKED], OUT],
    ['a different file name is not the marker', `${root}/named/ref.md`, 500, [MARKED], OUT],
    ['the marker name is configurable', `${root}/named/ref.md`, 500, [{ withinFolderContaining: 'MARKER.txt' }], AT_DEFAULT],
    ['marker alone: short files are in scope', `${root}/skill-a/reference/ref.md`, 3, [{ withinFolderContaining: 'SKILL.md' }], AT_DEFAULT],
    ['marker alone: SKILL.md is in scope without an exclude', `${root}/skill-a/SKILL.md`, 3, [{ withinFolderContaining: 'SKILL.md' }], AT_DEFAULT],
    // glob AND marker
    ['glob and marker: both satisfied', `${root}/skill-a/reference/ref.md`, 3, [{ glob: '**/reference/**/*.md', withinFolderContaining: 'SKILL.md' }], AT_DEFAULT],
    ['glob and marker: marker without glob', `${root}/skill-a/deep/ref.md`, 3, [{ glob: '**/reference/**/*.md', withinFolderContaining: 'SKILL.md' }], OUT],
    ['glob and marker: glob without marker', `${root}/plain/reference/ref.md`, 3, [{ glob: '**/reference/**/*.md', withinFolderContaining: 'SKILL.md' }], OUT],
    // the marker entry beside a plain glob: either puts the file in scope
    ['a plain glob still admits a file the marker entry rejects', `${root}/plain/docs/ref.md`, 3, ['**/plain/**', MARKED], AT_DEFAULT],
    ['the marker entry lowers the threshold beside a plain glob', `${root}/skill-a/ref.md`, 150, ['**/skill-a/**', MARKED], IN],
  ]
  for (const [desc, p, n, scope, expected] of cases) {
    assert.deepEqual(resolve(p, n, scope), expected, `${desc} (${p}, ${n} lines)`)
  }
})

// A marker only in the file's own directory would still pass the cases above that
// put the marker beside the file; these put it several levels up only.
test('withinFolderContaining looks at ancestors, not only the file own folder', () => {
  assert.equal(resolve(`${root}/skill-a/reference/deep/deeper/ref.md`, 150, [MARKED]).inScope, true)
  assert.equal(resolve(`${root}/skill-a/reference/deep/ref.md`, 150, [MARKED]).inScope, true)
})

test('the result does not depend on how the same file is written', () => {
  const longNoToc = ['# Title', ...Array.from({ length: 149 }, (_, i) => (i % 10 === 0 ? `## Heading ${i}` : `line ${i}`)), '']
  const errorsFor = (name, rule) => {
    let count = 0
    rule.function({ name, lines: longNoToc, config: { scope: [MARKED] } }, () => count++)
    return count
  }
  const cwd = process.cwd()
  try {
    process.chdir(`${root}/skill-a`)
    assert.equal(errorsFor('reference/ref.md', requiredRule), 1, 'relative path inside a marked folder')
    assert.equal(errorsFor(`${root}/skill-a/reference/ref.md`, requiredRule), 1, 'absolute path inside a marked folder')
    process.chdir(`${root}/plain`)
    assert.equal(errorsFor('docs/ref.md', requiredRule), 0, 'relative path outside a marked folder')
  } finally {
    process.chdir(cwd)
  }
})

test('a marker created after a negative lookup is seen once the cache is cleared', () => {
  mkdir('late/reference')
  assert.equal(resolve(`${root}/late/reference/ref.md`, 150, [MARKED]).inScope, false)
  touch('late', 'SKILL.md')
  clearMarkerCache()
  assert.equal(resolve(`${root}/late/reference/ref.md`, 150, [MARKED]).inScope, true)
})

test('withinFolderContaining validation: a bare file name, and a glob or a marker', () => {
  for (const bad of [
    { withinFolderContaining: '' },
    { withinFolderContaining: 'a/SKILL.md' },
    { withinFolderContaining: 'a\\SKILL.md' },
    { withinFolderContaining: '/SKILL.md' },
    { withinFolderContaining: '.' },
    { withinFolderContaining: '..' },
    { withinFolderContaining: 42 },
    { withinFolderContaining: null },
    { withinFolderContaining: ['SKILL.md'] },
    { withinfoldercontaining: 'SKILL.md' },
    { glob: 42, withinFolderContaining: 'SKILL.md' },
    { glob: null, withinFolderContaining: 'SKILL.md' },
    { exclude: ['**/SKILL.md'], longerThan: 100, threshold: 2 },
    { longerThan: 100 },
    {},
  ]) {
    assert.throws(() => matchesScope(`${root}/skill-a/ref.md`, file(5), [bad]), Error, JSON.stringify(bad))
  }
  assert.throws(
    () => resolveScope(`${root}/skill-a/ref.md`, file(5), [{ withinFolderContaining: 'SKILL.md' }, { withinFolderContaining: 'a/b' }], DEFAULT),
    Error,
    'bad marker entry behind a matching one',
  )
})

test('toc-depth-hint rejects threshold on a marker entry and accepts it without', () => {
  const markerParams = (entry) => ({ name: `${root}/skill-a/ref.md`, lines: file(150), config: { scope: [entry] } })
  assert.throws(() => depthHintRule.function(markerParams(MARKED), () => {}), /threshold/)
  assert.doesNotThrow(() => depthHintRule.function(markerParams({ withinFolderContaining: 'SKILL.md' }), () => {}))
})

// The shipping and fixtures configs. Each rule must carry exactly one marker
// entry, and it must give the same answers as the hand-built MARKED above on
// trees whose path text would defeat a glob: `library-store` has no `skills`
// segment, and `skills` has no marker. Only that entry is applied, because a
// plain `**/claude/**` glob in the config matches wherever the temporary
// directory happens to sit.
for (const [label, configPath] of [
  ['shipping', SHIPPING_CONFIG],
  ['fixtures', FIXTURES_CONFIG],
]) {
  for (const ruleName of ['toc-required', 'toc-depth-hint']) {
    test(`${label} config, ${ruleName}: the one SKILL.md marker entry behaves as the hand-built one`, () => {
      const config = parseJsonc(fs.readFileSync(configPath, 'utf8'), [], { allowTrailingComma: true })
      const entries = config.config[ruleName].scope.filter(
        (e) => typeof e === 'object' && e !== null && 'withinFolderContaining' in e,
      )
      assert.deepEqual(entries, [ruleName === 'toc-required' ? MARKED : MARKED_NO_THRESHOLD])
      const cases = [
        // [description, path, line count, in scope?]
        ['marker store without a skills segment: 101 lines', `${root}/library-store/s/reference/ref.md`, 101, true],
        ['marker store without a skills segment: 100 lines', `${root}/library-store/s/reference/ref.md`, 100, false],
        ['marker store: SKILL.md is excluded', `${root}/library-store/s/SKILL.md`, 500, false],
        ['marker store: a nested SKILL.md is excluded', `${root}/library-store/s/reference/SKILL.md`, 500, false],
        ['a skills folder with no SKILL.md', `${root}/skills/not-a-skill/reference/ref.md`, 500, false],
        ['a plain folder', `${root}/plain/docs/ref.md`, 500, false],
      ]
      for (const [desc, p, n, expected] of cases) {
        const actual = resolveScope(p, file(n), entries, DEFAULT, options(ruleName))
        assert.equal(actual.inScope, expected, `${desc} (${p}, ${n} lines)`)
        if (expected && ruleName === 'toc-required') assert.equal(actual.threshold, 2, desc)
      }
    })
  }
}

// The example config's glob entries. Matching ignores case on Windows, so
// `**/notes/**` matches a folder named `Notes` there and only there. A SKILL.md
// under such a folder must stay out of scope, though its other documents are in
// scope wherever the glob matches. The paths need not exist: no marker entry is
// applied.
for (const ruleName of ['toc-required', 'toc-depth-hint']) {
  test(`example config, ${ruleName}: glob entries`, () => {
    const example = parseJsonc(fs.readFileSync(EXAMPLE_CONFIG, 'utf8'), [], { allowTrailingComma: true })
    const globEntries = example[ruleName].scope.filter(
      (e) => typeof e === 'string' || (typeof e === 'object' && e !== null && !('withinFolderContaining' in e)),
    )
    assert.ok(globEntries.length > 0, 'the example config has no glob entries; the cases below prove nothing')
    const caseInsensitive = process.platform === 'win32'
    const cases = [
      ['SKILL.md under a Notes folder is excluded', 'C:/x/Projects/Notes/repo/plugins/p/skills/s/SKILL.md', false],
      ['another document under a Notes folder: in scope only where matching ignores case', 'C:/x/Projects/Notes/repo/README.md', caseInsensitive],
      ['SKILL.md under a notes folder is excluded', 'C:/x/projects/notes/repo/plugins/p/skills/s/SKILL.md', false],
      ['another document under a notes folder stays in scope', 'C:/x/projects/notes/repo/README.md', true],
      ['SKILL.md under a plans folder is excluded', 'C:/x/repo/plans/s/SKILL.md', false],
      ['another document under a plans folder stays in scope', 'C:/x/repo/plans/plan.md', true],
    ]
    for (const [desc, p, expected] of cases) {
      const actual = resolveScope(p, file(500), globEntries, DEFAULT, options(ruleName))
      assert.equal(actual.inScope, expected, `${desc} (${p})`)
    }
  })
}

// A real file reached by two spellings of one path: a skills folder that is a link
// to the real folder. A glob sees different text for the same file; the marker
// check sees one file. The answer must match, and be the one the line count gives.
test('a file reached through a directory link gives the same answer by either path', (t) => {
  mkdir('real-store/s/reference')
  touch('real-store/s', 'SKILL.md')
  const body = `${Array.from({ length: 120 }, (_, i) => `line ${i + 1}`).join('\n')}\n`
  touch('real-store/s/reference', 'long.md', body)
  mkdir('linked')
  try {
    fs.symlinkSync(`${root}/real-store`, `${root}/linked/skills`, 'junction')
  } catch (error) {
    t.skip(`cannot create a directory link here: ${error.code}`)
    return
  }
  const realPath = `${root}/real-store/s/reference/long.md`
  const linkPath = `${root}/linked/skills/s/reference/long.md`
  assert.ok(!realPath.includes('/skills/'), 'the real path has no skills segment, or this case proves nothing')
  assert.ok(linkPath.includes('/skills/'), 'the linked path has a skills segment')
  const lines = fs.readFileSync(realPath, 'utf8').split('\n')
  assert.ok(lineCount(lines) > 100)
  for (const p of [linkPath, realPath]) {
    clearMarkerCache()
    assert.deepEqual(resolveScope(p, lines, [MARKED], DEFAULT), { inScope: true, threshold: 2 }, p)
  }
})
