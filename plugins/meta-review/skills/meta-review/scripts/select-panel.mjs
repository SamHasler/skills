#!/usr/bin/env node
// Panel selection for each round position, from a project's own run data. See ../judge-scoring.md
// ("Choosing the panel for each position") for the rules this implements; the rules live there, and this
// script is their arithmetic. score-judges.mjs rank calls selectionReport() and writes the result into its
// JSON, which the panel saves as scoring.json. This file also runs on its own:
//
//   node select-panel.mjs --root <dir> [--current <run folder>] [--quick <a,b,c>]
//   node select-panel.mjs --root <dir> --backtest [--quick <a,b,c>]
//
// The first form prints the selection for every position. The second replays every measured round with the
// run left out of the data the rule is fitted on, and prints the tokens the rules would have saved and the
// fixes they would have missed. The backtest is for checking the rules against a project's own data (the
// first-crossing flag asks for it); a round never needs it.
//
// Positions: round-1; later-code, a later round whose reviewed tree differs from the previous round's; and
// later-message, a later round whose tree is the same.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tryFrontMatter } from './front-matter.mjs';
import { cellsOfRow } from './table-cells.mjs';
import { readDispositions } from './dispositions.mjs';
import { findRuns, runIdOf } from './run-folders.mjs';

// Former names of judges, mapped to the current name.
export const RENAMES = { 'check-commit-message': 'review-commit-message' };
// Groups for judges whose run recorded none.
export const DEFAULT_GROUPS = { 'review-commit-message': 'message', 'commit-message': 'message', 'markdown-lint': 'lint' };

export const POSITIONS = ['round-1', 'later-code', 'later-message'];
export const POSITION_LABELS = { 'round-1': 'round 1', 'later-code': 'later code rounds', 'later-message': 'later message rounds' };
// A judge needs this many measured runs at a position before rule A compares it there.
export const MIN_RUNS = 5;
// A later position's score below this share of the judge's own round-1 score drops the judge there.
export const OWN_R1_RATIO = 0.4;
// Removal needs this many measured runs at the position, and a cautious estimate below this share of the
// position's median.
export const REMOVAL_MIN_RUNS = 30;
export const REMOVAL_RATIO = 0.5;
// Runs of average behaviour that the cautious estimate adds to a judge's own, so a judge with few runs sits
// nearer the position's average.
export const PRIOR_RUNS = 10;
// A dropped judge runs again when it has been absent for this many runs at the position, counting the next.
export const EXPLORE_EVERY = 5;
// Severity weights for a fix, by the aggregate section that holds its comment (judge-scoring.md rule 12);
// the outcome's own severity weights win where a settled outcome records them.
const OUTCOME_WEIGHTS = { major: 3, minor: 1, escaped: 20 };

const canon = (n) => RENAMES[n] ?? n;
const stripParens = (s) => s.replace(/\([^)]*\)/g, '');
const judgeNames = (s) => [...new Set(stripParens(s).split(',').map((x) => canon(x.replace(/`/g, '').trim())).filter(Boolean))];
const fmt2 = (n) => n.toFixed(2);
const read = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return null;
  }
};
export const median = (xs) => {
  const a = xs.filter((x) => typeof x === 'number').sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const per100k = (value, tokens) => (tokens > 0 ? value / (tokens / 1e5) : null);

function tableRows(lines, headerTest) {
  const i = lines.findIndex((l) => l.startsWith('|') && headerTest(cellsOfRow(l)));
  if (i < 0) return null;
  const header = cellsOfRow(lines[i]);
  const rows = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) {
    const c = cellsOfRow(lines[j]);
    rows.push(Object.fromEntries(header.map((h, k) => [h, c[k] ?? ''])));
  }
  return rows;
}

// ---------- weights

// The weight of a fix, from the heading of the aggregate section that holds its comment: issue 3;
// suggestion, question, note and commit message 1; nitpick 0.5; praise 0. Null for any other heading.
export function sectionWeight(heading) {
  const h = String(heading ?? '').toLowerCase();
  if (/praise/.test(h)) return 0;
  if (/nit/.test(h)) return 0.5;
  if (/issue/.test(h)) return 3;
  if (/suggestion|question|note|commit message/.test(h)) return 1;
  return null;
}

// Comment id -> the heading of its aggregate section, from the by-priority aggregate when the run has one.
function aggregateSections(dir) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^aggregate-by-.*\.md$/.test(f)).sort((a, b) => (/priority/.test(b) ? 1 : 0) - (/priority/.test(a) ? 1 : 0));
  } catch {
    return null;
  }
  for (const f of files) {
    const map = new Map();
    let section = '';
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/)) {
      const h = line.match(/^## (.*)$/);
      if (h) section = h[1];
      for (const m of line.matchAll(/<a id="(C\d+)"><\/a>/g)) map.set(m[1], section);
    }
    if (map.size) return map;
  }
  return null;
}

// ---------- loading runs

function loadRun(dir) {
  const mrText = read(path.join(dir, 'meta-review.md'));
  const trText = read(path.join(dir, 'triage.md'));
  const ocText = read(path.join(dir, 'outcome.md'));
  if (mrText === null && trText === null && ocText === null) return null;
  const name = path.basename(dir);
  const mr = mrText ? tryFrontMatter(mrText) : null;
  let mtime = 0;
  try {
    for (const f of fs.readdirSync(dir)) mtime = Math.max(mtime, fs.statSync(path.join(dir, f)).mtimeMs);
  } catch {
    // keep 0
  }
  const tail = name.match(/-(\d+)$/);
  return {
    dir,
    name,
    id: runIdOf(dir),
    mr,
    tr: trText ? tryFrontMatter(trText) : null,
    trText,
    ocText,
    oc: ocText ? tryFrontMatter(ocText) : null,
    started: mr?.started ? String(mr.started) : new Date(mtime || fs.statSync(dir).mtimeMs).toISOString(),
    round: mr?.run?.round ?? (tail ? Number(tail[1]) : 1),
    mode: mr?.mode ?? null,
  };
}

// Links each run to its previous round: through the previous round's triage.md `next_round`, else through
// the ticket, slug and round number in the front matter.
export function linkChains(runs) {
  const byName = new Map(runs.map((r) => [r.name, r]));
  const byKey = new Map();
  for (const r of runs) if (r.mr?.run) byKey.set(`${r.mr.run.ticket}|${r.mr.run.slug}|${r.round}`, r);
  for (const r of runs) r.prev = null;
  for (const r of runs) {
    const nx = r.tr?.next_round && byName.get(r.tr.next_round);
    if (nx && nx !== r) nx.prev = r;
  }
  for (const r of runs) {
    if (r.prev || !r.mr?.run || r.round < 2) continue;
    const p = byKey.get(`${r.mr.run.ticket}|${r.mr.run.slug}|${r.round - 1}`);
    if (p) r.prev = p;
  }
}

// Older rounds may hold an abbreviated tree typed by synthesis; later ones hold the full one.
const sameTree = (a, b) => (a.length <= b.length ? b.startsWith(a) : a.startsWith(b));

const sameDiff = (a, b) => a && b && a.files === b.files && a.insertions === b.insertions && a.deletions === b.deletions;

// { position, signal }: round 1; a later round whose reviewed.tree differs from the previous round's
// (later-code) or equals it (later-message). Without both trees, weaker signals in turn.
export function positionOf(run, groupOf) {
  if (run.round <= 1) return { position: 'round-1', signal: 'round 1' };
  if (!run.prev && run.mode === 'manual') return { position: 'round-1', signal: 'manual one-off' };
  const rv = run.mr?.reviewed;
  const pv = run.prev?.mr?.reviewed;
  if (rv?.tree && pv?.tree) return { position: sameTree(rv.tree, pv.tree) ? 'later-message' : 'later-code', signal: 'reviewed.tree against the previous round' };
  if (sameDiff(rv?.diff, pv?.diff)) return { position: 'later-message', signal: 'diff stat unchanged against the previous round' };
  if (rv?.diff && pv?.diff) return { position: 'later-code', signal: 'diff stat changed against the previous round' };
  if (run.mr?.panel === 'message') return { position: 'later-message', signal: 'panel was message-only' };
  const ran = (run.mr?.judges ?? []).filter((j) => j.status !== 'failed' && j.status !== 'killed').map((j) => canon(j.name));
  if (ran.length) {
    const code = ran.some((n) => groupOf(n) !== 'message');
    return { position: code ? 'later-code' : 'later-message', signal: code ? 'a code-group judge ran' : 'only message judges ran' };
  }
  return { position: 'later-code', signal: 'no signal, assumed code' };
}

// ---------- evidence: what each comment was worth and who raised it

// { source: 'outcome' | 'triage' | 'none', comments: [{ c, judges, fixed, weight }], notes }. A settled
// outcome.md wins; otherwise triage.md, where fixed and partly fixed count as fixes and passed as raised and
// not fixed. Other dispositions (separate work, for the user) are left out: nobody decided whether the
// comment was right.
export function evidenceOf(run) {
  const notes = { rowsNoJudge: 0, weightDefaulted: 0 };
  const sections = aggregateSections(run.dir);
  const byJ = {};
  for (const j of run.mr?.judges ?? []) byJ[j.j] = canon(j.name);
  const lint = new Set((run.mr?.judges ?? []).filter((j) => j.group === 'lint').map((j) => canon(j.name)));
  lint.add('markdown-lint');
  const aggWeight = (c) => {
    const w = sectionWeight(sections?.get(c));
    if (w === null) {
      notes.weightDefaulted++;
      return 1;
    }
    return w;
  };

  if (run.ocText) {
    const lines = run.ocText.split(/\r?\n/);
    const status = run.oc?.status ?? (run.ocText.match(/^Status:\s*(\S+)/m) || [])[1];
    const clusters = status === 'settled' ? tableRows(lines, (h) => h[0] === 'C' && h[2] === 'Judges') : null;
    const perJudge = tableRows(lines, (h) => h[0] === 'Judge' && h[1] === 'J');
    if (clusters && perJudge) {
      for (const r of perJudge) if ((r.Group ?? '').trim().toLowerCase() === 'lint') lint.add(canon(r.Judge.replace(/`/g, '').trim()));
      const escaped = new Set((tableRows(lines, (h) => h[0] === 'C' && h[1] === 'Found') || []).map((r) => (r.C.match(/\bC\d+\b/) || [''])[0]).filter(Boolean));
      const comments = [];
      for (const r of clusters) {
        const verdict = r.Verdict.replace(/`/g, '').trim().toLowerCase();
        if (/^excluded/.test(verdict)) continue;
        const c = (r.C.match(/\bC\d+\b/) || [r.C])[0];
        const severity = (r.Severity ?? '').trim().toLowerCase();
        const judges = judgeNames(r.Judges).filter((n) => !lint.has(n));
        let weight;
        if (escaped.has(c)) weight = OUTCOME_WEIGHTS.escaped;
        else if (severity === 'major' || severity === 'minor') weight = OUTCOME_WEIGHTS[severity];
        else weight = aggWeight(c);
        if (weight === 0 || !judges.length) continue;
        comments.push({ c, judges, fixed: /^fixed\b/.test(verdict), weight });
      }
      return { source: 'outcome', comments, notes };
    }
  }

  if (run.trText) {
    const read = readDispositions(run.trText);
    if (read) {
      const comments = [];
      for (const row of read.latest) {
        if (!/^C\d+$/.test(row.comment) || !['fixed', 'partly_fixed', 'passed'].includes(row.key)) continue;
        const names = new Set();
        for (const m of (row.cells.Judge ?? '').matchAll(/\[J(\d+) ([^\]]+)\]/g)) names.add(byJ[+m[1]] ?? canon(m[2].trim()));
        const judges = [...names].filter((n) => !lint.has(n));
        if (!judges.length) {
          notes.rowsNoJudge++;
          continue;
        }
        const weight = aggWeight(row.comment);
        if (weight === 0) continue;
        comments.push({ c: row.comment, judges, fixed: row.key !== 'passed', weight });
      }
      return { source: 'triage', comments, notes };
    }
  }
  return { source: 'none', comments: [], notes };
}

// The judges present in a run, with their tokens where known: { name, tokens, known, group }.
function judgesOf(run, groupOf) {
  const out = new Map();
  for (const j of run.mr?.judges ?? []) {
    if (j.status === 'failed' || j.status === 'killed') continue;
    const name = canon(j.name);
    const o = out.get(name) ?? { name, tokens: 0, known: false, group: j.group ?? groupOf(name) };
    if (typeof j.tokens === 'number') {
      o.tokens += j.tokens;
      o.known = true;
    }
    out.set(name, o);
  }
  // A run with no front matter shows who was present through its evidence.
  if (!run.mr) for (const c of run.evidence.comments) for (const n of c.judges) out.set(n, out.get(n) ?? { name: n, tokens: 0, known: false, group: groupOf(n) });
  return out;
}

// Reads the runs under a root, other than the current one, and gives each its evidence and position.
export function loadSelectionRuns(root, current = null) {
  const dirs = findRuns(root).filter((d) => !current || path.resolve(d) !== path.resolve(current));
  const runs = dirs.map(loadRun).filter(Boolean);
  linkChains(runs);
  const groups = new Map();
  for (const r of runs) for (const j of r.mr?.judges ?? []) if (j.group) groups.set(canon(j.name), j.group);
  const groupOf = (n) => groups.get(n) ?? DEFAULT_GROUPS[n] ?? 'code';
  for (const r of runs) {
    r.evidence = evidenceOf(r);
    Object.assign(r, positionOf(r, groupOf));
    r.judges = judgesOf(r, groupOf);
  }
  runs.sort((a, b) => a.started.localeCompare(b.started) || a.name.localeCompare(b.name));
  return { runs, groupOf };
}

// The chain a run belongs to: its ticket and slug, else its folder name without the SHA and round.
const chainKey = (r) => (r.mr?.run?.slug ? `${r.mr.run.ticket}|${r.mr.run.slug}` : r.name.replace(/-[0-9a-f]{7,40}-\d+$/, '').replace(/-\d+$/, ''));

// The run ids of the most recent chain of rounds: the runs that came before the one being scored.
export function lastChainIds(runs) {
  if (!runs.length) return new Set();
  const key = chainKey(runs[runs.length - 1]);
  return new Set(runs.filter((r) => chainKey(r) === key).map((r) => r.id));
}

// ---------- per-position, per-judge figures

// Per position: the number of runs, and per judge the figures over its measured runs. A run is measured for
// a judge when the run has evidence (an outcome or a triage) and the judge's tokens are recorded: a run
// whose fixes are unknown is not a run with no fixes.
export function buildStats(runs) {
  const stats = Object.fromEntries(POSITIONS.map((p) => [p, { n: 0, judges: new Map() }]));
  for (const run of runs) {
    const P = stats[run.position];
    P.n++;
    const get = (n) =>
      P.judges.get(n) ?? P.judges.set(n, { name: n, runs: 0, tokens: 0, raised: 0, credited: 0, weighted: 0, sole: 0, soleWeighted: 0, lastIdx: 0 }).get(n);
    const measured = new Set();
    for (const [n, j] of run.judges) {
      if (j.group === 'lint') continue;
      const J = get(n);
      J.lastIdx = P.n;
      if (run.evidence.source !== 'none' && j.known) {
        measured.add(n);
        J.runs++;
        J.tokens += j.tokens;
      }
    }
    for (const c of run.evidence.comments) {
      const k = c.judges.length;
      for (const n of c.judges) {
        if (!measured.has(n)) continue;
        const J = P.judges.get(n);
        J.raised++;
        if (!c.fixed) continue;
        J.credited += 1 / k;
        J.weighted += c.weight / k;
        if (k === 1) {
          J.sole++;
          J.soleWeighted += c.weight;
        }
      }
    }
  }
  for (const P of Object.values(stats)) for (const J of P.judges.values()) J.sinceLast = P.n - J.lastIdx;
  return stats;
}

// ---------- the decision at one position

const EMPTY = (name) => ({ name, runs: 0, tokens: 0, raised: 0, credited: 0, weighted: 0, sole: 0, soleWeighted: 0, lastIdx: 0, sinceLast: null });

// Which of the `candidates` the rules drop at this position. Returns `rows`, one per candidate: its figures,
// `drop` (null, or the rule that dropped it, with figure, threshold and runs), `crossed` (the removal rule
// fired), `ruleA` and `removal` (the two tests' figures, where the judge has enough runs for them) and
// `exploring` (a dropped judge that is due to run again). `r1` is the round-1 position's stats, for rule A.
export function decidePosition(position, stats, r1, candidates, groupOf) {
  const stat = (n) => stats.judges.get(n) ?? EMPTY(n);
  const scored = [...stats.judges.values()].filter((j) => j.runs >= MIN_RUNS && j.tokens > 0);
  const med = median(scored.map((j) => per100k(j.soleWeighted, j.tokens)));
  const removalThreshold = med === null ? null : REMOVAL_RATIO * med;
  const sumRuns = scored.reduce((a, j) => a + j.runs, 0) || 1;
  const poolSole = scored.reduce((a, j) => a + j.soleWeighted, 0) / sumRuns;
  const poolTokens = scored.reduce((a, j) => a + j.tokens, 0) / sumRuns;
  const cautious = (j) => per100k(j.soleWeighted + PRIOR_RUNS * poolSole, j.tokens + PRIOR_RUNS * poolTokens);

  const rows = candidates.map((name) => {
    const j = stat(name);
    const row = {
      name,
      group: groupOf(name),
      runs: j.runs,
      tokens: j.tokens,
      raised: j.raised,
      creditedFixes: +j.credited.toFixed(3),
      soleFixes: j.sole,
      weightedCredited: +j.weighted.toFixed(3),
      weightedSole: j.soleWeighted,
      weightedPer100k: per100k(j.weighted, j.tokens),
      soleWeightedPer100k: per100k(j.soleWeighted, j.tokens),
      sinceLast: j.sinceLast,
      drop: null,
      crossed: null,
      exploring: false,
      ruleA: null,
      removal: null,
    };
    if (removalThreshold !== null && j.runs >= REMOVAL_MIN_RUNS && j.tokens > 0) {
      row.removal = { figure: cautious(j), threshold: removalThreshold, runs: j.runs };
      if (row.removal.figure < removalThreshold) row.crossed = { rule: 'removal', ...row.removal };
    }
    const own = r1?.judges.get(name);
    if (position !== 'round-1' && j.runs >= MIN_RUNS && j.tokens > 0 && own && own.runs >= MIN_RUNS && own.tokens > 0) {
      const round1 = per100k(own.weighted, own.tokens);
      row.ruleA = { figure: row.weightedPer100k, threshold: OWN_R1_RATIO * round1, runs: j.runs, round1 };
    }
    if (row.crossed) row.drop = row.crossed;
    else if (row.ruleA && row.ruleA.figure < row.ruleA.threshold) row.drop = { rule: 'later-position', ...row.ruleA };
    row.exploring = !!row.drop && row.sinceLast !== null && row.sinceLast + 1 >= EXPLORE_EVERY;
    return row;
  });
  return { rows, median: med, removalThreshold, runs: stats.n };
}

// One panel at a position: the `intended` judges, less those the position drops, with exploration and the
// floors. A floor keeps the best-scoring dropped judge of a group when the rules would leave the panel with
// none of it: a message judge in every panel, and a code judge in a panel that reviews code. Returns
// { panel, base, keptByFloor }, where `base` is the panel before exploration.
export function assemble(position, rows, intended, groupOf) {
  const byName = new Map(rows.map((r) => [r.name, r]));
  const kept = new Set(intended.filter((n) => !byName.get(n)?.drop));
  const keptByFloor = [];
  const floor = (group) => {
    const pool = intended.filter((n) => groupOf(n) === group);
    if (!pool.length || pool.some((n) => kept.has(n))) return;
    const best = [...pool].sort((a, b) => (byName.get(b)?.weightedPer100k ?? -1) - (byName.get(a)?.weightedPer100k ?? -1))[0];
    kept.add(best);
    keptByFloor.push(best);
  };
  floor('message');
  if (position !== 'later-message') floor('code');
  const base = intended.filter((n) => kept.has(n));
  const panel = intended.filter((n) => kept.has(n) || byName.get(n)?.exploring);
  return { panel, base, keptByFloor };
}

// The message group at a later position: the message judges of the Quick set and those seen at a later
// position in the data, else review-commit-message.
export function messageGroup(quickSet, stats, groupOf) {
  const seen = ['later-code', 'later-message'].flatMap((p) => [...stats[p].judges.keys()]);
  const names = [...new Set([...quickSet, ...seen])].filter((n) => groupOf(n) === 'message');
  return names.length ? names : ['review-commit-message'];
}

// What each position's rounds can run, before the rules: a first round runs the Quick set; a final round
// that reviews changed code runs the Quick set; a re-review runs the message group, and code-review when a
// fix changed code; a round whose tree is unchanged runs the message group.
export function intendedPanels(quickSet, message) {
  return {
    'round-1': { quick: quickSet },
    'later-code': { quick: quickSet, reReview: [...message, 'code-review'] },
    'later-message': { reReview: message },
  };
}

export function decideAll(runs, groupOf, quickSet) {
  const stats = buildStats(runs);
  const intended = intendedPanels(quickSet, messageGroup(quickSet, stats, groupOf));
  const positions = {};
  for (const p of POSITIONS) {
    const candidates = [...new Set(Object.values(intended[p]).flat())];
    const d = decidePosition(p, stats[p], stats['round-1'], candidates, groupOf);
    d.panels = Object.fromEntries(Object.entries(intended[p]).map(([kind, names]) => [kind, assemble(p, d.rows, names, groupOf)]));
    positions[p] = d;
  }
  return { positions, stats, quickSet };
}

// ---------- announcements

// The value panel_changes and the panels' `dropped` lists record for each rule, and the words a line uses.
const ruleName = { removal: 'removal', 'later-position': 'rule-a' };
const ruleLabel = { removal: 'removal', 'later-position': 'rule A' };

function dropLine(judge, position, d) {
  const where = POSITION_LABELS[position];
  if (d.rule === 'removal') {
    return `${judge} dropped from ${where}: ${fmt2(d.figure)} weighted sole fixes per 100k (cautious estimate) over ${d.runs} runs, threshold ${fmt2(d.threshold)}, half the position's median`;
  }
  return `${judge} dropped from ${where}: ${fmt2(d.figure)} weighted fixes per 100k over ${d.runs} runs, threshold ${fmt2(d.threshold)}, 40% of its round-1 score of ${fmt2(d.round1)}`;
}

function addLine(judge, position, row) {
  const where = POSITION_LABELS[position];
  if (row.ruleA) {
    return `${judge} added back to ${where}: ${fmt2(row.ruleA.figure)} weighted fixes per 100k over ${row.ruleA.runs} runs, threshold ${fmt2(row.ruleA.threshold)}, 40% of its round-1 score of ${fmt2(row.ruleA.round1)}`;
  }
  return `${judge} added back to ${where}: ${fmt2(row.removal.figure)} weighted sole fixes per 100k (cautious estimate) over ${row.removal.runs} runs, threshold ${fmt2(row.removal.threshold)}, half the position's median`;
}

// A figure as panel_changes records it: front matter holds integers only, so a decimal is a string with two
// places.
const text = (x) => (x === null || x === undefined ? null : typeof x === 'string' ? x : x.toFixed(2));

// What changed between the selection before the last chain of rounds (`prev`) and now: one entry per judge
// the rules dropped from, or gave back to, a position; one per judge that exploration brings back this run;
// and, in round 1, one per judge the history ranking added to or took out of the Quick set. `line` is the
// chat line; the other fields are panel_changes' fields.
export function diffPanels(now, prev, rankFigures = {}) {
  const changes = [];
  for (const position of POSITIONS) {
    const prevRows = new Map(prev.positions[position].rows.map((r) => [r.name, r]));
    const add = (judge, change, rule, figure, threshold, runs, line) => changes.push({ judge, position, change, rule, figure: text(figure), threshold: text(threshold), runs, line });
    for (const row of now.positions[position].rows) {
      const before = prevRows.get(row.name);
      if (row.drop && !before?.drop) add(row.name, 'dropped', ruleName[row.drop.rule], row.drop.figure, row.drop.threshold, row.drop.runs, dropLine(row.name, position, row.drop));
      if (!row.drop && before?.drop) {
        const stat = row.ruleA ?? row.removal;
        add(row.name, 'added', row.ruleA ? 'rule-a' : 'removal', stat.figure, stat.threshold, stat.runs, addLine(row.name, position, row));
      }
      if (row.exploring && !before?.exploring) {
        const d = row.drop;
        add(
          row.name,
          'added',
          'exploration',
          String(row.sinceLast),
          String(EXPLORE_EVERY),
          row.runs,
          `${row.name} added to ${POSITION_LABELS[position]} for exploration: ${row.sinceLast} runs there since it last ran, dropped by ${ruleLabel[d.rule]} at ${fmt2(d.figure)} against a threshold of ${fmt2(d.threshold)}`,
        );
      }
    }
  }
  const where = POSITION_LABELS['round-1'];
  for (const judge of now.quickSet) {
    if (prev.quickSet.includes(judge)) continue;
    const fig = rankFigures[judge];
    if (!fig) continue;
    changes.push({
      judge,
      position: 'round-1',
      change: 'added',
      rule: 'ranking',
      figure: text(fig.perHundredK),
      threshold: null,
      runs: fig.qualifyingRuns,
      line: `${judge} added to ${where}: ${fmt2(fig.perHundredK)} credited fixes per 100k over ${fig.qualifyingRuns} runs, one of the top three ranked outside the default set`,
    });
  }
  for (const judge of prev.quickSet) {
    if (now.quickSet.includes(judge)) continue;
    changes.push({ judge, position: 'round-1', change: 'dropped', rule: 'ranking', figure: null, threshold: null, runs: null, line: `${judge} dropped from ${where}: no longer one of the top three ranked outside the default set` });
  }
  return changes;
}

const crossings = (sel) => POSITIONS.flatMap((p) => sel.positions[p].rows.filter((r) => r.crossed).map((r) => ({ judge: r.name, position: p, ...r.crossed })));

// ---------- the report score-judges.mjs prints

// `sel` is loadSelectionRuns()'s result. `quickSet` is the Quick set now, and `prevQuickSet` what it was
// before the last chain of rounds. `rankFigures` maps a judge to the figures that put it in the Quick set.
export function selectionReport(sel, { quickSet, prevQuickSet, rankFigures = {} }) {
  const now = decideAll(sel.runs, sel.groupOf, quickSet);
  const last = lastChainIds(sel.runs);
  const prev = decideAll(sel.runs.filter((r) => !last.has(r.id)), sel.groupOf, prevQuickSet);
  const panelChanges = diffPanels(now, prev, rankFigures);
  const nowCross = crossings(now);
  const first = nowCross.length && !crossings(prev).length ? nowCross : null;
  const counts = { outcome: 0, triage: 0, none: 0, rowsNoJudge: 0, weightDefaulted: 0 };
  for (const r of sel.runs) {
    counts[r.evidence.source]++;
    counts.rowsNoJudge += r.evidence.notes.rowsNoJudge;
    counts.weightDefaulted += r.evidence.notes.weightDefaulted;
  }
  const panels = {};
  for (const p of POSITIONS) {
    const d = now.positions[p];
    const inPanel = new Set(Object.values(d.panels).flatMap((x) => x.panel));
    panels[p] = {
      runs: d.runs,
      ...Object.fromEntries(Object.entries(d.panels).map(([kind, x]) => [kind === 'reReview' ? 'rereview' : kind, x.panel])),
      dropped: d.rows.filter((r) => r.drop).map((r) => ({ judge: r.name, rule: ruleName[r.drop.rule], figure: r.drop.figure, threshold: r.drop.threshold, runs: r.drop.runs })),
      exploring: d.rows.filter((r) => r.exploring).map((r) => r.name),
      keptByFloor: [...new Set(Object.values(d.panels).flatMap((x) => x.keptByFloor))],
      median: d.median,
      removalThreshold: d.removalThreshold,
      judges: [...now.stats[p].judges.values()]
        .filter((j) => j.runs > 0)
        .map((j) => ({
          judge: j.name,
          group: sel.groupOf(j.name),
          runs: j.runs,
          tokens: j.tokens,
          creditedFixes: +j.credited.toFixed(3),
          soleFixes: j.sole,
          weightedCreditedFixesPer100k: per100k(j.weighted, j.tokens),
          weightedSoleFixesPer100k: per100k(j.soleWeighted, j.tokens),
          inPanel: inPanel.has(j.name),
        }))
        .sort((a, b) => (b.weightedSoleFixesPer100k ?? -1) - (a.weightedSoleFixesPer100k ?? -1)),
    };
  }
  return {
    panels,
    panelChanges,
    firstCrossing: first && {
      judges: first.map((c) => ({ judge: c.judge, position: c.position })),
      line: `${first.map((c) => `${c.judge} (${POSITION_LABELS[c.position]})`).join(', ')} crossed the removal threshold for the first time. Backtest the rule on this project's data before relying on it: node select-panel.mjs --root <artefact root> --backtest`,
    },
    evidence: { runs: sel.runs.length, ...counts },
  };
}

// ---------- backtest

// Replays each measured round with the run left out of the data the rules are fitted on. A judge present in
// the round that the rules would not have run at its position counts as dropped; the tokens it spent are
// saved, and a fixed comment raised only by dropped judges is missed.
export function backtest(sel) {
  const rows = [];
  for (const run of sel.runs) {
    if (run.evidence.source === 'none') continue;
    const present = [...run.judges.values()].filter((j) => j.group !== 'lint');
    if (!present.length) continue;
    const others = buildStats(sel.runs.filter((r) => r !== run));
    const names = present.map((j) => j.name);
    const d = decidePosition(run.position, others[run.position], others['round-1'], names, sel.groupOf);
    const kept = new Set(assemble(run.position, d.rows, names, sel.groupOf).base);
    const dropped = new Set(names.filter((n) => !kept.has(n)));
    if (!dropped.size) continue;
    const missed = run.evidence.comments.filter((c) => c.fixed && c.judges.every((j) => dropped.has(j)));
    rows.push({
      run: run.name,
      position: run.position,
      dropped: [...dropped],
      saved: present.filter((j) => dropped.has(j.name)).reduce((a, j) => a + (j.known ? j.tokens : 0), 0),
      missed: missed.map((c) => c.c),
      missedWeighted: missed.reduce((a, c) => a + c.weight, 0),
    });
  }
  const measured = sel.runs.filter((r) => r.evidence.source !== 'none');
  const total = measured.reduce((a, r) => a + (typeof r.mr?.tokens?.total === 'number' ? r.mr.tokens.total : 0), 0);
  const saved = rows.reduce((a, r) => a + r.saved, 0);
  return {
    rounds: measured.length,
    roundsWithDrops: rows.length,
    totalTokens: total,
    saved,
    savedShare: total ? saved / total : null,
    missedFixes: rows.reduce((a, r) => a + r.missed.length, 0),
    missedWeighted: rows.reduce((a, r) => a + r.missedWeighted, 0),
    rows,
  };
}

// ---------- command line

function main(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--backtest') o.backtest = true;
    else if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i];
  }
  if (typeof o.root !== 'string') {
    console.error('usage: select-panel.mjs --root <dir> [--current <run folder>] [--quick <a,b,c>] [--backtest]');
    process.exit(2);
  }
  const sel = loadSelectionRuns(o.root, o.current ?? null);
  const quick = (o.quick ?? 'review-commit-message,code-review,cohesion,complexity').split(',').map((s) => s.trim()).filter(Boolean);
  const out = o.backtest ? backtest(sel) : selectionReport(sel, { quickSet: quick, prevQuickSet: quick });
  console.log(JSON.stringify(out, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2));
