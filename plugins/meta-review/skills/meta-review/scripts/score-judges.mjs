#!/usr/bin/env node
// Judge scoring, the Quick set, cost estimates and the outcome summary for the meta-review skill. See
// ../judge-scoring.md for the rules this implements; the rules live there, and this script is their
// arithmetic.
//
//   node score-judges.mjs rank     --root <dir> [--current <run folder>] [--default <a,b,c>] [--project <dir>] [--summary <file>]
//   node score-judges.mjs estimate --root <dir> --judges <a,b,c> [--project <dir>] [--summary <file>]
//   node score-judges.mjs summary  --root <dir> [--project <dir>] [--out <file>] [--anonymise]
//
// rank and estimate print JSON on stdout. rank also prints the panel for each round position, the changes
// since the last run and the first-crossing flag, from select-panel.mjs. summary writes outcome-summary.md and prints what it wrote.
//
// Values that a run file's YAML front matter holds (../run-files.md) are read from it first, and from the
// body for a file without it. The per-judge and per-cluster tables are always read from the body.
//
// --root     the review-artefact root that holds the run folders.
// --project  the project root; defaults to the git top level of --root. quick.md, blind-spots.md and
//            outcome-summary.md are read from <project>/.claude/meta-review/.
// --default  the Quick default set; overrides quick.md and the published default.
// --summary  the outcome summary to read; defaults to <project>/.claude/meta-review/outcome-summary.md.
// --out      where summary mode writes; defaults to the same path as --summary.
// --anonymise  summary mode writes the seed form: run ids replaced, months only, published judges only,
//            and the existing summary not merged.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tryFrontMatter } from './front-matter.mjs';
import { findRuns, runIdOf } from './run-folders.mjs';
import { DEFAULT_GROUPS, RENAMES, loadSelectionRuns, lastChainIds, selectionReport } from './select-panel.mjs';

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED = path.join(SKILL_DIR, 'data', 'outcome-summary.seed.md');

// Former names of judges (RENAMES) and the groups of runs labelled before the per-judge table had a Group
// column (DEFAULT_GROUPS) come from select-panel.mjs. Figures are combined under the current name, and the
// output counts the runs under a former name, since those were an earlier version.
// The published Quick default, before a project's own quick.md; blind-spots joins it when the project
// has a blind-spots.md.
const PUBLISHED_DEFAULT = ['code-review', 'cohesion', 'complexity'];
// Judges the published skill can offer without any other skill installed. Only these go into the seed.
const PUBLISHED_JUDGES = new Set([
  'code-review',
  'review-commit-message',
  'blind-spots',
  'readability',
  'maintenance',
  'coupling',
  'cohesion',
  'commit-splitting',
  'complexity',
  'simplification',
  'refactoring',
  'information-hiding',
]);
const MIN_RUNS = 2;
const MIN_QUALIFYING = 3;
const MIN_FIXES_PER_RUN = 1;
const MAX_ADDITIONS = 3;
// Severity weights for the detection rate. A fixed cluster that also escaped (was found after landing)
// takes the escaped weight. Runs labelled before severity was recorded weigh every cluster 1.
const WEIGHTS = { minor: 1, major: 3, escaped: 20, unrecorded: 1 };
// Prior strength, in weighted fixed clusters, pulling each judge's detection rate towards the pooled
// rate, so a judge seen in one or two runs is not ranked on a handful of clusters.
const SHRINK = 5;

function parseArgs(argv) {
  const [mode, ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const k = rest[i].replace(/^--/, '');
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) opts[k] = true;
    else opts[k] = rest[++i];
  }
  return { mode, opts };
}
const list = (s) => (typeof s === 'string' ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const stripParens = (s) => s.replace(/\([^)]*\)/g, '');
function judgeName(s) {
  const n = stripParens(s).replace(/`/g, '').trim();
  return RENAMES[n] ?? n;
}
const judgeNames = (s) => [...new Set(stripParens(s).split(',').map(judgeName).filter(Boolean))];
function tokenFigure(s) {
  const m = String(s ?? '').replace(/`/g, '').trim().match(/^~?([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}
const fmt = (n) => n.toLocaleString('en-GB');
// A cluster's C number, whether the cell holds C01 or a link such as [C01](aggregate-by-priority.md#C01).
const clusterId = (s) => (String(s ?? '').match(/\bC\d+\b/) || [String(s ?? '').trim()])[0];

function table(lines, headerTest, from = 0) {
  const i = lines.findIndex((l, k) => k >= from && l.startsWith('|') && headerTest(cells(l)));
  if (i < 0) return null;
  const header = cells(lines[i]);
  const rows = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) {
    const c = cells(lines[j]);
    rows.push(Object.fromEntries(header.map((h, k) => [h, c[k] ?? ''])));
  }
  return rows;
}

// The model's family and version, from however the run recorded it: "Haiku 5.5 (`claude-haiku-5-5`)
// [light]", "`claude-haiku-4-5-20251001`", "opus (session default)".
function modelName(cell) {
  const s = String(cell ?? '');
  const id = s.match(/claude-(fable|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?\b/i);
  const cap = (w) => w[0].toUpperCase() + w.slice(1).toLowerCase();
  if (id) return `${cap(id[1])} ${id[2]}${id[3] ? `.${id[3]}` : ''}`;
  const named = s.match(/\b(fable|opus|sonnet|haiku)\b(?:\s+(\d+(?:\.\d+)?))?/i);
  if (named) return named[2] ? `${cap(named[1])} ${named[2]}` : cap(named[1]);
  return 'not recorded';
}
function modelTier(cell) {
  const m = String(cell ?? '').match(/\[(frontier|strong|standard|light)\]/i);
  return m ? m[1].toLowerCase() : 'not recorded';
}

// The diff a run reviewed: its id without the round number.
const diffIdOf = (runId) => runId.replace(/-\d+$/, '');

// A run file's front matter (../run-files.md), or null when the file, or its front matter, is absent.
function frontMatter(dir, file) {
  const p = path.join(dir, file);
  return fs.existsSync(p) ? tryFrontMatter(fs.readFileSync(p, 'utf8')) : null;
}

// The run's date: meta-review.md's started, else the first judge file's Date line, else the
// outcome's checked date.
function runDate(dir, outcomeText) {
  const started = frontMatter(dir, 'meta-review.md')?.started;
  if (typeof started === 'string' && /^\d{4}-\d{2}-\d{2}/.test(started)) return started.slice(0, 10);
  try {
    for (const f of fs.readdirSync(dir).filter((x) => /^J\d+-.*\.md$/.test(x)).sort()) {
      const m = fs.readFileSync(path.join(dir, f), 'utf8').match(/\*\*Date:\*\*\s*(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
  } catch {
    // fall through to the outcome's date
  }
  const checked = tryFrontMatter(outcomeText)?.checked;
  if (typeof checked === 'string') return checked;
  return (outcomeText.match(/^Checked:\s*(\d{4}-\d{2}-\d{2})/m) || [])[1] ?? 'not recorded';
}

// Clusters the aggregate passed (🙈), or null when no aggregate in the folder marks its clusters.
function passedClusters(dir) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^aggregate-by-.*\.md$/.test(f));
  } catch {
    return null;
  }
  for (const f of files) {
    const passed = new Set();
    let marked = false;
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^#{2,4}\s.*?\b(C\d+)\b/);
      if (!m) continue;
      if (line.includes('🙈')) {
        passed.add(m[1]);
        marked = true;
      } else if (line.includes('🙋')) marked = true;
    }
    if (marked) return passed;
  }
  return null;
}

// The meta-review version a run recorded in the header of its meta-review.md: "0.1.0 (abc1234, uncommitted
// changes)", "unversioned (before 0.1.0)", or an empty string when the file or the line is absent.
function runVersion(dir) {
  const v = frontMatter(dir, 'meta-review.md')?.meta_review;
  if (v && typeof v.version === 'string') {
    if (v.version === 'unversioned') return 'unversioned (before 0.1.0)';
    return v.commit ? `${v.version} (${v.commit}${v.uncommitted ? ', uncommitted changes' : ''})` : v.version;
  }
  const file = path.join(dir, 'meta-review.md');
  if (!fs.existsSync(file)) return '';
  const m = fs.readFileSync(file, 'utf8').match(/^\*\*Meta-review:\*\* *(.+?) *$/m);
  return m ? m[1] : '';
}

// Support agents that serve the whole run, not one judge: the search, panel and recorder subagents.
// Their tokens are recorded for the run and added to no judge.
const RUN_SUPPORT = /^(search|panel|recorder)\b/i;

// One settled run, as one record per judge: the figures the Runs table and the scoring rules need.
function readRun(dir, root, notes) {
  const run = path.relative(root, dir);
  const runId = runIdOf(dir);
  const file = path.join(dir, 'outcome.md');
  if (!fs.existsSync(file)) return { run, settled: false, why: 'no outcome.md' };
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  const fm = tryFrontMatter(text);
  const status = fm?.status ?? (text.match(/^Status:\s*(\S+)/m) || [])[1];
  const judges = table(lines, (h) => h[0] === 'Judge' && h[1] === 'J');
  if (status !== 'settled') return { run, settled: false, why: `status ${status ?? 'missing'}` };
  if (!judges) return { run, settled: false, why: 'no per-judge table' };

  const rows = [];
  const reused = new Set();
  const lint = new Set();
  for (const r of judges) {
    const name = judgeName(r.Judge);
    const group = (r.Group ?? '').trim().toLowerCase() || DEFAULT_GROUPS[name] || 'code';
    if (group === 'lint') {
      lint.add(name);
      continue;
    }
    if (/reused/i.test(r.J)) {
      reused.add(name);
      notes.reusedDropped.push({ judge: name, run, from: r.J });
      continue;
    }
    const tokens = tokenFigure(r.Tokens);
    if (tokens === null) notes.zeroTokens.push({ judge: name, run, recorded: r.Tokens });
    else if (/\(/.test(r.Tokens)) notes.annotatedTokens.push({ judge: name, run, recorded: r.Tokens, counted: tokens });
    const former = RENAMES[stripParens(r.Judge).replace(/`/g, '').trim()] !== undefined;
    rows.push({ name, j: r.J, tokens: tokens ?? 0, model: r.Model, brief: r['Brief version'], group, former });
  }
  const kept = new Set(rows.map((r) => r.name));
  for (const n of [...reused]) if (kept.has(n)) reused.delete(n);
  const groupOf = new Map(rows.map((r) => [r.name, r.group]));

  const jToName = new Map();
  for (const r of rows) for (const j of r.j.replace(/`/g, '').split(/[,\s]+/).filter(Boolean)) jToName.set(j, r.name);
  const support = [];
  for (const r of table(lines, (h) => h[0] === 'Serves') || []) {
    const name = jToName.get(r.Serves.replace(/`/g, '').trim());
    const tokens = tokenFigure(r.Tokens);
    if (name && tokens !== null) support.push({ name, tokens });
    else if (!name && tokens !== null && RUN_SUPPORT.test(stripParens(r.Agent).replace(/`/g, '').trim())) {
      notes.runSupport.push({ run, agent: r.Agent.replace(/`/g, '').trim(), tokens });
    } else notes.unmatchedSupport.push({ run, serves: r.Serves, recorded: r.Tokens });
  }

  const escaped = new Set(
    (table(lines, (h) => h[0] === 'C' && h[1] === 'Found') || []).map((r) => clusterId(r.C)).filter((c) => /^C\d+$/.test(c)),
  );
  const passed = passedClusters(dir);
  const clusters = [];
  const fixed = [];
  for (const c of table(lines, (h) => h[0] === 'C' && h[2] === 'Judges') || []) {
    const verdict = c.Verdict.replace(/`/g, '').trim();
    if (/^excluded/i.test(verdict)) continue;
    const severity = (c.Severity ?? '').trim().toLowerCase();
    const isEscaped = escaped.has(clusterId(c.C));
    const kind = (c.Kind ?? '').trim().toLowerCase() || (/^`?commit message/i.test(c['File:line'].trim()) ? 'message' : 'code');
    const all = judgeNames(c.Judges).filter((n) => !reused.has(n) && !lint.has(n));
    clusters.push({
      c: clusterId(c.C),
      where: c['File:line'].replace(/\s+/g, ' ').trim(),
      kind,
      severity: ['major', 'minor'].includes(severity) ? severity : 'unrecorded',
      names: all,
      fixed: /^fixed\b/i.test(verdict),
      escaped: isEscaped,
      passed: passed ? passed.has(clusterId(c.C)) : null,
    });
    if (!/^fixed\b/i.test(verdict)) continue;
    // A judge is credited only for clusters of its own group's kind; lint judges never.
    const names = all.filter((n) => (groupOf.get(n) ?? 'code') === kind);
    if (!names.length) continue;
    fixed.push({ c: clusterId(c.C), kind, names, escaped: isEscaped, weight: isEscaped ? WEIGHTS.escaped : WEIGHTS[severity] ?? WEIGHTS.unrecorded });
  }
  const missedTable = table(lines, (h) => h[0] === 'File:line' && h[1] === 'Severity');
  const missed = Number.isInteger(fm?.fixes_no_judge_raised)
    ? fm.fixes_no_judge_raised
    : missedTable
      ? missedTable.filter((r) => !/^none$/i.test(r['File:line'])).length
      : null;

  // One record per judge name: re-runs and fan-out parts are summed, support tokens added.
  const date = runDate(dir, text);
  const metaReview = runVersion(dir);
  const records = new Map();
  for (const row of rows) {
    const rec =
      records.get(row.name) ??
      records
        .set(row.name, {
          runId,
          date,
          judge: row.name,
          group: row.group,
          models: new Set(),
          tiers: new Set(),
          tokens: 0,
          former: false,
          briefs: new Set(),
        })
        .get(row.name);
    rec.tokens += row.tokens;
    rec.models.add(modelName(row.model));
    rec.tiers.add(modelTier(row.model));
    rec.former ||= row.former;
    if (row.brief && !/not recorded/i.test(row.brief)) rec.briefs.add(row.brief);
  }
  for (const s of support) if (records.has(s.name)) records.get(s.name).tokens += s.tokens;
  const out = [];
  for (const rec of records.values()) {
    const raised = clusters.filter((c) => c.names.includes(rec.judge));
    const ownFixed = fixed.filter((f) => f.kind === rec.group);
    const mine = ownFixed.filter((f) => f.names.includes(rec.judge));
    out.push({
      runId: rec.runId,
      date: rec.date,
      judge: rec.judge,
      group: rec.group,
      model: [...rec.models].join(' + '),
      tier: [...rec.tiers].join(' + '),
      metaReview,
      tokens: rec.tokens,
      raised: raisedText(raised),
      raisedCount: raised.length,
      raisedWhere: raised.map((c) => c.where),
      fixed: mine.length,
      credited: mine.reduce((a, f) => a + 1 / f.names.length, 0),
      sole: mine.filter((f) => f.names.length === 1).length,
      weighted: mine.reduce((a, f) => a + f.weight, 0),
      soleWeighted: mine.filter((f) => f.names.length === 1).reduce((a, f) => a + f.weight, 0),
      passed: passed ? raised.filter((c) => c.passed).length : null,
      escaped: raised.filter((c) => c.escaped).length,
      runFixed: ownFixed.length,
      runWeighted: ownFixed.reduce((a, f) => a + f.weight, 0),
      fixedWhere: raised.filter((c) => c.fixed).map((c) => c.where),
      former: rec.former,
      briefs: [...rec.briefs],
    });
  }
  return { run, runId, settled: true, records: out, missed };
}

// "code: 1 major, 4 minor; message: 2 unrecorded", or "none".
function raisedText(raised) {
  const parts = [];
  for (const kind of ['code', 'message']) {
    const ofKind = raised.filter((c) => c.kind === kind);
    if (!ofKind.length) continue;
    const by = ['major', 'minor', 'unrecorded']
      .map((s) => [s, ofKind.filter((c) => c.severity === s).length])
      .filter(([, n]) => n)
      .map(([s, n]) => `${n} ${s}`);
    parts.push(`${kind}: ${by.join(', ')}`);
  }
  return parts.join('; ') || 'none';
}

// The synthesis agent's tokens, from meta-review.md's "Total spend, by model" row, when recorded.
function synthesisTokens(dir) {
  const fromFm = frontMatter(dir, 'meta-review.md')?.synthesis?.tokens;
  if (Number.isInteger(fromFm)) return fromFm;
  const file = path.join(dir, 'meta-review.md');
  if (!fs.existsSync(file)) return null;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.startsWith('|')) continue;
    const c = cells(line);
    if (c[0].replace(/\*/g, '') !== 'Synthesis') continue;
    const t = tokenFigure(c[c.length - 1]);
    if (t !== null) return t;
  }
  return null;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const p90 = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.9 * s.length) - 1)];
};

function projectRoot(opts) {
  if (typeof opts.project === 'string') return path.resolve(opts.project);
  try {
    return execFileSync('git', ['-C', opts.root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}
const settingsDir = (project) => (project ? path.join(project, '.claude', 'meta-review') : null);

// The Quick default: --default, else the project's quick.md, else the published default.
function quickDefault(opts, project) {
  if (typeof opts.default === 'string') return { source: 'argument', judges: list(opts.default).map((n) => RENAMES[n] ?? n) };
  const dir = settingsDir(project);
  const quick = dir && path.join(dir, 'quick.md');
  if (quick && fs.existsSync(quick)) {
    const judges = [...fs.readFileSync(quick, 'utf8').matchAll(/^\s*[-*]\s+`([^`]+)`/gm)].map((m) => RENAMES[m[1]] ?? m[1]);
    if (judges.length) return { source: quick, judges };
  }
  const blind = dir && fs.existsSync(path.join(dir, 'blind-spots.md'));
  return { source: 'published', judges: blind ? [...PUBLISHED_DEFAULT, 'blind-spots'] : [...PUBLISHED_DEFAULT] };
}

// Runs from the local outcome.md files.
function loadLocal(root, current) {
  const notes = { reusedDropped: [], zeroTokens: [], annotatedTokens: [], unmatchedSupport: [], runSupport: [], skipped: [] };
  const dirs = findRuns(root).filter((d) => !current || path.resolve(d) !== path.resolve(current));
  const runs = [];
  const synthesis = [];
  for (const d of dirs.sort()) {
    const r = readRun(d, root, notes);
    if (r.settled) runs.push(r);
    else notes.skipped.push({ run: r.run, why: r.why });
    const s = synthesisTokens(d);
    if (s !== null) synthesis.push(s);
  }
  return { dirs, runs, synthesis, notes };
}

// The Runs and Head to head tables of an outcome summary, or empty tables when the file is absent.
function readSummary(file) {
  if (!file || !fs.existsSync(file)) return { runs: [], headToHead: [] };
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const runRows = table(lines, (h) => h[0] === 'Run' && h[2] === 'Judge') || [];
  const runs = runRows.map((r) => {
    const [runFixed, runWeighted] = (r['Run fixed'] ?? '').split('/').map((x) => Number(x.trim()) || 0);
    return {
      runId: r.Run.replace(/`/g, ''),
      date: r.Date,
      judge: judgeName(r.Judge),
      group: r.Group,
      model: r.Model,
      tier: r.Tier,
      metaReview: r['Meta-review'] ?? '',
      tokens: tokenFigure(r.Tokens) ?? 0,
      raised: r.Raised,
      raisedCount: [...r.Raised.matchAll(/(\d+) (?:major|minor|unrecorded)/g)].reduce((a, m) => a + Number(m[1]), 0),
      fixed: Number(r.Fixed) || 0,
      credited: Number(r.Credited) || 0,
      sole: Number(r.Sole) || 0,
      weighted: Number(r.Weighted) || 0,
      // A summary written before the column existed, and the seed, give no figure: null, not 0.
      soleWeighted: /^\d/.test(r['Sole weighted'] ?? '') ? Number(r['Sole weighted']) : null,
      passed: /^\d+$/.test(r.Passed) ? Number(r.Passed) : null,
      escaped: Number(r.Escaped) || 0,
      runFixed,
      runWeighted,
      former: /former name/.test(r.Judge),
      briefs: [],
    };
  });
  const h2h = table(lines, (h) => h[0] === 'Judge' && h[1] === 'Runs') || [];
  return { runs, headToHead: h2h };
}

// Groups records into runs, keyed by run id.
function byRun(records) {
  const m = new Map();
  for (const r of records) (m.get(r.runId) ?? m.set(r.runId, []).get(r.runId)).push(r);
  return m;
}
const qualifyingCount = (records, defaults) => {
  const d = new Set(defaults);
  return [...byRun(records).values()].filter((rs) => rs.some((r) => !d.has(r.judge))).length;
};

// Local runs first. When fewer than MIN_QUALIFYING of them qualify, add the repository summary's runs
// that are not local, then the seed's.
function loadRecords(opts, project, defaults) {
  const local = loadLocal(opts.root, opts.current);
  let records = local.runs.flatMap((r) => r.records);
  const sources = { local: local.runs.length, summary: 0, seed: 0 };
  const summaryFile = typeof opts.summary === 'string' ? opts.summary : settingsDir(project) && path.join(settingsDir(project), 'outcome-summary.md');
  for (const [key, file] of [
    ['summary', summaryFile],
    ['seed', SEED],
  ]) {
    if (qualifyingCount(records, defaults) >= MIN_QUALIFYING) break;
    const have = new Set(records.map((r) => r.runId));
    const extra = readSummary(file).runs.filter((r) => !have.has(r.runId));
    sources[key] = byRun(extra).size;
    records = records.concat(extra.map((r) => ({ ...r, source: key })));
  }
  return { ...local, records, sources };
}

// Tokens per run for each judge, over every settled run (qualifying or not): cost does not depend
// on whether the panel went beyond the default set.
function costs(records) {
  const per = new Map();
  for (const r of records) if (r.tokens > 0) (per.get(r.judge) ?? per.set(r.judge, []).get(r.judge)).push(r.tokens);
  return per;
}

function estimate(judges, per, synthesis) {
  const known = [];
  const tooFew = [];
  for (const j of judges) {
    const xs = per.get(j) ?? [];
    if (xs.length < MIN_RUNS) tooFew.push({ judge: j, runsWithTokens: xs.length });
    else known.push({ judge: j, runs: xs.length, median: median(xs), p90: p90(xs) });
  }
  const synth = synthesis.length >= MIN_RUNS ? { runs: synthesis.length, median: median(synthesis), p90: p90(synthesis) } : null;
  const typical = known.reduce((a, k) => a + k.median, 0) + (synth?.median ?? 0);
  const high = known.reduce((a, k) => a + k.p90, 0) + (synth?.p90 ?? 0);
  const spread = [...known].sort((a, b) => b.p90 - b.median - (a.p90 - a.median))[0] ?? null;
  return {
    judges: judges.length,
    typical,
    high,
    synthesis: synth ?? { included: false, runsWithTokens: synthesis.length },
    tooFew,
    biggestSpread: spread && spread.p90 > 2 * spread.median ? spread : null,
    perJudge: known,
  };
}

function rank(records, defaults) {
  const defaultSet = new Set(defaults);
  const runs = byRun(records);
  const qualifying = [...runs.values()].filter((rs) => rs.some((r) => !defaultSet.has(r.judge)));
  const stats = new Map();
  const get = (n) => stats.get(n) ?? stats.set(n, { runs: 0, credit: 0, sole: 0, tokens: 0, soleWeighted: 0, soleTokens: 0, models: new Set(), briefs: new Set() }).get(n);
  for (const rs of qualifying) {
    for (const r of rs) {
      const s = get(r.judge);
      s.runs++;
      s.tokens += r.tokens;
      s.credit += r.credited;
      s.sole += r.sole;
      // Sole weighted fixes are known only for runs that recorded them; the tokens of the others stay out of
      // that figure's denominator.
      if (r.soleWeighted !== null && r.soleWeighted !== undefined) {
        s.soleWeighted += r.soleWeighted;
        s.soleTokens += r.tokens;
      }
      if (r.model && r.model !== 'not recorded') s.models.add(r.model);
      for (const b of r.briefs) s.briefs.add(b);
    }
  }
  const all = [...stats].map(([judge, s]) => ({
    judge,
    qualifyingRuns: s.runs,
    creditedFixes: +s.credit.toFixed(2),
    soleFixes: s.sole,
    tokens: s.tokens,
    perHundredK: s.tokens ? +(s.credit / (s.tokens / 1e5)).toFixed(2) : null,
    soleWeightedFixes: s.soleWeighted,
    soleWeightedPerHundredK: s.soleTokens ? +(s.soleWeighted / (s.soleTokens / 1e5)).toFixed(2) : null,
    models: [...s.models],
    briefVersions: [...s.briefs],
    inDefault: defaultSet.has(judge),
  }));
  const tooFewRuns = all.filter((j) => j.qualifyingRuns < MIN_RUNS);
  const ranked = all
    .filter((j) => j.qualifyingRuns >= MIN_RUNS)
    .map((j) => ({ ...j, excluded: j.creditedFixes / j.qualifyingRuns < MIN_FIXES_PER_RUN }))
    .sort((a, b) => a.excluded - b.excluded || (b.perHundredK ?? 0) - (a.perHundredK ?? 0));
  const enough = qualifying.length >= MIN_QUALIFYING;
  const additions = enough ? ranked.filter((j) => !j.excluded && !j.inDefault).slice(0, MAX_ADDITIONS) : [];
  return { qualifyingRuns: qualifying.length, enoughHistory: enough, ranked, tooFewRuns, additions };
}

// Detection rate: of the fixed clusters of its own group's kind in the runs where a judge was present,
// the share (weighted by severity) that it raised. Absent runs count neither way. Over every settled
// run, qualifying or not. Each judge is pulled towards the pooled rate of its own group.
function detection(records, per) {
  const s = new Map();
  const get = (n, group) =>
    s.get(n) ?? s.set(n, { group, present: 0, former: 0, found: 0, of: 0, foundRaw: 0, ofRaw: 0, sole: 0, escaped: 0 }).get(n);
  for (const r of records) {
    const j = get(r.judge, r.group);
    j.present++;
    if (r.former) j.former++;
    j.of += r.runWeighted;
    j.ofRaw += r.runFixed;
    j.found += r.weighted;
    j.foundRaw += r.fixed;
    j.sole += r.sole;
    j.escaped += r.escaped;
  }
  const pooled = {};
  for (const g of new Set([...s.values()].map((j) => j.group))) {
    const js = [...s.values()].filter((j) => j.group === g);
    pooled[g] = js.reduce((a, j) => a + j.found, 0) / (js.reduce((a, j) => a + j.of, 0) || 1);
  }
  return [...s]
    .map(([judge, j]) => {
      const xs = per.get(judge) ?? [];
      const medianTokens = xs.length ? median(xs) : null;
      const rate = j.of ? j.found / j.of : null;
      // With no fixed cluster of its kind to measure against, a judge has no rate, not the pooled one.
      const shrunk = j.of ? (j.found + SHRINK * pooled[j.group]) / (j.of + SHRINK) : null;
      return {
        judge,
        group: j.group,
        runsPresent: j.present,
        runsUnderFormerName: j.former,
        fixedWhilePresent: j.ofRaw,
        raised: j.foundRaw,
        rawRate: j.ofRaw ? +(j.foundRaw / j.ofRaw).toFixed(2) : null,
        rate: rate === null ? null : +rate.toFixed(2),
        shrunkRate: shrunk === null ? null : +shrunk.toFixed(2),
        soleFixes: j.sole,
        escapedCaught: j.escaped,
        medianTokens,
        weightedFixesPerHundredK: medianTokens && j.present ? +(j.found / j.present / (medianTokens / 1e5)).toFixed(2) : null,
      };
    })
    .sort((a, b) => a.group.localeCompare(b.group) || (b.shrunkRate ?? -1) - (a.shrunkRate ?? -1));
}

// ---- Summary mode ----

// One judge on one diff under two models: pairs of runs of the same diff whose records for the judge
// name different models. Clusters are numbered per run, so overlap is matched by File:line text.
function headToHead(records) {
  const out = [];
  const byKey = new Map();
  for (const r of records) {
    const k = `${r.judge}\u0000${diffIdOf(r.runId)}`;
    (byKey.get(k) ?? byKey.set(k, []).get(k)).push(r);
  }
  for (const rs of byKey.values()) {
    rs.sort((a, b) => a.runId.localeCompare(b.runId));
    for (let i = 0; i < rs.length; i++) {
      for (let j = i + 1; j < rs.length; j++) {
        const [a, b] = [rs[i], rs[j]];
        if (a.model === b.model) continue;
        const bWhere = new Set(b.raisedWhere);
        out.push({
          judge: a.judge,
          runs: [a.runId, b.runId],
          models: [a.model, b.model],
          clusters: [a.raisedCount, b.raisedCount],
          overlap: new Set(a.raisedWhere.filter((w) => bWhere.has(w))).size,
          fixed: [a.fixed, b.fixed],
          tokens: [a.tokens, b.tokens],
        });
      }
    }
  }
  return out;
}

const runsRow = (r) =>
  [
    `\`${r.runId}\``,
    r.date,
    r.former ? `\`${r.judge}\` (former name)` : `\`${r.judge}\``,
    r.group,
    r.model,
    r.tier,
    r.metaReview ?? '',
    fmt(r.tokens),
    r.raised,
    r.fixed,
    r.credited.toFixed(3),
    r.sole,
    r.passed === null ? '—' : r.passed,
    r.escaped,
    `${r.runFixed} / ${r.runWeighted}`,
    r.weighted,
    r.soleWeighted ?? '—',
  ].join(' | ');
const h2hRow = (h) =>
  [
    `\`${h.judge}\``,
    h.runs.map((x) => `\`${x}\``).join(', '),
    h.models[0],
    h.models[1],
    `${h.clusters[0]} / ${h.clusters[1]}`,
    h.overlap,
    `${h.fixed[0]} / ${h.fixed[1]}`,
    `${fmt(h.tokens[0])} / ${fmt(h.tokens[1])}`,
  ].join(' | ');

function judgesTable(records) {
  const m = new Map();
  for (const r of records) {
    const k = `${r.judge}\u0000${r.model}`;
    const j = m.get(k) ?? m.set(k, { judge: r.judge, model: r.model, group: r.group, runs: 0, found: 0, of: 0, tokens: 0, fixed: 0, last: '' }).get(k);
    j.runs++;
    j.found += r.fixed;
    j.of += r.runFixed;
    j.tokens += r.tokens;
    j.fixed += r.fixed;
    if (r.date > j.last) j.last = r.date;
  }
  return [...m.values()]
    .sort((a, b) => a.judge.localeCompare(b.judge) || a.model.localeCompare(b.model))
    .map((j) =>
      [
        `\`${j.judge}\``,
        j.model,
        j.runs,
        `${j.group}: ${j.of ? (j.found / j.of).toFixed(2) : 'no rate'} (${j.found} / ${j.of})`,
        j.fixed && j.tokens ? fmt(Math.round(j.tokens / j.fixed)) : '—',
        j.last,
      ].join(' | '),
    );
}

function writeSummary(file, records, h2hRows, seed) {
  const runsHeader = '| Run | Date | Judge | Group | Model | Tier | Meta-review | Tokens | Raised | Fixed | Credited | Sole | Passed | Escaped | Run fixed | Weighted | Sole weighted |';
  const runsRule = '| --- | --- | --- | --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |';
  const text = [
    seed ? '# Outcome summary — seed' : '# Outcome summary',
    '',
    '<!-- toc: none -->',
    '',
    seed
      ? 'Shipped with the meta-review skill and read by judge scoring only when a project has too little history of its own. Anonymised: run ids are numbered, dates are months, and only judges the skill can offer without another skill installed are listed. Written by `score-judges.mjs summary --anonymise`; do not edit by hand.'
      : 'Written by the meta-review skill\'s `score-judges.mjs summary` from the settled `outcome.md` files, merged with the rows already here by run id. Judge scoring reads it when local history is thin. No comment text. Do not edit by hand.',
    '',
    'Columns: **Meta-review** is the version of the skill that made the run, from the `**Meta-review:**` line of its `meta-review.md`, blank when the run recorded none. **Raised** counts clusters by kind and severity. **Fixed**, **Credited** (a fix shared by k judges credits each 1/k) and **Sole** count fixed clusters of the judge\'s own kind. **Passed** counts raised clusters the aggregate passed, or `—` when unrecorded. **Escaped** counts raised clusters later found after landing. **Run fixed** is the run\'s fixed clusters of the judge\'s kind, as count / severity-weighted count; **Weighted** is the judge\'s share of that weight. **Sole weighted** is the weight of the fixed clusters that only this judge raised, or `—` where the row was written before the column existed.',
    '',
    '## Runs',
    '',
    runsHeader,
    runsRule,
    ...records.map((r) => `| ${runsRow(r)} |`),
    '',
    '## Judges',
    '',
    '| Judge | Model | Runs | Detection rate by group | Tokens per fix | Last seen |',
    '| --- | --- | ---: | --- | ---: | --- |',
    ...judgesTable(records).map((r) => `| ${r} |`),
    '',
    '## Head to head',
    '',
    'One judge on one diff under two models. Overlap counts clusters both raised, matched by File:line, because each run numbers its own clusters.',
    '',
    '| Judge | Runs | Model A | Model B | Clusters A / B | Overlap | Fixed A / B | Tokens A / B |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: |',
    ...(h2hRows.length ? h2hRows.map((r) => `| ${r} |`) : ['| none | — | — | — | — | — | — | — |']),
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function summaryMode(opts, project) {
  const out = typeof opts.out === 'string' ? opts.out : settingsDir(project) && path.join(settingsDir(project), 'outcome-summary.md');
  if (!out) {
    console.error('summary: no --out and no project root to write <project>/.claude/meta-review/outcome-summary.md into');
    process.exit(2);
  }
  const local = loadLocal(opts.root);
  let records = local.runs.flatMap((r) => r.records);
  let h2h = headToHead(records).map(h2hRow);
  if (opts.anonymise) {
    records = records.filter((r) => PUBLISHED_JUDGES.has(r.judge));
    const ids = new Map();
    const order = [...new Set([...records].sort((a, b) => a.date.localeCompare(b.date) || a.runId.localeCompare(b.runId)).map((r) => r.runId))];
    order.forEach((id, i) => ids.set(id, `run-${String(i + 1).padStart(3, '0')}`));
    const anon = (r) => ({ ...r, runId: ids.get(r.runId), date: r.date.slice(0, 7), metaReview: (r.metaReview ?? '').replace(/ *\(.*$/, ''), briefs: [] });
    const pairs = headToHead(records).map((h) => ({ ...h, runs: h.runs.map((x) => ids.get(x)) }));
    records = records.map(anon).sort((a, b) => a.runId.localeCompare(b.runId) || a.judge.localeCompare(b.judge));
    h2h = pairs.map(h2hRow);
  } else {
    // Merge: local runs replace the summary's rows for the same run id; other rows are kept.
    const existing = readSummary(out);
    const have = new Set(records.map((r) => r.runId));
    records = records
      .concat(existing.runs.filter((r) => !have.has(r.runId)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.runId.localeCompare(b.runId) || a.judge.localeCompare(b.judge));
    const fresh = new Set(h2h.map((r) => r.split(' | ').slice(0, 2).join(' | ')));
    for (const row of existing.headToHead) {
      if (row.Judge === 'none') continue;
      const line = [row.Judge, row.Runs, row['Model A'], row['Model B'], row['Clusters A / B'], row.Overlap, row['Fixed A / B'], row['Tokens A / B']].join(' | ');
      if (!fresh.has(`${row.Judge} | ${row.Runs}`)) h2h.push(line);
    }
  }
  writeSummary(out, records, h2h, !!opts.anonymise);
  console.log(JSON.stringify({ wrote: out, runs: byRun(records).size, rows: records.length, headToHead: h2h.length, skipped: local.notes.skipped.length }, null, 2));
}

// ---- Main ----

const { mode, opts } = parseArgs(process.argv.slice(2));
if (typeof opts.root !== 'string' || !['rank', 'estimate', 'summary'].includes(mode)) {
  console.error(
    'usage: score-judges.mjs rank --root <dir> [--current <dir>] [--default <a,b,c>] [--project <dir>] [--summary <file>]\n' +
      '       score-judges.mjs estimate --root <dir> --judges <a,b,c> [--project <dir>] [--summary <file>]\n' +
      '       score-judges.mjs summary --root <dir> [--project <dir>] [--out <file>] [--anonymise]',
  );
  process.exit(2);
}
const project = projectRoot(opts);

if (mode === 'summary') {
  summaryMode(opts, project);
} else {
  const quick = quickDefault(opts, project);
  const { dirs, runs, records, synthesis, notes, sources } = loadRecords(opts, project, quick.judges);
  const per = costs(records);
  if (mode === 'estimate') {
    console.log(JSON.stringify({ sources, ...estimate(list(opts.judges), per, synthesis) }, null, 2));
  } else {
    const r = rank(records, quick.judges);
    const quickSet = [...quick.judges, ...r.additions.map((a) => a.judge)];
    // The Quick set as it was before the last chain of rounds, so the output can name what changed since.
    const selection = loadSelectionRuns(opts.root, opts.current);
    const lastIds = lastChainIds(selection.runs);
    const before = rank(records.filter((x) => !lastIds.has(x.runId)), quick.judges);
    const prevQuickSet = [...quick.judges, ...before.additions.map((a) => a.judge)];
    const rankFigures = Object.fromEntries(r.additions.map((a) => [a.judge, a]));
    console.log(
      JSON.stringify(
        {
          previousRuns: dirs.length,
          settledOutcomeReports: runs.length,
          sources,
          defaultSource: quick.source,
          defaultSet: quick.judges,
          ...r,
          quickSet,
          quickEstimate: estimate(quickSet, per, synthesis),
          ...selectionReport(selection, { quickSet, prevQuickSet, rankFigures }),
          detection: detection(records, per),
          missedByAll: {
            runsChecked: runs.filter((x) => x.missed !== null).length,
            fixesNoJudgeRaised: runs.reduce((a, x) => a + (x.missed ?? 0), 0),
          },
          notes,
        },
        null,
        2,
      ),
    );
  }
}
