#!/usr/bin/env node
// Links comment numbers to their entries in a run's aggregate, so the rule in synthesis.md and
// after-review.md ("every comment number is a link") does not depend on an agent writing each link by
// hand.
//
//   node link-comments.mjs anchors <aggregate file> [--check] [--dry-run]
//   node link-comments.mjs links <run folder> [--only <file,file>] [--check] [--dry-run]
//
// anchors  writes `<a id="C01"></a>` and a blank line above every comment heading (`### 🙋‍♂️ C01 — …`)
//          that has no anchor.
// links    in the run folder's triage.md, remedies.md and outcome.md (or the files --only names),
//          turns every comment number into a link to its anchor: `C01` becomes
//          `[C01](aggregate-by-priority.md#C01)`, and `round 1's C04` becomes
//          `[round 1's C04](../<round 1's folder>/aggregate-by-priority.md#C04)`. Round numbers are
//          resolved to folders from the round blocks, Previous round lines and Next round lines of the
//          triage.md files, following the chain from folder to folder. A triage.md holds only its own
//          round's block, so its Previous round line reaches the earlier rounds; older files that
//          copied earlier blocks still resolve through those. Headings, code, existing links, HTML,
//          YAML front matter and quoted text are left alone. A number whose anchor does not exist, or whose round
//          cannot be resolved, stays plain and is reported.
//          It also keeps the Judge column of triage.md's Comments table. When the table lacks the
//          column it adds one directly after Comment, then fills every cell with the judges that raised
//          the comment: the judge link lines under the comment's heading in its aggregate, markers
//          kept, or, when the entry has none, the coverage table. A cell no source can fill is left
//          empty and reported. The rest of each row is left byte-identical.
//          It also reports, as `badDispositions`, every Disposition cell of that table outside the
//          values dispositions.mjs allows (after-review.md section 1), and never rewrites the cell.
// --check   change nothing; report headings without an anchor (anchors), or numbers not linked, links
//           to an anchor that does not exist, Judge cells that are missing, differ from what would be
//           written or cannot be filled, and Disposition cells outside the allowed values (links);
//           exit 1 if there are any.
// --dry-run change nothing; print each line that would change.
//
// Prints a JSON report. Exit 0, or 1 when --check finds something, or 2 on a usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDispositions } from './dispositions.mjs';
import { tryFrontMatter } from './front-matter.mjs';
import { pipesOf } from './table-cells.mjs';

export { pipesOf };

const HEADING = /^(#{2,6})\s+(?:\S+\s+)?(C\d{2,})\b/;
const ANCHOR = (c) => `<a id="${c}"></a>`;
const FENCE = /^\s*(```|~~~)/;
const FILES = ['triage.md', 'remedies.md', 'outcome.md'];

// The indices of the lines outside YAML front matter and fenced code.
function proseLines(lines) {
  const out = new Set();
  let i = 0;
  if (/^﻿?---\s*$/.test(lines[0] ?? '')) {
    const end = lines.findIndex((l, k) => k > 0 && /^---\s*$/.test(l));
    if (end > 0) i = end + 1;
  }
  let fence = null;
  for (; i < lines.length; i++) {
    const m = lines[i].match(FENCE);
    if (fence) {
      if (m && m[1] === fence) fence = null;
      continue;
    }
    if (m) {
      fence = m[1];
      continue;
    }
    out.add(i);
  }
  return out;
}

// ---- anchors ----

export function addAnchors(text) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const prose = proseLines(lines);
  const out = [];
  const added = [];
  for (let i = 0; i < lines.length; i++) {
    const m = prose.has(i) && lines[i].match(HEADING);
    if (m) {
      let k = out.length - 1;
      while (k >= 0 && out[k].trim() === '') k--;
      if (k < 0 || out[k].trim() !== ANCHOR(m[2])) {
        if (out.length && out[out.length - 1].trim() !== '') out.push('');
        out.push(ANCHOR(m[2]), '');
        added.push({ line: i + 1, c: m[2] });
      }
    }
    out.push(lines[i]);
  }
  return { text: out.join(nl), added };
}

export const anchorsIn = (text) => new Set([...text.matchAll(/<a id="(C\d+)"><\/a>/g)].map((m) => m[1]));

// ---- links ----

// The run folder's aggregate: aggregate-by-priority.md first, else the first aggregate-by-*.md.
function aggregateOf(dir) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^aggregate-by-.*\.md$/.test(f)).sort();
  } catch {
    return null;
  }
  return files.includes('aggregate-by-priority.md') ? 'aggregate-by-priority.md' : files[0] ?? null;
}

// The round blocks in a triage.md (after-review.md section 4): each runs from its `🔁 Round <n> of
// <cap>` line to the next block or heading.
export function roundBlocks(lines) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const head = /🔁/.test(lines[i]) && lines[i].match(/Round (\d+) of \d+/);
    if (head) {
      if (blocks.length && blocks[blocks.length - 1].to === null) blocks[blocks.length - 1].to = i;
      blocks.push({ round: Number(head[1]), from: i, to: null });
    } else if (/^#/.test(lines[i]) && blocks.length && blocks[blocks.length - 1].to === null) blocks[blocks.length - 1].to = i;
  }
  if (blocks.length && blocks[blocks.length - 1].to === null) blocks[blocks.length - 1].to = lines.length;
  return blocks;
}

// Round number -> folder, from the round blocks, Previous round lines and Next round lines of every
// triage.md reachable from the run folder. A file's own round is the round of the block whose Result
// link points at the file, else its front matter `round`. The folder's `-<N>` suffix is not used: some
// older chains restart it at 1 in every folder. A file that holds only its own block names an earlier
// round through its Previous round line, whose folder is round own-1.
export function resolveRounds(dir) {
  const rounds = new Map();
  const seen = new Set();
  const queue = [path.resolve(dir)];
  while (queue.length) {
    const d = queue.shift();
    if (seen.has(d)) continue;
    seen.add(d);
    const file = path.join(d, 'triage.md');
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    let own = null;
    for (const block of roundBlocks(lines)) {
      for (let k = block.from; k < block.to; k++) {
        const link = lines[k].match(/Result:.*?\[triage\.md\]\(([^)\s]+)\)/);
        if (!link) continue;
        const target = path.resolve(d, path.dirname(link[1]));
        if (!rounds.has(block.round)) rounds.set(block.round, target);
        if (target === d) own = block.round;
        queue.push(target);
      }
    }
    const fmRound = tryFrontMatter(text)?.round;
    const ownRound = own ?? (Number.isInteger(fmRound) ? fmRound : null);
    if (ownRound !== null && !rounds.has(ownRound)) rounds.set(ownRound, d);
    const folderOf = (label) => {
      const re = new RegExp(String.raw`\*\*${label}:\*\*.*?\]\(([^)\s]*triage\.md)\)`);
      const m = lines.map((l) => l.match(re)).find(Boolean);
      return m ? path.resolve(d, path.dirname(m[1])) : null;
    };
    const previous = folderOf('Previous round');
    if (previous) {
      if (ownRound !== null && ownRound > 1 && !rounds.has(ownRound - 1)) rounds.set(ownRound - 1, previous);
      queue.push(previous);
    }
    const next = folderOf('Next round');
    if (next) {
      if (ownRound !== null && !rounds.has(ownRound + 1)) rounds.set(ownRound + 1, next);
      queue.push(next);
    }
  }
  return rounds;
}

// Spans of a line that are not prose: code spans, links, HTML tags, quoted text.
function protectedSpans(line) {
  const spans = [];
  const add = (re) => {
    for (const m of line.matchAll(re)) spans.push([m.index, m.index + m[0].length]);
  };
  add(/`+[^`]*`+/g);
  add(/!?\[[^\]]*\]\([^)]*\)/g);
  add(/<[^>\n]+>/g);
  add(/"[^"\n]*"/g);
  add(/“[^”\n]*”/g);
  return spans;
}
const inside = (spans, a, b) => spans.some(([s, e]) => a < e && b > s);

const REF = /(?<![A-Za-z0-9_#/])(?:([Rr]ound (\d+)['’]s )?(C\d{2,}))(?![A-Za-z0-9_])/g;

// Links one file's comment numbers. Returns the new text, the changes and what could not be linked.
export function linkFile(text, ctx) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const prose = proseLines(lines);
  const changes = [];
  const unlinked = [];
  const broken = [];
  // In an older file that copied earlier rounds' blocks, a plain number inside a copied block means
  // that round's comment.
  const blockRound = new Map();
  for (const b of roundBlocks(lines)) for (let k = b.from; k < b.to; k++) blockRound.set(k, b.round);
  const here = path.resolve(ctx.dir);
  const target = (round, c) => {
    const folder = ctx.rounds.get(round);
    const agg = folder && aggregateOf(folder);
    if (!folder) return { why: `round ${round} not found in the triage.md chain` };
    if (!agg) return { why: `no aggregate in ${path.basename(folder)}` };
    if (!ctx.anchors(path.join(folder, agg)).has(c)) return { why: `no anchor ${c} in ${path.basename(folder)}/${agg}` };
    return { href: folder === here ? `${agg}#${c}` : `../${path.basename(folder)}/${agg}#${c}` };
  };
  for (let i = 0; i < lines.length; i++) {
    if (!prose.has(i)) continue;
    const line = lines[i];
    if (/^\s*#/.test(line) || /^\s*>/.test(line)) continue;
    const spans = protectedSpans(line);
    // Existing links whose anchor is missing.
    for (const m of line.matchAll(/\[([^\]]*)\]\(([^)\s]*aggregate-by-[^)\s#]*\.md)#(C\d+)\)/g)) {
      const target = path.resolve(ctx.dir, m[2]);
      if (!ctx.anchors(target).has(m[3])) broken.push({ line: i + 1, link: m[0] });
    }
    let out = '';
    let last = 0;
    for (const m of line.matchAll(REF)) {
      const [whole, roundPart, roundNo, c] = m;
      if (inside(spans, m.index, m.index + whole.length)) continue;
      let href = null;
      let why = null;
      const inBlock = blockRound.get(i);
      const otherBlock = !roundPart && inBlock !== undefined && ctx.rounds.get(inBlock) !== here;
      if (roundPart || otherBlock) {
        ({ href = null, why = null } = target(roundPart ? Number(roundNo) : inBlock, c));
      } else {
        const agg = aggregateOf(ctx.dir);
        if (!agg) why = 'no aggregate in the run folder';
        else if (!ctx.anchors(path.join(ctx.dir, agg)).has(c)) why = `no anchor ${c} in ${agg}`;
        else href = `${agg}#${c}`;
      }
      if (!href) {
        unlinked.push({ line: i + 1, ref: whole, why });
        continue;
      }
      out += line.slice(last, m.index) + `[${whole}](${href})`;
      last = m.index + whole.length;
    }
    if (last) {
      const next = out + line.slice(last);
      changes.push({ line: i + 1, before: line, after: next });
      lines[i] = next;
    }
  }
  return { text: lines.join(nl), changes, unlinked, broken };
}

// ---- judges ----

const MARK = '[★✓~]';
const JUDGE_LINK = new RegExp(String.raw`\[(J\d+)(${MARK}?)\]\(([^)\s]+)\)(${MARK}?)`, 'g');
const JUDGE_BULLET = new RegExp(String.raw`^\s*[-*]\s+\[J\d+${MARK}?\]\(`);
const AGG_HREF = /^((?:\.\.\/[^/]+\/)?)(aggregate-by-[^#/]*\.md)#(C\d+)$/;

// A row's raw cells (the text between pipes) and the pipe offsets.
function cellsOf(line) {
  const pipes = pipesOf(line);
  const cells = [];
  for (let k = 0; k + 1 < pipes.length; k++) cells.push(line.slice(pipes[k] + 1, pipes[k + 1]));
  return { pipes, cells };
}

// The lines of a comment's entry in an aggregate: from its heading to the next heading of the same or a
// higher level.
function entryOf(lines, c) {
  const prose = proseLines(lines);
  let from = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = prose.has(i) && lines[i].match(HEADING);
    if (!m) continue;
    if (from >= 0 && m[1].length <= level) return lines.slice(from + 1, i);
    if (from < 0 && m[2] === c) {
      from = i;
      level = m[1].length;
    }
  }
  return from >= 0 ? lines.slice(from + 1) : null;
}

// The judge links of an entry: those on its first bullet that begins with a judge link, or on its
// `**Sources:**` line. Links in the entry's prose do not count.
function judgeLinks(entry) {
  const line = entry.find((l) => JUDGE_BULLET.test(l) || /^\*\*Sources:\*\*/.test(l));
  if (!line) return [];
  return [...line.matchAll(JUDGE_LINK)]
    .filter((m) => /^J\d+-[^#]*\.md(#|$)/.test(m[3]))
    .map((m) => ({ j: m[1], marker: m[2] || m[4] || '', href: m[3] }));
}

// The judges for a comment from a coverage table: the table whose header cells link judge files and
// which has a C column.
function coverageJudges(text, c) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].startsWith('|')) continue;
    const { cells } = cellsOf(lines[i]);
    const cCol = cells.findIndex((x) => x.trim() === 'C');
    const cols = [];
    cells.forEach((x, k) => {
      const m = x.match(/\[(J\d+)\b[^\]]*\]\((J\d+-[^)\s#]*\.md)\)/);
      if (m) cols.push({ k, j: m[1], href: m[2] });
    });
    if (cCol < 0 || !cols.length) continue;
    for (let r = i + 2; r < lines.length && lines[r].startsWith('|'); r++) {
      const row = cellsOf(lines[r]).cells;
      if (row[cCol]?.trim() !== c) continue;
      return cols.flatMap((col) => {
        const marker = (row[col.k] ?? '').match(new RegExp(MARK));
        return marker ? [{ j: col.j, marker: marker[0], href: col.href }] : [];
      });
    }
  }
  return [];
}

// A judge file's name: its front matter `name`, else the file name after `Jn-`.
function judgeName(folder, href) {
  const file = href.split('#')[0];
  try {
    const fm = tryFrontMatter(fs.readFileSync(path.join(folder, file), 'utf8'));
    if (fm && typeof fm.name === 'string' && fm.name) return fm.name;
  } catch {
    // no such file: use the file name
  }
  return file.replace(/\.md$/, '').replace(/^J\d+-/, '');
}

// The Judge cell for one comment, and where its judges came from. `prefix` is '' or '../<folder>/'.
export function judgesFor(folder, prefix, agg, c) {
  const file = path.join(folder, agg);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let source = 'links';
  let found = judgeLinks(entryOf(lines, c) ?? []);
  if (!found.length) {
    source = 'coverage';
    for (const f of [file, path.join(folder, 'meta-review.md')]) {
      if (!found.length && fs.existsSync(f)) found = coverageJudges(fs.readFileSync(f, 'utf8'), c);
    }
    found = found.map((x) => ({ ...x, href: x.href.split('#')[0] }));
  }
  if (!found.length) return { cell: '', source: 'none', judges: [] };
  const judges = found.map((x) => ({ j: x.j, name: judgeName(folder, x.href), href: prefix + x.href, marker: x.marker }));
  const cell = judges.map((x) => `[${x.j} ${x.name}](${x.href.replace(/\|/g, '%7C')})${x.marker}`).join('<br>');
  return { cell, source, judges };
}

// Adds the Judge column to the Comments table when it is missing, and fills or corrects every cell.
// The rest of each row stays as written.
export function fillJudges(text, ctx) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const prose = proseLines(lines);
  const rows = [];
  const changes = [];
  const head = lines.findIndex((l, i) => prose.has(i) && l.startsWith('|') && cellsOf(l).cells[0]?.trim() === 'Comment');
  if (head < 0) return { text, rows, changes, columnAdded: false };
  const hasColumn = cellsOf(lines[head]).cells[1]?.trim() === 'Judge';
  const edit = (i, cell) => {
    const before = lines[i];
    const { pipes } = cellsOf(before);
    if (hasColumn) {
      if (pipes.length < 3) return;
      if (before.slice(pipes[1] + 1, pipes[2]).trim() === cell) return;
      lines[i] = before.slice(0, pipes[1] + 1) + (cell ? ` ${cell} ` : ' ') + before.slice(pipes[2]);
    } else {
      if (pipes.length < 2) return;
      lines[i] = before.slice(0, pipes[1] + 1) + (cell ? ` ${cell} |` : ' |') + before.slice(pipes[1] + 1);
    }
    changes.push({ line: i + 1, before, after: lines[i] });
  };
  const sep = head + 1;
  if (!hasColumn) {
    edit(head, 'Judge');
    edit(sep, '---');
  }
  for (let i = sep + 1; i < lines.length && lines[i].startsWith('|'); i++) {
    const first = (cellsOf(lines[i]).cells[0] ?? '').trim();
    const link = first.match(/^\[[^\]]*\]\(([^)\s]+)\)$/);
    const href = link && link[1].match(AGG_HREF);
    let prefix = '';
    let agg = null;
    let c = null;
    if (href) [, prefix, agg, c] = href;
    else if (/^C\d{2,}$/.test(first)) {
      agg = aggregateOf(ctx.dir);
      c = first;
    }
    if (!c) {
      edit(i, '');
      continue;
    }
    const folder = path.resolve(ctx.dir, prefix || '.');
    if (!agg || !fs.existsSync(path.join(folder, agg))) {
      rows.push({ line: i + 1, comment: c, source: 'none', judges: [], why: `no aggregate in ${prefix || 'the run folder'}` });
      edit(i, '');
      continue;
    }
    const r = judgesFor(folder, prefix, agg, c);
    const row = { line: i + 1, comment: c, source: r.source, judges: r.judges.map((x) => x.j + x.marker) };
    if (r.source === 'none') row.why = `no judges for ${c} in ${prefix}${agg}`;
    rows.push(row);
    edit(i, r.cell);
  }
  return { text: lines.join(nl), rows, changes, columnAdded: !hasColumn };
}

function anchorCache() {
  const cache = new Map();
  return (file) => {
    const f = path.resolve(file);
    if (!cache.has(f)) cache.set(f, fs.existsSync(f) ? anchorsIn(fs.readFileSync(f, 'utf8')) : new Set());
    return cache.get(f);
  };
}

function main(argv) {
  const [mode, target, ...rest] = argv;
  const check = rest.includes('--check');
  const dry = rest.includes('--dry-run');
  const onlyAt = rest.indexOf('--only');
  const only = onlyAt >= 0 ? (rest[onlyAt + 1] ?? '').split(',').filter(Boolean) : FILES;
  if (!['anchors', 'links'].includes(mode) || !target || !fs.existsSync(target) || only.some((f) => !FILES.includes(f))) {
    console.error('usage: link-comments.mjs anchors <aggregate file> [--check] [--dry-run]\n       link-comments.mjs links <run folder> [--only triage.md,remedies.md,outcome.md] [--check] [--dry-run]');
    process.exit(2);
  }
  const report = { mode, target, check, dryRun: dry };
  let problems = 0;
  if (mode === 'anchors') {
    const text = fs.readFileSync(target, 'utf8');
    const { text: next, added } = addAnchors(text);
    report[check ? 'missing' : 'added'] = added;
    problems = added.length;
    if (dry) for (const a of added) console.log(`${target}:${a.line}: + ${ANCHOR(a.c)}`);
    if (!check && !dry && added.length) fs.writeFileSync(target, next);
  } else {
    const ctx = { dir: path.resolve(target), rounds: resolveRounds(target), anchors: anchorCache() };
    report.rounds = Object.fromEntries([...ctx.rounds].map(([n, d]) => [n, path.basename(d)]));
    report.files = {};
    for (const f of only) {
      const p = path.join(target, f);
      if (!fs.existsSync(p)) continue;
      const text = fs.readFileSync(p, 'utf8');
      const r = linkFile(text, ctx);
      const unlinked = check ? [...r.changes.flatMap((c) => refsIn(c)), ...r.unlinked] : r.unlinked;
      report.files[f] = { linked: check ? 0 : r.changes.length, unlinked, brokenLinks: r.broken };
      problems += (check ? unlinked.length : r.unlinked.length) + r.broken.length;
      let out = r.text;
      let judges = null;
      if (f === 'triage.md') {
        judges = fillJudges(out, ctx);
        out = judges.text;
        const empty = judges.rows.filter((x) => x.source === 'none');
        report.files[f].judges = {
          columnAdded: judges.columnAdded,
          written: check ? 0 : judges.changes.length,
          wouldChange: judges.changes.map((c) => c.line),
          fromLinks: judges.rows.filter((x) => x.source === 'links').length,
          fromCoverage: judges.rows.filter((x) => x.source === 'coverage').length,
          empty: empty.map(({ line, comment, why }) => ({ line, comment, why })),
          rows: judges.rows,
        };
        problems += empty.length + (check ? judges.changes.length : 0);
        const badDispositions = readDispositions(out)?.bad ?? [];
        report.files[f].badDispositions = badDispositions;
        problems += badDispositions.length;
      }
      if (dry) {
        for (const c of r.changes) console.log(`${p}:${c.line}:\n  - ${c.before}\n  + ${c.after}`);
        for (const c of judges?.changes ?? []) console.log(`${p}:${c.line}: judges\n  - ${c.before}\n  + ${c.after}`);
      }
      if (!check && !dry && out !== text) fs.writeFileSync(p, out);
    }
  }
  console.log(JSON.stringify(report, null, 2));
  process.exit(check && problems ? 1 : 0);
}

// The references a changed line would link, for --check.
const refsIn = (change) =>
  [...change.after.matchAll(/\[((?:[Rr]ound \d+['’]s )?C\d+)\]\([^)]*\)/g)]
    .filter((m) => !change.before.includes(m[0]))
    .map((m) => ({ line: change.line, ref: m[1], why: 'not linked' }));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
