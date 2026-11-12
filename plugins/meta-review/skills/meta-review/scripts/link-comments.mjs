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
//          resolved to folders from the round blocks and Next round lines of the triage.md files,
//          following the chain from folder to folder. Headings, code, existing links, HTML, YAML front
//          matter and quoted text are left alone. A number whose anchor does not exist, or whose round
//          cannot be resolved, stays plain and is reported.
// --check   change nothing; report headings without an anchor (anchors), or numbers not linked and
//           links to an anchor that does not exist (links); exit 1 if there are any.
// --dry-run change nothing; print each line that would change.
//
// Prints a JSON report. Exit 0, or 1 when --check finds something, or 2 on a usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const roundSuffix = (dir) => Number((path.basename(dir).match(/-(\d+)$/) || [])[1]) || null;

// Round number -> folder, from the round blocks and Next round lines of every triage.md reachable
// from the run folder.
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
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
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
    const next = lines.map((l) => l.match(/\*\*Next round:\*\*.*?\]\(([^)\s]*triage\.md)\)/)).find(Boolean);
    if (next) {
      const target = path.resolve(d, path.dirname(next[1]));
      const n = (own ?? roundSuffix(d)) + 1;
      if (own !== null && !rounds.has(n)) rounds.set(n, target);
      queue.push(target);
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
  // A plain number inside a round block copied from another round means that round's comment.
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
      if (dry) for (const c of r.changes) console.log(`${p}:${c.line}:\n  - ${c.before}\n  + ${c.after}`);
      if (!check && !dry && r.changes.length) fs.writeFileSync(p, r.text);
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
