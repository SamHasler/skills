// Reading the comments of an aggregate (aggregate-by-<grouping>.md): each comment's heading and
// marker, its judges line and its location line. Shared by link-comments.mjs, write-front-matter.mjs
// and check-aggregate.mjs. The forms are in ../run-files.md, section `aggregate-by-<grouping>.md`,
// and ../synthesis.md.

export const AGGREGATE_FILE = /^aggregate-by-.*\.md$/;
export const HEADING =/^(#{2,6})\s+(?:\S+\s+)?(C\d{2,})\b/;
const FENCE = /^\s*(```|~~~)/;

export const MARK = '[★✓~]';
export const JUDGE_LINK = new RegExp(String.raw`\[(J\d+)(${MARK}?)\]\(([^)\s]+)\)(${MARK}?)`, 'g');
const JUDGE_BULLET = new RegExp(String.raw`^\s*[-*]\s+\[J\d+${MARK}?\]\(`);

// The conventional-comment prefixes meta-review uses, and the front matter count each goes into.
export const PREFIXES = { issue: 'issue', suggestion: 'suggestion', question: 'question', note: 'question', nitpick: 'nitpick', praise: 'praise' };

// The indices of the lines outside YAML front matter and fenced code.
export function proseLines(lines) {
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

// Every comment entry in order: its C number, heading line index and text, and its lines, from the
// line after its heading to the next heading of the same or a higher level.
export function entries(lines) {
  const prose = proseLines(lines);
  const heads = [];
  for (let i = 0; i < lines.length; i++) {
    const m = prose.has(i) && lines[i].match(HEADING);
    if (m) heads.push({ i, level: m[1].length, c: m[2] });
  }
  const levels = [];
  for (let i = 0; i < lines.length; i++) {
    const m = prose.has(i) && lines[i].match(/^(#{1,6})\s/);
    if (m) levels.push({ i, level: m[1].length });
  }
  return heads.map((h) => {
    const end = levels.find((x) => x.i > h.i && x.level <= h.level)?.i ?? lines.length;
    return { c: h.c, line: h.i, heading: lines[h.i], lines: lines.slice(h.i + 1, end) };
  });
}

// The lines of one comment's entry, or null when the aggregate has no such comment.
export function entryOf(lines, c) {
  return entries(lines).find((e) => e.c === c)?.lines ?? null;
}

// The index in an entry of its judges line: the first bullet that begins with a judge link, or the
// `**Sources:**` line; -1 when there is none.
export const judgesLineIndex = (entry) => entry.findIndex((l) => JUDGE_BULLET.test(l) || /^\*\*Sources:\*\*/.test(l));

const LOCATION = /^`([^`\s]+):(\d+)(?:-(\d+))?`$/;

// A location line: `issue` (J2: high) — `src/a.ts:12`, `src/b.ts:30-34`. Returns
// { prefix, count, label, locations } where locations is a list of {path, from, to}, the string
// 'commit message', or [] for none; or { error } saying what is wrong.
export function parseLocationLine(line) {
  const text = line.trim();
  const p = text.match(/^`([^`]+)`/);
  if (!p) return { error: 'it does not start with the prefix in backticks' };
  const prefix = p[1].match(/^([a-z]+)(?: \((?:non-)?blocking\))?$/)?.[1];
  if (!prefix || !Object.hasOwn(PREFIXES, prefix)) {
    return { error: `prefix "${p[1]}" is not one of ${Object.keys(PREFIXES).join(', ')}` };
  }
  let rest = text.slice(p[0].length);
  const label = rest.match(/^ \(([^()]+)\)/);
  if (!label) return { error: "the prefix is not followed by the judge's own label in brackets" };
  rest = rest.slice(label[0].length);
  const result = { prefix, count: PREFIXES[prefix], label: label[1] };
  if (rest === '') return { ...result, locations: [] };
  if (!rest.startsWith(' — ')) return { error: 'the label is followed by something other than " — " and the locations' };
  const list = rest.slice(3);
  if (list === 'commit message') return { ...result, locations: 'commit message' };
  const locations = [];
  for (const item of list.split(', ')) {
    const m = item.match(LOCATION);
    if (!m) return { error: `location ${item} is not \`path:line\` or \`path:start-end\`, and the list is not "commit message"` };
    const from = Number(m[2]);
    const to = m[3] === undefined ? from : Number(m[3]);
    if (from < 1 || to < from) return { error: `location ${item} has a line range that runs backwards or starts before line 1` };
    locations.push({ path: m[1], from, to });
  }
  return { ...result, locations };
}

// Every comment in an aggregate's text: { c, line (1-based), marker ('recommended', 'passed' or
// null), location (parsed, or null), problem (why the location line is missing or malformed, or
// null), passedInRound (N, or null) }.
export function readComments(text) {
  const lines = text.split(/\r?\n/);
  return entries(lines).map((e) => {
    const marker = e.heading.includes('🙈') ? 'passed' : e.heading.includes('🙋') ? 'recommended' : null;
    const round = e.lines.join('\n').match(/\bpassed in round (\d+)\b/i);
    const comment = { c: e.c, line: e.line + 1, marker, location: null, problem: null, passedInRound: round ? Number(round[1]) : null };
    const j = judgesLineIndex(e.lines);
    if (j < 0) return { ...comment, problem: 'it has no judges line, which the location line goes directly under' };
    let k = j + 1;
    while (k < e.lines.length && e.lines[k].trim() === '') k++;
    if (k >= e.lines.length || !e.lines[k].trim().startsWith('`')) {
      return { ...comment, problem: 'no location line directly under the judges line' };
    }
    const parsed = parseLocationLine(e.lines[k]);
    if (parsed.error) return { ...comment, problem: `the location line is malformed: ${parsed.error}` };
    return { ...comment, location: parsed };
  });
}

// The front matter `comments` object from the comments: run-files.md, section `meta-review.md`. A
// count that cannot be made exactly is null: by_priority when any comment lacks a location line,
// the marker counts when any heading has neither 🙋‍♂️ nor 🙈.
export function countComments(comments) {
  const byPriority = { issue: 0, suggestion: 0, question: 0, nitpick: 0, praise: 0 };
  for (const c of comments) if (c.location) byPriority[c.location.count]++;
  const allPrefixed = comments.every((c) => c.location);
  const allMarked = comments.every((c) => c.marker);
  const passed = comments.filter((c) => c.marker === 'passed');
  return {
    total: comments.length,
    by_priority: allPrefixed ? byPriority : Object.fromEntries(Object.keys(byPriority).map((k) => [k, null])),
    recommended: allMarked ? comments.filter((c) => c.marker === 'recommended').length : null,
    passed: allMarked ? passed.length : null,
    passed_in_earlier_round: allMarked ? passed.filter((c) => c.passedInRound !== null).length : null,
  };
}
