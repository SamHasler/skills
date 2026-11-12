// The golden findings: markdownlint-cli2 over both fixture corpora with the one
// discovered config in test/fixtures, compared with test/expected/findings.txt.
//
//   UPDATE_GOLDEN=1 node --test plugins/markdown-lint/test/golden.test.mjs   # re-bless the golden file
//
// rules/ holds fixtures inherited from the first implementation's golden
// output, proving no regression. behaviour/ holds fixtures for what rules/ cannot
// reach: code spans, the link-target allow map and in-rule `scope`.
//
// The run uses test/fixtures/.markdownlint-cli2.jsonc as a DISCOVERED config, not
// one passed with --config. cli2 deep-merges only a discovered config's `config`
// key; `customRules` and `outputFormatters` are replaced wholesale, and a
// discovered config beats an explicit --config for files under it. Running from
// test/fixtures keeps discovery bounded to that one config. Run from anywhere
// higher and cli2 would also discover the shipping config, leaking its built-in
// rules into what is meant to be a closed corpus.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { FIXTURES, GOLDEN, lf, runCli2 } from './helpers.mjs'

const FILES = [
  'behaviour/01-code-span-single-backtick.md',
  'behaviour/02-code-span-double-backtick.md',
  'behaviour/03-nested-code-span-real-link.md',
  'behaviour/04-split-code-span-line-range.md',
  'behaviour/05-unclosed-backtick.md',
  'behaviour/06-allowlist-exact.md',
  'behaviour/07-allowlist-wildcard.md',
  'behaviour/08-unrelated-code-span-plus-broken-link.md',
  'behaviour/09-table-pipe-style.md',
  'behaviour/10-table-duplicate-separator.md',
  'behaviour/11-anchor-target.md',
  'behaviour/12-anchor-links.md',
  'behaviour/13-anchor-toc.md',
  'behaviour/in-scope/toc-required.md',
  'behaviour/in-scope/toc-depth-hint.md',
  'behaviour/out-of-scope/toc-required.md',
  'behaviour/out-of-scope/toc-depth-hint.md',
  'behaviour/skills/demo/reference-over-100.md',
  'behaviour/skills/demo/reference-exactly-100.md',
  'behaviour/skills/demo/SKILL.md',
  'behaviour/skills/demo/reference-opted-out.md',
  'behaviour/skills/demo-depth/reference-over-100.md',
  'behaviour/skills/demo-depth/reference-exactly-100.md',
  'behaviour/skills/demo-depth/SKILL.md',
  'behaviour/skills/few-headings/reference-two-headings.md',
  'behaviour/skills/few-headings/reference-one-heading.md',
  'behaviour/in-scope/toc-required-few-headings.md',
  'rules/01-flat-toc.md',
  'rules/02-order-and-gap.md',
  'rules/03-separators.md',
  'rules/04-anchors.md',
  'rules/05-short-no-toc.md',
  'rules/06-opted-out.md',
  'rules/07-long-no-toc.md',
  'rules/08-line-refs.md',
  'rules/09-tables.md',
]

/** The report with the version banner and the indented detail lines removed. */
function actualReport() {
  const result = runCli2(FILES, { cwd: FIXTURES })
  assert.ok(result.status !== null, `markdownlint-cli2 did not run: ${result.error}`)
  const lines = lf(`${result.stdout}${result.stderr}`)
    .split('\n')
    .filter((line) => !/^(markdownlint-cli2 v| {8})/.test(line))
  return `${lines.join('\n').trimEnd()}\n`
}

test('findings match the golden file', () => {
  const actual = actualReport()
  if (process.env.UPDATE_GOLDEN === '1') {
    fs.writeFileSync(GOLDEN, actual)
    return
  }
  assert.equal(actual, lf(fs.readFileSync(GOLDEN, 'utf8')))
})

test('the golden file holds the 40 findings it is meant to', () => {
  const golden = lf(fs.readFileSync(GOLDEN, 'utf8'))
  assert.match(golden, /^40 finding\(s\)|\n40 finding\(s\)/)
})
