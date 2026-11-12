#!/usr/bin/env node
// Adds YAML front matter (../schema.md) to the files of meta-review runs written before the skill
// wrote it, built from each file's body. A value goes in only when the body states it in a form this
// script parses exactly; every other field is null. A file that already has front matter is never
// changed.
//
//   node add-front-matter.mjs [--dry-run] [--min-age <minutes>] <run folder> [<run folder> ...]
//
// --dry-run   print the front matter each file would get, and its null fields, and write nothing.
// --min-age   skip a file modified less than this many minutes ago, and report it.
//
// Prints a JSON summary: files given front matter (or that would be), files skipped and why, and the
// count of null fields by field name.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasFrontMatter, nullPaths, toYaml, withFrontMatter } from './front-matter.mjs';

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// Every table in the text whose header passes the test, as row objects keyed by header cell.
function table(lines, headerTest) {
  const i = lines.findIndex((l) => l.startsWith('|') && headerTest(cells(l)));
  if (i < 0) return null;
  const header = cells(lines[i]);
  const rows = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) {
    const c = cells(lines[j]);
    rows.push(Object.fromEntries(header.map((h, k) => [h, c[k] ?? ''])));
  }
  return rows;
}

const line = (text, label) => (text.match(new RegExp(`^\\s*(?:- )?\\*\\*${label}:\\*\\*[ \\t]*(.*?)[ \\t]*$`, 'm')) || [])[1] ?? null;
const SHA = /^[0-9a-f]{7,40}$/;
const plainInt = (s) => {
  const t = String(s ?? '').replace(/\*\*/g, '').trim();
  return /^\d{1,3}(,\d{3})*$|^\d+$/.test(t) ? Number(t.replace(/,/g, '')) : null;
};

// "0.1.0 (abc1234, uncommitted changes)", "0.1.0 (abc1234)", "0.1.0", "unknown",
// "unversioned (before 0.1.0)"; null for anything else.
export function parseVersionLine(s) {
  if (s === null) return null;
  const v = s.replace(/`/g, '').trim();
  if (/^unversioned\b/.test(v)) return { version: 'unversioned', commit: null, uncommitted: null };
  if (v === 'unknown') return { version: 'unknown', commit: null, uncommitted: null };
  const m = v.match(/^(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?: \(([0-9a-f]{7,40})(, uncommitted changes)?\))?$/);
  if (!m) return null;
  return { version: m[1], commit: m[2] ?? null, uncommitted: m[2] ? Boolean(m[3]) : null };
}

// "3 files changed, 40 insertions(+), 5 deletions(-)"; git leaves out a part that is zero.
export function parseStat(s) {
  if (!s) return null;
  const m = s.replace(/`/g, '').match(/^(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?\.?$/);
  return m ? { files: Number(m[1]), insertions: Number(m[2] ?? 0), deletions: Number(m[3] ?? 0) } : null;
}

// The ticket, slug, SHA and round from a run folder's name.
export function parseFolder(name) {
  const m = name.match(/^meta-review-(?:(.*)-)?([0-9a-f]{7,40})-(\d+)$/);
  if (!m) return { ticket: null, slug: null, sha: null, round: null };
  const rest = m[1] ?? '';
  const t = rest.match(/^([A-Z][A-Z0-9]*-\d+)(?:-(.+))?$/);
  const slug = t ? t[2] ?? null : rest || null;
  return {
    ticket: t ? t[1] : null,
    slug: slug && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ? slug : null,
    sha: m[2],
    round: Number(m[3]),
  };
}

// A model cell or line: "Sonnet 5 (`claude-sonnet-5`) [standard]".
function parseModel(s) {
  const id = (String(s ?? '').match(/`(claude-[a-z0-9.-]+|[a-z][a-z0-9.-]*-\d[a-z0-9.-]*)`/) || [])[1] ?? null;
  const tier = (String(s ?? '').match(/\[(frontier|strong|standard|light)\]/) || [])[1] ?? null;
  return { model: id, tier };
}

const KINDS = { 'plain skill': 'skill', 'forked skill': 'skill', 'slash command': 'skill', skill: 'skill', 'built-in': 'built-in', prompt: 'prompt' };
const kindOf = (s) => KINDS[String(s ?? '').replace(/`/g, '').trim().toLowerCase()] ?? null;
const roleOf = (s) =>
  String(s ?? '')
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || null;

const read = (f) => fs.readFileSync(f, 'utf8');
const judgeFiles = (dir) =>
  fs
    .readdirSync(dir)
    .filter((f) => /^J\d+-.*\.md$/.test(f))
    .sort((a, b) => Number(a.match(/^J(\d+)/)[1]) - Number(b.match(/^J(\d+)/)[1]));

// The value every judge file gives, or null when they disagree or any lacks it.
function agreed(values) {
  if (!values.length || values.some((v) => v === null)) return null;
  const s = new Set(values.map((v) => JSON.stringify(v)));
  return s.size === 1 ? values[0] : null;
}

// The SHA and fixed point from a judge's `**SHA:**` line: "`abc1234def` (range 1234567abc...abc1234def)".
function judgeSha(text) {
  const s = line(text, 'SHA');
  if (!s) return { sha: null, fixedPoint: null };
  const sha = (s.match(/^`([0-9a-f]{7,40})`/) || [])[1] ?? null;
  const range = s.match(/\b([0-9a-f]{7,40})\.{2,3}([0-9a-f]{7,40})\b/);
  return { sha, fixedPoint: range && sha && range[2] === sha ? range[1] : null };
}

// The spend table's rows, by role.
function spend(lines) {
  const rows = table(lines, (h) => h[0] === 'Role' && h[1] === 'Agent') || [];
  const role = (r) => r.Role.replace(/\*/g, '').trim();
  return {
    rows,
    judges: rows.filter((r) => role(r) === 'Judge'),
    support: rows.filter((r) => role(r) === 'Support'),
    synthesis: rows.find((r) => role(r) === 'Synthesis') ?? null,
    combined: rows.find((r) => role(r) === 'Combined') ?? null,
  };
}

function judgeRowOf(spendRows, j) {
  return spendRows.find((r) => new RegExp(`^J${j}\\b`).test(r.Agent.trim())) ?? null;
}

// Clusters in the meta-review cluster table: for each J, how many it raised (★, ✓ or ~).
function clusterCounts(lines) {
  const i = lines.findIndex((l) => l.startsWith('|') && cells(l)[1] === 'C');
  if (i < 0) return null;
  const header = cells(lines[i]);
  const cols = header.map((h) => (h.match(/^\[?J(\d+)\b/) || [])[1]).map((x) => (x ? Number(x) : null));
  const out = new Map();
  for (let k = i + 2; k < lines.length && lines[k].startsWith('|'); k++) {
    const c = cells(lines[k]);
    if (!/^C\d+$/.test(c[1] ?? '')) continue;
    cols.forEach((j, x) => {
      if (j === null) return;
      if (!out.has(j)) out.set(j, 0);
      if (/[★✓~]/.test(c[x] ?? '')) out.set(j, out.get(j) + 1);
    });
  }
  return out;
}

const PRIORITY = [
  [/^issues?$/, 'issue'],
  [/^suggestions?$/, 'suggestion'],
  [/^(questions?|notes?)( (and|\/) (notes?|questions?))?$/, 'question'],
  [/^nitpicks?$/, 'nitpick'],
  [/^praise$/, 'praise'],
];

// Comment counts from the aggregate: headings under each priority section, and the 🙋/🙈 markers.
function aggregateCounts(dir) {
  const file = fs.readdirSync(dir).find((f) => /^aggregate-by-.*\.md$/.test(f));
  const none = { total: null, by_priority: { issue: null, suggestion: null, question: null, nitpick: null, praise: null }, recommended: null, passed: null, passed_in_earlier_round: null };
  if (!file) return none;
  let section = null;
  let exact = true;
  const by = { issue: 0, suggestion: 0, question: 0, nitpick: 0, praise: 0 };
  let total = 0;
  let recommended = 0;
  let passed = 0;
  let marked = true;
  for (const l of read(path.join(dir, file)).split(/\r?\n/)) {
    const h2 = l.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      const name = h2[1].replace(/`/g, '').trim().toLowerCase();
      section = (PRIORITY.find(([re]) => re.test(name)) || [])[1] ?? `other:${name}`;
      continue;
    }
    const h = l.match(/^#{3,4}\s+(.*?)\bC\d+\b/);
    if (!h) continue;
    total++;
    if (section && !section.startsWith('other:')) by[section]++;
    else exact = false;
    if (/🙈/.test(h[1])) passed++;
    else if (/🙋/.test(h[1])) recommended++;
    else marked = false;
  }
  if (!total) return none;
  return {
    total,
    by_priority: exact ? by : none.by_priority,
    recommended: marked ? recommended : null,
    passed: marked ? passed : null,
    passed_in_earlier_round: null,
  };
}

function metaReviewFm(dir, text) {
  const lines = text.split(/\r?\n/);
  const folder = path.basename(dir);
  const f = parseFolder(folder);
  const modeLine = line(text, 'Mode');
  const mode = (modeLine?.match(/^(manual|auto)\b/) || [])[1] ?? null;
  const inv = (text.match(/\*\*Invoked by:\*\*\s*([^\n·]+)/) || [])[1]?.trim() ?? null;
  const invoked = inv === 'user' ? 'user' : inv === 'standing instruction' ? 'instruction' : (inv?.match(/^skill `([a-z0-9:-]+)`$/) || [])[1] ? `skill:${inv.match(/^skill `([a-z0-9:-]+)`$/)[1]}` : null;

  const jfiles = judgeFiles(dir);
  const jtexts = jfiles.map((x) => read(path.join(dir, x)));
  const dates = jtexts.map((t) => (line(t, 'Date')?.match(/^(\d{4}-\d{2}-\d{2})$/) || [])[1] ?? null).filter(Boolean).sort();

  const synthetic = text.match(/Synthetic commit: `([0-9a-f]{7,40})`, tree `([0-9a-f]{7,40})`, parent `([0-9a-f]{7,40})`/);
  const builtFrom = (text.match(/Built from `HEAD`: `([0-9a-f]{7,40})`/) || [])[1] ?? null;
  const shas = jtexts.map(judgeSha);
  const pinned = agreed(shas.map((s) => s.sha));
  const fp = agreed(shas.map((s) => s.fixedPoint));
  const diff = agreed(jtexts.map((t) => parseStat(line(t, 'Diff reviewed'))));
  let reviewed;
  if (synthetic) reviewed = { synthetic: true, sha: synthetic[1], tree: synthetic[2], fixed_point: synthetic[3], head: builtFrom, diff };
  else if (f.round === 1) reviewed = { synthetic: false, sha: pinned, tree: null, fixed_point: fp, head: pinned, diff };
  else reviewed = { synthetic: null, sha: pinned, tree: null, fixed_point: fp, head: null, diff };

  const sp = spend(lines);
  const counts = clusterCounts(lines);
  const judges = jfiles.map((name, i) => {
    const j = Number(name.match(/^J(\d+)/)[1]);
    const t = jtexts[i];
    const row = judgeRowOf(sp.judges, j);
    const own = parseModel(line(t, 'Model'));
    const fromRow = parseModel(row?.Model);
    const note = (row?.Agent.match(/\(([^)]*)\)/) || [])[1] ?? '';
    const replaced = sp.judges.some((r) => new RegExp(`\\(re-run of J${j}\\)`).test(r.Agent));
    return {
      j,
      name: generalName(name, row),
      kind: kindOf(row?.Kind),
      group: groupOf(t),
      model: own.model ?? fromRow.model,
      tier: own.tier ?? fromRow.tier,
      tokens: plainInt(row?.Tokens),
      status: /killed/.test(note) ? 'killed' : replaced ? 'rerun' : row && plainInt(row.Tokens) !== null ? 'ok' : null,
      transcript: null,
      comments: counts?.get(j) ?? null,
    };
  });
  const synth = parseModel(sp.synthesis?.Model ?? line(text, 'Synthesis model'));
  const support = sp.support.map((r) => ({ role: roleOf(r.Agent), model: parseModel(r.Model).model, tokens: plainInt(r.Tokens) })).filter((s) => s.role);
  const sum = (xs) => (xs.length && xs.every((x) => x !== null) ? xs.reduce((a, b) => a + b, 0) : null);
  const judgeTokens = sp.judges.length ? sum(sp.judges.map((r) => plainInt(r.Tokens))) : null;
  const supportTokens = sp.rows.length ? (sp.support.length ? sum(sp.support.map((r) => plainInt(r.Tokens))) : 0) : null;
  const synthesisTokens = sp.synthesis ? plainInt(sp.synthesis.Tokens) : null;

  const documents = fs
    .readdirSync(dir)
    .filter((x) => /^(meta-review|aggregate-by-[a-z0-9-]+|everything-by-[a-z0-9-]+|adjudication|index-by-[a-z0-9-]+)\.md$/.test(x))
    .sort();
  const panelCell = (table(lines, (h) => h[0] === 'Decision') || []).find((r) => r.Decision === 'Panel')?.What ?? '';

  return {
    schema: 'meta-review/1',
    meta_review: parseVersionLine(line(text, 'Meta-review')) ?? { version: null, commit: null, uncommitted: null },
    run: { ticket: f.ticket, slug: f.slug, sha: f.sha, round: f.round, folder },
    mode,
    invoked_by: invoked,
    started: dates[0] ?? null,
    completed: null,
    reviewed,
    panel: /^quick\b/.test(panelCell) ? 'quick' : null,
    judges,
    synthesis: { model: synth.model, tier: synth.tier, tokens: synthesisTokens },
    support,
    tokens: { judges: judgeTokens, synthesis: synthesisTokens, support: supportTokens, total: plainInt(sp.combined?.Tokens) },
    comments: aggregateCounts(dir),
    documents,
  };
}

function generalName(file, row) {
  const fromRow = (row?.Agent.match(/`([^`]+)`/) || [])[1];
  const name = fromRow ?? file.replace(/^J\d+-/, '').replace(/\.md$/, '');
  return /^[a-z0-9]+([:-][a-z0-9]+)*$/.test(name) ? name : file.replace(/^J\d+-/, '').replace(/\.md$/, '');
}

function groupOf(text) {
  const g = (line(text, 'Group') ?? '').replace(/`/g, '').trim();
  return ['message', 'code', 'lint'].includes(g) ? g : null;
}

function judgeFm(dir, file, text) {
  const j = Number(file.match(/^J(\d+)/)[1]);
  const mr = path.join(dir, 'meta-review.md');
  const row = fs.existsSync(mr) ? judgeRowOf(spend(read(mr).split(/\r?\n/)).judges, j) : null;
  const own = parseModel(line(text, 'Model'));
  const fromRow = parseModel(row?.Model);
  return {
    schema: 'meta-review-judge/1',
    j,
    name: generalName(file, row),
    kind: kindOf(row?.Kind),
    group: groupOf(text),
    model: own.model ?? fromRow.model,
    tier: own.tier ?? fromRow.tier,
    tokens: plainInt(row?.Tokens),
    sha: judgeSha(text).sha,
    diff: parseStat(line(text, 'Diff reviewed')),
  };
}

function triageFm(dir, text) {
  const lines = text.split(/\r?\n/);
  const folder = path.basename(dir);
  const round = parseFolder(folder).round;
  const blocks = [...text.matchAll(/🔁 Round (\d+) of (\d+)/g)];
  const own = blocks.filter((b) => Number(b[1]) === round);
  const cap = own.length ? Number(own[own.length - 1][2]) : null;
  const rows = table(lines, (h) => h[0] === 'Comment' && h[1] === 'Disposition') || null;
  let dispositions = { fixed: null, partly_fixed: null, separate: null, passed: null, for_user: null };
  let fixCommits = null;
  if (rows) {
    const last = new Map();
    for (const r of rows) {
      const c = (r.Comment.match(/\[([^\]]+)\]/) || [])[1] ?? r.Comment.trim();
      if (!c || c === '—') continue;
      last.set(c, r);
    }
    const count = { fixed: 0, partly_fixed: 0, separate: 0, passed: 0, for_user: 0 };
    let exact = true;
    for (const r of last.values()) {
      const d = r.Disposition.trim().toLowerCase();
      if (d === 'fixed') count.fixed++;
      else if (d === 'partly fixed') count.partly_fixed++;
      else if (/^separate work\b/.test(d)) count.separate++;
      else if (d === 'passed' || /^passed in round \d+$/.test(d)) count.passed++;
      else if (d === 'for the user') count.for_user++;
      else exact = false;
    }
    if (exact) dispositions = count;
    const shas = new Set();
    for (const r of rows) {
      if (!/^(fixed|partly fixed)$/i.test(r.Disposition.trim())) continue;
      const cell = Object.entries(r).find(([h]) => /^Commit/.test(h))?.[1] ?? '';
      for (const m of cell.matchAll(/`([0-9a-f]{7,40})`/g)) shas.add(m[1]);
    }
    fixCommits = [...shas];
  }
  const next = line(text, 'Next round');
  const nextFolder = (next?.match(/\(\.\.\/(meta-review-[A-Za-z0-9._-]+-\d+)\/triage\.md\)/) || [])[1] ?? null;
  const pushed = line(text, 'Pushed SHA');
  return {
    schema: 'meta-review-triage/1',
    run: folder,
    round,
    cap,
    meta_review: parseVersionLine(line(text, 'Meta-review')),
    dispositions,
    fix_commits: fixCommits,
    next_round: nextFolder,
    handed_over: pushed && /^`[0-9a-f]{7,40}`$/.test(pushed) ? true : null,
  };
}

function outcomeFm(dir, text) {
  const lines = text.split(/\r?\n/);
  const status = (text.match(/^Status:\s*(settled|pending|abandoned)\s*$/m) || [])[1] ?? null;
  const checked = (text.match(/^Checked:\s*(\d{4}-\d{2}-\d{2})\s*$/m) || [])[1] ?? null;
  const landed = (text.match(/^Landed:\s*`([0-9a-f]{7,40})`/m) || [])[1] ?? null;
  let verdicts = null;
  let escaped = null;
  let missed = null;
  let tokens = null;
  if (status === 'settled') {
    const clusters = table(lines, (h) => h[0] === 'C' && h.includes('Verdict'));
    if (clusters) {
      const v = { fixed: 0, not_fixed: 0, unclear: 0, excluded_praise: 0, excluded_lint: 0 };
      let exact = true;
      for (const r of clusters) {
        const s = r.Verdict.replace(/`/g, '').trim().toLowerCase();
        if (s === 'fixed') v.fixed++;
        else if (s === 'not fixed') v.not_fixed++;
        else if (s === 'unclear') v.unclear++;
        else if (s === 'excluded (praise)') v.excluded_praise++;
        else if (s === 'excluded (lint)') v.excluded_lint++;
        else exact = false;
      }
      verdicts = exact ? v : null;
    }
    const esc = table(lines, (h) => h[0] === 'C' && h[1] === 'Found');
    escaped = esc ? esc.filter((r) => !/^none$/i.test(r.C.trim())).length : /^## Escaped defects/m.test(text) ? null : 0;
    const nj = table(lines, (h) => h[0] === 'File:line' && h[1] === 'Severity');
    missed = nj ? nj.filter((r) => !/^none$/i.test(r['File:line'].trim())).length : null;
    const judges = table(lines, (h) => h[0] === 'Judge' && h[1] === 'J');
    const support = table(lines, (h) => h[0] === 'Serves') || [];
    if (judges) {
      const xs = [...judges, ...support].map((r) => plainInt(r.Tokens));
      tokens = xs.every((x) => x !== null) ? xs.reduce((a, b) => a + b, 0) : null;
    }
  }
  return {
    schema: 'meta-review-outcome/1',
    run: path.basename(dir),
    status,
    checked,
    landed,
    verdicts,
    escaped,
    fixes_no_judge_raised: missed,
    meta_review: parseVersionLine(line(text, 'Meta-review')),
    labelled_with: parseVersionLine(line(text, 'Labelled with meta-review')),
    tokens,
  };
}

function remediesFm(dir, text) {
  const rows = table(text.split(/\r?\n/), (h) => h[0] === '#' && h.includes('Decision'));
  let decisions = { pending: null, applied: null, drafted: null, declined: null, deferred: null };
  if (rows) {
    const d = { pending: 0, applied: 0, drafted: 0, declined: 0, deferred: 0 };
    let exact = true;
    for (const r of rows) {
      const w = (r.Decision.trim().toLowerCase().match(/^(pending|applied|drafted|declined|deferred)\b/) || [])[1];
      if (w) d[w]++;
      else exact = false;
    }
    if (exact) decisions = d;
  }
  return { schema: 'meta-review-remedies/1', run: path.basename(dir), decisions };
}

// The front matter for one file, or null for a file that gets none.
export function frontMatterFor(dir, file, text) {
  if (file === 'meta-review.md') return metaReviewFm(dir, text);
  if (file === 'triage.md') return triageFm(dir, text);
  if (file === 'outcome.md') return outcomeFm(dir, text);
  if (file === 'remedies.md') return remediesFm(dir, text);
  if (/^J\d+-.*\.md$/.test(file)) return judgeFm(dir, file, text);
  return null;
}

function main(argv) {
  const dirs = [];
  let dry = false;
  let minAge = 0;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') dry = true;
    else if (argv[i] === '--min-age') minAge = Number(argv[++i]);
    else dirs.push(argv[i]);
  }
  if (!dirs.length || Number.isNaN(minAge)) {
    console.error('usage: add-front-matter.mjs [--dry-run] [--min-age <minutes>] <run folder> [<run folder> ...]');
    process.exit(2);
  }
  const summary = { dryRun: dry, written: [], skipped: [], nullFields: {}, nullFieldsPerFile: {} };
  const now = Date.now();
  for (const dir of dirs) {
    for (const file of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, file);
      const text = read(p);
      const fm = frontMatterFor(dir, file, text);
      if (!fm) continue;
      if (hasFrontMatter(text)) {
        summary.skipped.push({ file: p, why: 'has front matter' });
        continue;
      }
      const age = (now - fs.statSync(p).mtimeMs) / 60000;
      if (age < minAge) {
        summary.skipped.push({ file: p, why: `modified ${age.toFixed(1)} minutes ago` });
        continue;
      }
      const nulls = nullPaths(fm);
      summary.nullFieldsPerFile[p] = nulls.length;
      for (const n of nulls) summary.nullFields[`${file.replace(/^J\d+-.*/, 'J*')}: ${n}`] = (summary.nullFields[`${file.replace(/^J\d+-.*/, 'J*')}: ${n}`] ?? 0) + 1;
      if (dry) console.log(`--- ${p} (${nulls.length} null)\n${toYaml(fm)}`);
      else fs.writeFileSync(p, withFrontMatter(fm, text));
      summary.written.push(p);
    }
  }
  summary.nullFields = Object.fromEntries(Object.entries(summary.nullFields).sort(([a], [b]) => a.localeCompare(b)));
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
