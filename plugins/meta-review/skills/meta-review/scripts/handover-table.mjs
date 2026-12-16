// Prints the handover's table of rounds for an auto run: one row per round, oldest first, as a
// GitHub-flavoured markdown table. It reads the front matter of each round's run files and the
// message files only, and runs no git command: a round after the first reviews a synthetic squash
// commit that is not on the branch, so `git show` cannot describe it. See ../handover-table.md for
// the format and ../run-files.md for the fields.
//
//   node handover-table.mjs [--absolute] <run folder of the last round>
//   node handover-table.mjs [--absolute] <run folder> <run folder> ...      (oldest first)
//
// With one folder the script follows the "Previous round" line of each round's triage.md back to
// round 1, and the `next_round` field of its front matter forward to the last round. With several it
// uses the folders in the order given. Links are relative to the artefact root (the folder that holds
// the run folders), so the table works in a document saved there; `--absolute` writes absolute paths
// for a table shown in chat.
//
// A blank cell means the file the cell reads has not been made yet. A "?" means the file exists but
// the value is not recorded in it.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bodyOf, tryFrontMatter } from './front-matter.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UNKNOWN = '?';

// --- Pure helpers ---

// The anchor GitHub gives a heading: lower case, everything but letters, digits, hyphens, underscores
// and spaces removed, then spaces to hyphens. Inline markup is read as its text first.
export function githubSlug(heading) {
  return heading
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '')
    .replace(/ /g, '-');
}

// The headings of a markdown document outside code fences, with the anchor GitHub gives each: a
// repeated slug gets -1, -2, ... in document order.
export function headingAnchors(markdown) {
  const seen = new Map();
  const out = [];
  let fence = null;
  for (const line of markdown.split(/\r?\n/)) {
    const f = line.match(/^\s{0,3}(```+|~~~+)/);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const m = line.match(/^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/);
    if (!m) continue;
    const text = m[2];
    const base = githubSlug(text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.push({ level: m[1].length, text, anchor: n === 0 ? base : `${base}-${n}` });
  }
  return out;
}

// The anchor of the first heading, at `level` or at any level when `level` is null, whose text
// matches `pattern` once backticks, emoji and surrounding space are removed; null when there is none.
export function findAnchor(markdown, level, pattern) {
  const plain = (t) => t.replace(/`/g, '').replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '').trim();
  const hit = headingAnchors(markdown).find((h) => (level === null || h.level === level) && pattern.test(plain(h.text)));
  return hit ? hit.anchor : null;
}

// `517k`, `1.05M`; the exact number below 1,000.
export function formatTokens(n) {
  if (!Number.isFinite(n)) return UNKNOWN;
  if (n < 1000) return String(n);
  if (n < 999500) return `${Math.round(n / 1000)}k`;
  return `${(n / 1e6).toFixed(2)}M`;
}

// `Dec 15 18:50` in the local time zone of the process; `Dec 15` for a date alone; null when the
// value is not a date or time.
export function formatStarted(value) {
  if (typeof value !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [, month, day] = value.match(/^\d{4}-(\d{2})-(\d{2})$/);
    return `${MONTHS[Number(month) - 1]} ${Number(day)}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${MONTHS[d.getMonth()]} ${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// A message file's subject line: its first non-blank line.
export const subjectOf = (text) => (text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '').trim();

// Text safe inside a table cell.
export const cellText = (s) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/</g, '&lt;');

// A path as a markdown link destination.
const linkTarget = (p) => p.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');

const isCount = (v) => Number.isInteger(v) && v >= 0;

// --- Reading a round ---

const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);

// What a round's files hold, as the table needs it. A file that is not in the folder is null.
export function readRound(folder) {
  const file = (name) => path.join(folder, name);
  const read = (name) => {
    const text = readText(file(name));
    return text === null ? null : { text, data: tryFrontMatter(text) ?? {}, body: bodyOf(text) };
  };
  const squash = readText(file('squash-message.txt'));
  const original = readText(file('original-message.txt'));
  return {
    folder,
    name: path.basename(folder),
    review: read('meta-review.md'),
    aggregate: readText(file('aggregate-by-priority.md')),
    triage: read('triage.md'),
    outcome: read('outcome.md'),
    message: squash !== null ? subjectOf(squash) : original !== null ? subjectOf(original) : null,
  };
}

// The round folders of a run, oldest first. With one folder, follows the links between rounds; with
// several, takes them as given. Throws when a folder is missing.
export function collectRounds(folders) {
  for (const f of folders) {
    if (!fs.existsSync(f) || !fs.statSync(f).isDirectory()) throw new Error(`${f}: no such run folder`);
  }
  if (folders.length > 1) return folders.map((f) => path.resolve(f));
  const parentOf = (f) => path.dirname(path.resolve(f));
  const triageOf = (f) => {
    const text = readText(path.join(f, 'triage.md'));
    return text === null ? null : { data: tryFrontMatter(text) ?? {}, body: bodyOf(text) };
  };
  const chain = [path.resolve(folders[0])];
  const seen = new Set(chain);
  for (;;) {
    const t = triageOf(chain[0]);
    const m = t?.body.match(/^[-*]\s+\*\*Previous round:\*\*\s*\[`?([^`\]]+?)`?\]/m);
    const prev = m ? path.join(parentOf(chain[0]), m[1]) : null;
    if (!prev || seen.has(prev) || !fs.existsSync(prev)) break;
    seen.add(prev);
    chain.unshift(prev);
  }
  for (;;) {
    const last = chain[chain.length - 1];
    const next = triageOf(last)?.data.next_round;
    const dir = typeof next === 'string' ? path.join(parentOf(last), next) : null;
    if (!dir || seen.has(dir) || !fs.existsSync(dir)) break;
    seen.add(dir);
    chain.push(dir);
  }
  return chain;
}

// --- The table ---

const KINDS = [
  ['Issues', 'issue', /^issues?$/i],
  ['Suggestions', 'suggestion', /^suggestions?$/i],
  ['Nits', 'nitpick', /^nit(?:pick)?s?$/i],
  ['Questions', 'question', /^(?:questions?(?: and notes?)?|notes?)$/i],
  ['Praise', 'praise', /^praise$/i],
];
const VERDICTS = [
  ['Fixed', 'fixed'],
  ['Not fixed', 'not_fixed'],
  ['Unclear', 'unclear'],
  ['Excluded praise', 'excluded_praise'],
  ['Excluded lint', 'excluded_lint'],
];

// A cell is { text, n } where `n` is the number it adds to a total, or null when it adds none.
const blank = { text: '', n: null };
const unknown = { text: UNKNOWN, n: null, unknown: true };
const plain = (text) => ({ text, n: null });
// A count links to its section unless it is 0, which has nothing to link to.
const count = (value, link) => (isCount(value) ? { text: link && value > 0 ? `[${value}](${link})` : String(value), n: value } : unknown);

// The columns of the table, in order: { group, header, align, cell(round, link) -> cell, total }.
// `link(round, file, anchor)` makes a link destination, or null.
export function buildColumns(rounds) {
  const anyReview = rounds.some((r) => r.review);
  const anyTriage = rounds.some((r) => r.triage);
  const anyOutcome = rounds.some((r) => r.outcome);
  const columns = [];
  const add = (group, header, align, cell, total = 'sum') => columns.push({ group, header, align, cell, total });

  if (anyReview || rounds.some((r) => r.message !== null)) {
    add('Commit', 'Started', 'l', (r) => (r.review ? plain(formatStarted(r.review.data.started) ?? UNKNOWN) : blank), 'label');
    add('Commit', 'Commit', 'l', (r) => {
      if (!r.review) return blank;
      const sha = r.review.data.reviewed?.sha;
      return plain(typeof sha === 'string' && sha ? `\`${sha.slice(0, 10)}\`` : UNKNOWN);
    }, 'none');
    add('Commit', 'Message', 'l', (r) => (r.message !== null ? plain(cellText(r.message)) : r.review ? unknown : blank), 'none');
    add('Commit', 'Files/Added/Removed', 'l', (r) => {
      if (!r.review) return blank;
      const d = r.review.data.reviewed?.diff;
      if (!d || !isCount(d.files) || !isCount(d.insertions) || !isCount(d.deletions)) return unknown;
      return plain(`${d.files}  +${d.insertions}  \u2212${d.deletions}`);
    }, 'none');
  }

  if (anyReview) {
    const aggregateLink = (r, kindPattern) => {
      if (r.aggregate === null) return null;
      const anchor = kindPattern ? findAnchor(r.aggregate, null, kindPattern) : null;
      return { file: 'aggregate-by-priority.md', anchor };
    };
    const reviewCell = (r, value, link) => (r.review ? count(value, link) : blank);
    add('Review', 'Comments', 'r', (r, link) => reviewCell(r, r.review?.data.comments?.total, link(r, aggregateLink(r))));
    for (const [header, key, pattern] of KINDS) {
      add('Review', header, 'r', (r, link) => {
        const value = r.review?.data.comments?.by_priority?.[key];
        return reviewCell(r, value, link(r, aggregateLink(r, pattern)));
      });
    }
    add('Review', 'Judges', 'r', (r, link) => {
      if (!r.review) return blank;
      const judges = r.review.data.judges;
      if (!Array.isArray(judges)) return unknown;
      const done = judges.filter((j) => j?.status === 'ok').length;
      return count(done, link(r, { file: 'meta-review.md', heading: /^where the combined review came from$/i, source: r.review.text }));
    });
  }

  if (anyTriage) {
    const triageLink = (r, link) => link(r, { file: 'triage.md', heading: /^comments$/i, source: r.triage?.text });
    const disposition = (r) => r.triage?.data.dispositions;
    add('Triage', 'Triage', 'r', (r, link) => {
      if (!r.triage) return blank;
      const d = disposition(r);
      const keys = ['fixed', 'partly_fixed', 'separate', 'passed', 'for_user'];
      if (!d || !keys.every((k) => isCount(d[k]))) return unknown;
      return count(keys.reduce((s, k) => s + d[k], 0), triageLink(r, link));
    });
    add('Triage', 'Passed (before)', 'r', (r, link) => {
      if (!r.triage) return blank;
      const passed = disposition(r)?.passed;
      if (!isCount(passed)) return unknown;
      const cell = count(passed, triageLink(r, link));
      if (!r.review) return cell;
      const before = r.review.data.comments?.passed_in_earlier_round;
      if (!isCount(before)) return { ...cell, text: `${cell.text} (${UNKNOWN})`, before: null };
      return before > 0 ? { ...cell, text: `${cell.text} (${before})`, before } : { ...cell, before: 0 };
    }, 'passed');
    add('Triage', 'Separate', 'r', (r, link) => {
      if (!r.triage) return blank;
      const v = disposition(r)?.separate;
      return count(v, isCount(v) ? triageLink(r, link) : null);
    });
  }

  if (anyOutcome) {
    const outcomeLink = (r, link) => link(r, { file: 'outcome.md', heading: /^per judge$/i, source: r.outcome?.text });
    for (const [header, key] of VERDICTS) {
      add('Outcomes', header, 'r', (r, link) => {
        if (!r.outcome) return blank;
        const v = r.outcome.data.verdicts?.[key];
        return count(v, isCount(v) ? outcomeLink(r, link) : null);
      });
    }
  }
  if (anyReview) {
    add('Cost', 'Tokens', 'r', (r, link) => {
      if (!r.review) return blank;
      const v = r.review.data.tokens?.total;
      if (!isCount(v)) return unknown;
      const l = link(r, { file: 'meta-review.md', heading: /^total spend,? by model$/i, source: r.review.text });
      return { text: l ? `[${formatTokens(v)}](${l})` : formatTokens(v), n: v };
    });
  }
  return columns;
}

// The table as markdown. `options.absolute` writes absolute link paths.
export function buildTable(rounds, options = {}) {
  const columns = buildColumns(rounds);
  if (!columns.length) return '';
  const base = (r) => (options.absolute ? path.resolve(r.folder).split(path.sep).join('/') : r.name);
  // A link request is { file, anchor } or { file, heading, source }; the anchor of a heading
  // that the file does not have is left off, never guessed.
  const link = (r, request) => {
    if (!request) return null;
    let anchor = request.anchor ?? null;
    if (request.heading && request.source) anchor = findAnchor(request.source, null, request.heading);
    return linkTarget(`${base(r)}/${request.file}${anchor ? `#${anchor}` : ''}`);
  };
  const cells = rounds.map((r) => columns.map((c) => c.cell(r, link)));

  const groupRow = columns.map((c, i) => (i === 0 || columns[i - 1].group !== c.group ? `**${c.group}**` : ''));
  const headerRow = columns.map((c) => `**${c.header}**`);
  const alignRow = columns.map((c) => (c.align === 'r' ? '---:' : '---'));
  const rows = cells.map((row) => row.map((c) => c.text));

  const lines = [groupRow, alignRow, headerRow, ...rows];
  if (rounds.length > 1) {
    const total = columns.map((c, i) => {
      if (c.total === 'label') return '**Total**';
      if (c.total === 'none') return '';
      const col = cells.map((row) => row[i]);
      const present = col.filter((x) => x.text !== '');
      if (!present.length) return '';
      if (present.some((x) => x.unknown)) return `**${UNKNOWN}**`;
      const sum = col.reduce((s, x) => s + (x.n ?? 0), 0);
      if (c.header === 'Tokens') return `**${formatTokens(sum)}**`;
      if (c.total === 'passed') {
        const before = col.reduce((s, x) => s + (x.before ?? 0), 0);
        const hasBefore = col.some((x) => x.before);
        const unknownBefore = col.some((x) => x.before === null);
        return `**${sum}${unknownBefore ? ` (${UNKNOWN})` : hasBefore ? ` (${before})` : ''}**`;
      }
      return `**${sum}**`;
    });
    lines.push(total);
  }
  const out = lines.map((cellsOfLine) => `| ${cellsOfLine.join(' | ')} |`);
  out.push('', key(columns));
  return out.join('\n') + '\n';
}

// The one-line key under the table.
function key(columns) {
  const parts = ['A blank cell means the file has not been made yet.', '"?" means the file exists but does not record the number.'];
  if (columns.some((c) => c.header === 'Passed (before)')) parts.push('In Passed (before), the number in brackets was passed in an earlier round.');
  return parts.join(' ');
}

// --- Command line ---

export function main(args) {
  const usage = (message) => {
    if (message) console.error(message);
    console.error('usage: handover-table.mjs [--absolute] <run folder of the last round>');
    console.error('       handover-table.mjs [--absolute] <run folder> <run folder> ...   (oldest first)');
    return 2;
  };
  const absolute = args.includes('--absolute');
  const folders = args.filter((a) => a !== '--absolute');
  const bad = folders.find((a) => a.startsWith('-'));
  if (bad) return usage(`unknown option ${bad}`);
  if (!folders.length) return usage();
  let dirs;
  try {
    dirs = collectRounds(folders);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  const table = buildTable(dirs.map(readRound), { absolute });
  if (!table) {
    console.error('none of the rounds has a run file to read');
    return 1;
  }
  process.stdout.write(table);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
