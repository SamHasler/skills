import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { toYaml } from '../skills/meta-review/scripts/front-matter.mjs'
import {
  EXPLORE_EVERY,
  assemble,
  backtest,
  buildStats,
  decideAll,
  decidePosition,
  diffPanels,
  lastChainIds,
  loadSelectionRuns,
  positionOf,
  sectionWeight,
  selectionReport,
} from '../skills/meta-review/scripts/select-panel.mjs'

const SCORE = fileURLToPath(new URL('../skills/meta-review/scripts/score-judges.mjs', import.meta.url))
const TMP = mkdtempSync(join(tmpdir(), 'select-panel-'))
after(() => rmSync(TMP, { recursive: true, force: true }))

const groupOf = (n) => (['review-commit-message', 'commit-message'].includes(n) ? 'message' : 'code')

// ---------- fixture runs

let seq = 0
// Writes one run folder under a fresh root of its own unless `root` is given. judges: [{ name, tokens }];
// comments: [{ c, section, judges, disp, verdict, severity }].
function makeRun({ root, ticket = 'T1', round = 1, tree = 't1', judges, comments = [], evidence = 'triage', started, mode = 'auto', panel = 'quick', escaped = [] }) {
  seq++
  const base = root ?? join(TMP, `r${seq}`)
  const slug = 'slug'
  const name = `meta-review-${ticket}-${slug}-abc123${seq}-${round}`
  const dir = join(base, name)
  mkdirSync(dir, { recursive: true })
  const jl = judges.map((j, i) => ({ j: i + 1, name: j.name, kind: 'skill', group: groupOf(j.name), model: null, tier: 'standard', tokens: j.tokens ?? null, status: 'ok', transcript: 'clean', comments: 0 }))
  const mr = {
    schema: 'meta-review/1',
    run: { ticket, slug, sha: 'abc1234', round, folder: name },
    mode,
    started: started ?? new Date(Date.UTC(2026, 0, 1) + seq * 60000).toISOString().replace('.000Z', 'Z'),
    reviewed: { tree, diff: { files: 1, insertions: 1, deletions: 0 } },
    panel,
    judges: jl,
    tokens: { judges: 0, total: jl.reduce((a, j) => a + (j.tokens ?? 0), 0) },
  }
  writeFileSync(join(dir, 'meta-review.md'), `---\n${toYaml(mr)}---\n\n# Meta-review\n`)
  const sections = {}
  for (const c of comments) (sections[c.section ?? 'Suggestion'] ??= []).push(c)
  writeFileSync(
    join(dir, 'aggregate-by-priority.md'),
    Object.entries(sections)
      .map(([s, cs]) => `## ${s}\n\n${cs.map((c) => `<a id="${c.c}"></a>\n\n### ${c.c} — title\n`).join('\n')}`)
      .join('\n'),
  )
  const jn = Object.fromEntries(jl.map((j) => [j.name, j.j]))
  if (evidence === 'triage' || evidence === 'both') {
    const rows = comments
      .filter((c) => c.disp)
      .map((c) => `| [${c.c}](aggregate-by-priority.md#${c.c}) | ${c.judges.map((n) => `[J${jn[n]} ${n}](J${jn[n]}-${n}.md)`).join('<br>')} | ${c.disp} | — | reason | main session |`)
      .join('\n')
    writeFileSync(
      join(dir, 'triage.md'),
      `---\nschema: "meta-review-triage/1"\nnext_round: null\n---\n\n# Triage\n\n## Comments\n\n| Comment | Judge | Disposition | Commit | Reason | Decided by |\n| --- | --- | --- | --- | --- | --- |\n${rows}\n`,
    )
  }
  if (evidence === 'outcome' || evidence === 'both') {
    const rows = comments
      .filter((c) => c.verdict)
      .map((c) => `| [${c.c}](aggregate-by-priority.md#${c.c}) | \`x.ts:1\` | ${c.judges.map((n) => `\`${n}\``).join(', ')} | code | ${c.severity ?? 'not recorded'} | ${c.verdict} | because |`)
      .join('\n')
    const esc = escaped.length ? `\n## Escaped defects\n\n| C | Found | Where |\n| --- | --- | --- |\n${escaped.map((e) => `| ${e} | later | x |`).join('\n')}\n` : ''
    writeFileSync(
      join(dir, 'outcome.md'),
      `---\nschema: "meta-review-outcome/1"\nstatus: "settled"\n---\n\n# Outcome\n\n## Per judge\n\n| Judge | J | Kind | Group | Tokens |\n| --- | --- | --- | --- | ---: |\n${jl.map((j) => `| \`${j.name}\` | J${j.j} | skill | ${j.group} | 1 |`).join('\n')}\n\n## Per cluster\n\n| C | File:line | Judges | Kind | Severity | Verdict | Reason |\n| --- | --- | --- | --- | --- | --- | --- |\n${rows}\n${esc}`,
    )
  }
  return dir
}

const loadOne = (dir) => {
  const root = join(dir, '..')
  return loadSelectionRuns(root).runs.find((r) => r.dir === dir)
}

// ---------- evidence

test('severity weights follow the aggregate section: issue 3, nitpick 0.5, the rest 1, praise 0', () => {
  assert.equal(sectionWeight('Issues'), 3)
  assert.equal(sectionWeight('Commit message'), 1)
  assert.equal(sectionWeight('Suggestions'), 1)
  assert.equal(sectionWeight('Questions and notes'), 1)
  assert.equal(sectionWeight('Nitpicks'), 0.5)
  assert.equal(sectionWeight('Praise'), 0)
  assert.equal(sectionWeight('Anything else'), null)
})

test('triage evidence counts fixed and partly fixed as fixes, passed as raised, and leaves out other dispositions and praise', () => {
  const dir = makeRun({
    judges: [{ name: 'code-review', tokens: 100000 }, { name: 'complexity', tokens: 100000 }],
    comments: [
      { c: 'C01', section: 'Issues', judges: ['code-review'], disp: 'fixed' },
      { c: 'C02', section: 'Nitpicks', judges: ['code-review', 'complexity'], disp: 'partly fixed' },
      { c: 'C03', section: 'Suggestions', judges: ['complexity'], disp: 'passed' },
      { c: 'C04', section: 'Suggestions', judges: ['complexity'], disp: 'separate work' },
      { c: 'C05', section: 'Suggestions', judges: ['complexity'], disp: 'for the user' },
      { c: 'C06', section: 'Praise', judges: ['complexity'], disp: 'fixed' },
    ],
  })
  const run = loadOne(dir)
  assert.equal(run.evidence.source, 'triage')
  assert.deepEqual(run.evidence.comments.map((c) => [c.c, c.fixed, c.weight]), [['C01', true, 3], ['C02', true, 0.5], ['C03', false, 1]])
})

test('a settled outcome beats triage, and its severity and escaped rows override the section weight', () => {
  const dir = makeRun({
    evidence: 'both',
    judges: [{ name: 'code-review', tokens: 10 }, { name: 'complexity', tokens: 10 }],
    comments: [
      { c: 'C01', section: 'Nitpicks', judges: ['code-review'], disp: 'passed', verdict: 'fixed', severity: 'major' },
      { c: 'C02', section: 'Nitpicks', judges: ['complexity'], disp: 'fixed', verdict: 'fixed', severity: 'minor' },
      { c: 'C03', section: 'Nitpicks', judges: ['complexity'], disp: 'fixed', verdict: 'not fixed', severity: 'major' },
      { c: 'C04', section: 'Suggestions', judges: ['code-review'], disp: 'fixed', verdict: 'fixed' },
      { c: 'C05', section: 'Issues', judges: ['code-review'], disp: 'fixed', verdict: 'fixed', severity: 'minor' },
    ],
    escaped: ['C04'],
  })
  const run = loadOne(dir)
  const byC = (c) => run.evidence.comments.find((x) => x.c === c)
  assert.equal(run.evidence.source, 'outcome')
  assert.deepEqual([byC('C01').fixed, byC('C01').weight], [true, 3], 'the outcome says fixed although triage says passed')
  assert.equal(byC('C02').weight, 1)
  assert.equal(byC('C03').fixed, false)
  assert.equal(byC('C04').weight, 20)
  assert.equal(byC('C05').weight, 1)
})

test('a run with neither file adds no measured run and no fixes', () => {
  const dir = makeRun({ evidence: 'none', judges: [{ name: 'code-review', tokens: 500 }] })
  const { runs } = loadSelectionRuns(join(dir, '..'))
  assert.equal(runs[0].evidence.source, 'none')
  const stats = buildStats(runs)
  assert.equal(stats['round-1'].n, 1)
  assert.equal(stats['round-1'].judges.get('code-review').runs, 0)
})

test('credit is weight over k, a sole fix is k = 1 and carries the whole weight', () => {
  const dir = makeRun({
    judges: [{ name: 'code-review', tokens: 100000 }, { name: 'complexity', tokens: 100000 }, { name: 'cohesion', tokens: 100000 }],
    comments: [
      { c: 'C01', section: 'Issues', judges: ['code-review', 'complexity', 'cohesion'], disp: 'fixed' },
      { c: 'C02', section: 'Suggestions', judges: ['code-review'], disp: 'fixed' },
    ],
  })
  const j = buildStats(loadSelectionRuns(join(dir, '..')).runs)['round-1'].judges
  assert.ok(Math.abs(j.get('code-review').weighted - 2) < 1e-9, 'a third of 3, plus 1')
  assert.equal(j.get('code-review').soleWeighted, 1)
  assert.equal(j.get('code-review').sole, 1)
  assert.ok(Math.abs(j.get('complexity').weighted - 1) < 1e-9)
  assert.equal(j.get('complexity').soleWeighted, 0)
})

// ---------- positions

test('position: round 1, then the reviewed tree decides between later-code and later-message', () => {
  const root = join(TMP, 'positions')
  makeRun({ root, ticket: 'POS', round: 1, tree: 'aaa', judges: [{ name: 'code-review', tokens: 1 }] })
  makeRun({ root, ticket: 'POS', round: 2, tree: 'bbb', judges: [{ name: 'review-commit-message', tokens: 1 }], panel: 'message' })
  makeRun({ root, ticket: 'POS', round: 3, tree: 'bbb', judges: [{ name: 'code-review', tokens: 1 }] })
  const { runs } = loadSelectionRuns(root)
  const pos = Object.fromEntries(runs.map((r) => [r.round, r.position]))
  assert.equal(pos[1], 'round-1')
  assert.equal(pos[2], 'later-code', 'the tree changed although only a message judge ran: the tree wins')
  assert.equal(pos[3], 'later-message', 'the tree is unchanged although code-review ran')
})

test('position: an abbreviated tree in one round matches the full tree in the next', () => {
  const root = join(TMP, 'short-tree')
  makeRun({ root, ticket: 'SHT', round: 1, tree: 'aaa1111', judges: [{ name: 'code-review', tokens: 1 }] })
  makeRun({ root, ticket: 'SHT', round: 2, tree: 'aaa1111bbbb2222', judges: [{ name: 'code-review', tokens: 1 }] })
  makeRun({ root, ticket: 'SHT', round: 3, tree: 'aaa1112cccc3333', judges: [{ name: 'code-review', tokens: 1 }] })
  const { runs } = loadSelectionRuns(root)
  const pos = Object.fromEntries(runs.map((r) => [r.round, r.position]))
  assert.equal(pos[2], 'later-message', 'the full tree starts with the abbreviated one')
  assert.equal(pos[3], 'later-code')
})

test('position without a previous round falls back to the panel, the judges that ran, and the mode', () => {
  const root = join(TMP, 'orphans')
  makeRun({ root, ticket: 'ORPH1', round: 2, judges: [{ name: 'review-commit-message', tokens: 1 }], panel: 'message' })
  makeRun({ root, ticket: 'ORPH2', round: 2, judges: [{ name: 'code-review', tokens: 1 }] })
  makeRun({ root, ticket: 'ORPH3', round: 2, mode: 'manual', judges: [{ name: 'code-review', tokens: 1 }] })
  const { runs } = loadSelectionRuns(root)
  const p = Object.fromEntries(runs.map((r) => [r.mr.run.ticket, positionOf(r, groupOf)]))
  assert.equal(p.ORPH1.position, 'later-message')
  assert.equal(p.ORPH2.position, 'later-code')
  assert.equal(p.ORPH3.position, 'round-1')
})

// ---------- decisions

// Stats for a position: judges with `runs` measured runs of 100,000 tokens each, `weighted` credited
// weight and `sole` sole weight in total.
const stats = (list, n = 40) => ({ n, judges: new Map(list.map((j) => [j.name, { name: j.name, runs: 10, tokens: 1e6, raised: 5, credited: 2, weighted: 10, sole: 1, soleWeighted: 10, lastIdx: n, sinceLast: 0, ...j }])) })
const row = (d, name) => d.rows.find((r) => r.name === name)

test('rule A: at a later position a judge drops below 40% of its own round-1 score, and round 1 does not compare', () => {
  // Round 1: code-review scores 2.0 (20 per 10 x 100k), complexity 2.0. Later: 0.9 and 0.7 against 0.8.
  const r1 = stats([{ name: 'code-review', weighted: 20 }, { name: 'complexity', weighted: 20 }])
  const later = stats([{ name: 'code-review', weighted: 9 }, { name: 'complexity', weighted: 7 }])
  const d = decidePosition('later-code', later, r1, ['code-review', 'complexity'], groupOf)
  assert.equal(row(d, 'code-review').drop, null)
  assert.equal(row(d, 'complexity').drop.rule, 'later-position')
  assert.ok(Math.abs(row(d, 'complexity').drop.threshold - 0.8) < 1e-9)
  assert.ok(Math.abs(row(d, 'complexity').drop.figure - 0.7) < 1e-9)
  const atR1 = decidePosition('round-1', later, r1, ['code-review', 'complexity'], groupOf)
  assert.equal(row(atR1, 'complexity').drop, null, 'round 1 has no rule A')
})

test('rule A needs 5 measured runs at the position and 5 in round 1', () => {
  const r1 = stats([{ name: 'complexity', weighted: 20 }])
  const few = stats([{ name: 'complexity', weighted: 0, runs: 4 }])
  assert.equal(row(decidePosition('later-code', few, r1, ['complexity'], groupOf), 'complexity').drop, null)
  const noR1 = stats([{ name: 'complexity', weighted: 20, runs: 4 }])
  const enough = stats([{ name: 'complexity', weighted: 0, runs: 5 }])
  assert.equal(row(decidePosition('later-code', enough, noR1, ['complexity'], groupOf), 'complexity').drop, null)
  assert.equal(row(decidePosition('later-code', enough, r1, ['complexity'], groupOf), 'complexity').drop.rule, 'later-position')
})

// Four judges over 30 runs of 100,000 tokens: sole weight 40, 30, 20 and 2.
const thirty = (soleOfLast, runs = 30) =>
  stats(
    [
      { name: 'a', soleWeighted: 40, weighted: 40 },
      { name: 'b', soleWeighted: 30, weighted: 30 },
      { name: 'c', soleWeighted: 20, weighted: 20 },
      { name: 'd', soleWeighted: soleOfLast, weighted: soleOfLast },
    ].map((j) => ({ ...j, runs, tokens: runs * 1e5 })),
    runs,
  )

test('removal: a cautious estimate below half the position median drops a judge after 30 runs', () => {
  const d = decidePosition('round-1', thirty(2), null, ['a', 'b', 'c', 'd'], groupOf)
  // Raw figures per 100k: 1.33, 1, 0.67, 0.07; median 0.83, threshold 0.42. The cautious estimate for d adds
  // 10 runs at the average of 0.77 sole weight and 100,000 tokens: (2 + 7.67) / 40 = 0.24.
  assert.ok(Math.abs(d.removalThreshold - 5 / 12) < 1e-9)
  assert.equal(row(d, 'd').drop.rule, 'removal')
  assert.ok(Math.abs(row(d, 'd').drop.figure - (2 + 10 * (92 / 120)) / 40) < 1e-9)
  assert.equal(row(d, 'd').drop.runs, 30)
  assert.equal(row(d, 'c').drop, null, 'a judge near the median stays')
  assert.ok(row(d, 'd').crossed, 'the crossing is recorded for the first-crossing flag')
})

test('removal does nothing below 30 runs, however low the figure', () => {
  const d = decidePosition('round-1', thirty(0, 29), null, ['a', 'b', 'c', 'd'], groupOf)
  assert.equal(row(d, 'd').drop, null)
  assert.equal(row(d, 'd').removal, null)
  assert.equal(d.rows.filter((r) => r.crossed).length, 0)
})

test('removal shrinks a judge with few runs towards the position average, so the estimate is higher than its own figure', () => {
  const s = thirty(2)
  s.judges.get('d').runs = 30
  const raw = 2 / ((30 * 1e5) / 1e5)
  const d = decidePosition('round-1', s, null, ['d'], groupOf)
  assert.ok(row(d, 'd').removal.figure > raw)
})

test('floors keep the best dropped message judge, and the best dropped code judge in a panel that reviews code', () => {
  const rows = (names, extra = {}) => names.map((name, i) => ({ name, group: groupOf(name), weightedPer100k: i, drop: { rule: 'later-position' }, exploring: false, ...extra }))
  const all = rows(['review-commit-message', 'commit-message', 'code-review', 'complexity'])
  const a = assemble('later-code', all, ['review-commit-message', 'commit-message', 'code-review', 'complexity'], groupOf)
  assert.deepEqual(a.base, ['commit-message', 'complexity'], 'best scoring of each group')
  assert.deepEqual(a.keptByFloor.sort(), ['commit-message', 'complexity'])
  const m = assemble('later-message', all, ['review-commit-message', 'commit-message'], groupOf)
  assert.deepEqual(m.base, ['commit-message'])
  const mixed = [...all]
  mixed[2] = { ...mixed[2], drop: null }
  assert.deepEqual(assemble('later-code', mixed, ['review-commit-message', 'code-review', 'complexity'], groupOf).base, ['review-commit-message', 'code-review'], 'a kept code judge meets the code floor')
})

test('exploration brings a dropped judge back when it has been absent for four runs, so the next is the fifth', () => {
  const r1 = stats([{ name: 'complexity', weighted: 20 }, { name: 'cohesion', weighted: 20 }])
  const later = stats([
    { name: 'code-review', weighted: 20 },
    { name: 'complexity', weighted: 0, sinceLast: EXPLORE_EVERY - 1 },
    { name: 'cohesion', weighted: 0, sinceLast: EXPLORE_EVERY - 2 },
  ])
  const d = decidePosition('later-code', later, stats([...r1.judges.values(), { name: 'code-review', weighted: 20 }]), ['code-review', 'complexity', 'cohesion'], groupOf)
  assert.equal(row(d, 'complexity').exploring, true)
  assert.equal(row(d, 'cohesion').exploring, false)
  const a = assemble('later-code', d.rows, ['code-review', 'complexity', 'cohesion'], groupOf)
  assert.deepEqual(a.panel, ['code-review', 'complexity'])
  assert.deepEqual(a.base, ['code-review'])
})

// ---------- end to end: announcements and the first-crossing flag

// Chains of two rounds: round 1 reviewed by review-commit-message, code-review and complexity, round 2 (code
// changed) by the same three. In round 1 complexity makes a sole fix; in round 2 only code-review does.
let chainSeq = 0
function chains(root, count, { complexityFixesLater = false } = {}) {
  for (let i = 0; i < count; i++) {
    const t = `C${++chainSeq}`
    const judges = [{ name: 'review-commit-message', tokens: 100000 }, { name: 'code-review', tokens: 100000 }, { name: 'complexity', tokens: 100000 }]
    makeRun({ root, ticket: t, round: 1, tree: 'a', judges, comments: [{ c: 'C01', section: 'Suggestions', judges: ['complexity'], disp: 'fixed' }, { c: 'C02', section: 'Suggestions', judges: ['code-review'], disp: 'fixed' }] })
    makeRun({
      root,
      ticket: t,
      round: 2,
      tree: 'b',
      judges,
      comments: [{ c: 'C01', section: 'Suggestions', judges: complexityFixesLater ? ['complexity'] : ['code-review'], disp: 'fixed' }, { c: 'C02', section: 'Suggestions', judges: ['code-review'], disp: 'fixed' }],
    })
  }
}
const QUICK = ['review-commit-message', 'code-review', 'complexity']
const report = (root, quick = QUICK) => selectionReport(loadSelectionRuns(root), { quickSet: quick, prevQuickSet: quick })

test('announcement: the run that takes a judge below its threshold names the judge, position, rule, figures and threshold', () => {
  const root = join(TMP, 'announce')
  chains(root, 5)
  const out = report(root)
  const drop = out.panelChanges.find((c) => c.judge === 'complexity' && c.change === 'dropped')
  assert.ok(drop, JSON.stringify(out.panelChanges))
  assert.equal(drop.position, 'later-code')
  assert.equal(drop.rule, 'rule-a')
  assert.equal(drop.runs, 5)
  assert.equal(drop.figure, '0.00')
  assert.equal(drop.threshold, '0.40', 'round 1: 5 x 1 weighted over 500,000 tokens')
  assert.equal(
    drop.line,
    'complexity dropped from later code rounds: 0.00 weighted fixes per 100k over 5 runs, threshold 0.40, 40% of its round-1 score of 1.00',
  )
  assert.deepEqual(out.panels['later-code'].dropped.map((d) => d.judge), ['complexity'])
  assert.ok(!out.panels['later-code'].quick.includes('complexity'))
  assert.ok(out.panels['round-1'].quick.includes('complexity'), 'round 1 keeps it')
})

test('announcement: no line once the change is already in the data before the last chain of rounds', () => {
  const root = join(TMP, 'announce-twice')
  chains(root, 6)
  assert.deepEqual(report(root).panelChanges, [])
})

test('announcement: a judge whose score recovers is announced as added back, once', () => {
  const root = join(TMP, 'recover')
  chains(root, 5)
  const steps = []
  for (let fixes = 1; fixes <= 6; fixes++) {
    chains(root, 1, { complexityFixesLater: true })
    steps.push(report(root).panelChanges.filter((c) => c.judge === 'complexity'))
  }
  // After k sole fixes over 5 + k later runs the score is k / (5 + k): 0.375 at k = 3, 0.44 at k = 4, against 0.40.
  assert.deepEqual(steps.map((s) => s.length), [0, 0, 0, 1, 0, 0])
  assert.equal(steps[3][0].change, 'added')
  assert.match(steps[3][0].line, /^complexity added back to later code rounds: 0\.44 weighted fixes per 100k over 9 runs, threshold 0\.40/)
})

test('announcement: a dropped judge that has been absent for four runs is announced as added for exploration', () => {
  const root = join(TMP, 'explore')
  chains(root, 5)
  const base = report(root)
  assert.ok(!base.panels['later-code'].quick.includes('complexity'))
  // Four later-code runs without complexity.
  for (let i = 0; i < 4; i++) {
    const t = `E${i}`
    makeRun({ root, ticket: t, round: 1, tree: 'a', judges: [{ name: 'review-commit-message', tokens: 100000 }, { name: 'code-review', tokens: 100000 }], comments: [] })
    makeRun({ root, ticket: t, round: 2, tree: 'b', judges: [{ name: 'review-commit-message', tokens: 100000 }, { name: 'code-review', tokens: 100000 }], comments: [] })
  }
  const out = report(root)
  const explore = out.panelChanges.find((c) => c.rule === 'exploration')
  assert.equal(explore.judge, 'complexity')
  assert.equal(explore.figure, '4')
  assert.ok(out.panels['later-code'].quick.includes('complexity'))
  assert.deepEqual(out.panels['later-code'].exploring, ['complexity'])
})

test('first crossing: the output flags the first run on which any judge is below the removal threshold, once', () => {
  const root = join(TMP, 'crossing')
  const judgesOf = (soleOfWeak) => [{ name: 'review-commit-message', tokens: 100000 }, { name: 'code-review', tokens: 100000 }, { name: 'complexity', tokens: 100000 }, { name: 'weak', tokens: 100000 }].map((j) => j)
  const add = (i, weakFixes) => {
    makeRun({
      root,
      ticket: `X${i}`,
      judges: judgesOf(),
      comments: [
        { c: 'C01', section: 'Issues', judges: ['code-review'], disp: 'fixed' },
        { c: 'C02', section: 'Suggestions', judges: ['complexity'], disp: 'fixed' },
        { c: 'C03', section: 'Suggestions', judges: ['review-commit-message'], disp: 'fixed' },
        ...(weakFixes ? [{ c: 'C04', section: 'Suggestions', judges: ['weak'], disp: 'fixed' }] : []),
      ],
    })
  }
  for (let i = 0; i < 29; i++) add(i, i < 1)
  const before = selectionReport(loadSelectionRuns(root), { quickSet: [...QUICK, 'weak'], prevQuickSet: [...QUICK, 'weak'] })
  assert.equal(before.firstCrossing, null, 'under 30 runs the rule does nothing')
  add(29, false)
  const at = selectionReport(loadSelectionRuns(root), { quickSet: [...QUICK, 'weak'], prevQuickSet: [...QUICK, 'weak'] })
  assert.deepEqual(at.firstCrossing.judges, [{ judge: 'weak', position: 'round-1' }])
  assert.match(at.firstCrossing.line, /backtest/i)
  assert.ok(!at.panels['round-1'].quick.includes('weak'))
  assert.equal(at.panelChanges.find((c) => c.judge === 'weak').rule, 'removal')
  add(30, false)
  const later = selectionReport(loadSelectionRuns(root), { quickSet: [...QUICK, 'weak'], prevQuickSet: [...QUICK, 'weak'] })
  assert.equal(later.firstCrossing, null, 'already crossed before the last chain')
})

test('a judge added to the Quick set by the history ranking is announced at round 1', () => {
  const root = join(TMP, 'ranking')
  chains(root, 1)
  const sel = loadSelectionRuns(root)
  const out = selectionReport(sel, { quickSet: [...QUICK, 'cohesion'], prevQuickSet: QUICK, rankFigures: { cohesion: { perHundredK: 1.234, qualifyingRuns: 6 } } })
  const add = out.panelChanges.find((c) => c.judge === 'cohesion')
  assert.deepEqual([add.position, add.change, add.rule, add.runs], ['round-1', 'added', 'ranking', 6])
  assert.match(add.line, /^cohesion added to round 1: 1\.23 credited fixes per 100k over 6 runs/)
})

test('the last chain is the most recent run, with all its rounds', () => {
  const root = join(TMP, 'lastchain')
  chains(root, 2)
  const { runs } = loadSelectionRuns(root)
  assert.equal(lastChainIds(runs).size, 2)
})

// ---------- score-judges.mjs carries the selection into scoring.json

test('score-judges rank prints the panels, the changes and the measure for every position', () => {
  const root = join(TMP, 'cli')
  chains(root, 5)
  const project = mkdtempSync(join(TMP, 'proj-'))
  const result = spawnSync(process.execPath, [SCORE, 'rank', '--root', root, '--project', project, '--default', QUICK.join(',')], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const out = JSON.parse(result.stdout)
  assert.deepEqual(Object.keys(out.panels), ['round-1', 'later-code', 'later-message'])
  assert.deepEqual(out.panels['round-1'].quick, QUICK)
  assert.ok(!out.panels['later-code'].quick.includes('complexity'))
  assert.ok(out.panels['later-code'].rereview.includes('code-review'))
  assert.deepEqual(out.panels['later-message'].rereview, ['review-commit-message'])
  assert.equal(out.panelChanges[0].judge, 'complexity')
  const measure = out.panels['round-1'].judges.find((j) => j.judge === 'complexity')
  assert.equal(measure.weightedSoleFixesPer100k, 1)
  assert.equal(measure.weightedCreditedFixesPer100k, 1)
  assert.equal(out.firstCrossing, null)
})

// ---------- backtest

test('backtest replays each round with the run left out, counting tokens saved and fixes missed', () => {
  const root = join(TMP, 'backtest')
  chains(root, 8)
  const out = backtest(loadSelectionRuns(root))
  assert.equal(out.rounds, 16)
  assert.ok(out.roundsWithDrops > 0)
  assert.equal(out.saved, out.roundsWithDrops * 100000, 'complexity is dropped in each later round it was left out of')
  assert.equal(out.missedFixes, 0)
})
