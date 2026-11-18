// The disposition values of a triage.md Comments table (after-review.md section 1), the count key
// each one adds to, and a reader for the table. Shared by add-front-matter.mjs,
// link-comments.mjs and validate-front-matter.mjs.

import { cellsOfRow } from './table-cells.mjs';
import { bodyOf } from './front-matter.mjs';

// The values a Disposition cell may hold. `separate work` may be followed by a reason, and a later
// round may write `passed in round <n>`.
export const ALLOWED_DISPOSITIONS = ['fixed', 'partly fixed', 'separate work', 'passed', 'passed in round <n>', 'for the user'];

export const COUNT_KEYS = ['fixed', 'partly_fixed', 'separate', 'passed', 'for_user'];

// The count key a Disposition cell adds to, or null when the value is not allowed.
export function classifyDisposition(cell) {
  const d = String(cell ?? '').trim().toLowerCase();
  if (d === 'fixed') return 'fixed';
  if (d === 'partly fixed') return 'partly_fixed';
  if (/^separate work\b/.test(d)) return 'separate';
  if (d === 'passed' || /^passed in round \d+$/.test(d)) return 'passed';
  if (d === 'for the user') return 'for_user';
  return null;
}

// The comment a Comment cell names: a link's text, else the cell. A dash or an empty cell names none.
const commentOf = (cell) => {
  const c = (cell.match(/\[([^\]]+)\]/) || [])[1] ?? cell.trim();
  return !c || c === '—' ? null : c;
};

// Reads the Comments table of a triage.md: the first table whose first header cell is Comment and
// which has a Disposition column, found by its header name. Returns null when there is none, else
//   rows    every row that names a comment: { line, comment, value, key, cells } (cells by header)
//   latest  the last row of each comment
//   counts  the count key -> number of comments whose latest row classifies to it
//   bad     the rows whose value is not allowed: { line, comment, value }
export function readDispositions(text) {
  const lines = bodyOf(text).split(/\r?\n/);
  // bodyOf drops front matter lines, so line numbers are offset by the number it dropped.
  const offset = text.split(/\r?\n/).length - lines.length;
  let fence = null;
  for (let i = 0; i + 1 < lines.length; i++) {
    const f = lines[i].match(/^\s*(```|~~~)/);
    if (fence) {
      if (f && f[1] === fence) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    if (!lines[i].startsWith('|')) continue;
    const header = cellsOfRow(lines[i]);
    const col = header.indexOf('Disposition');
    if (header[0] !== 'Comment' || col < 0) continue;
    const rows = [];
    for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) {
      const cells = cellsOfRow(lines[j]);
      const comment = commentOf(cells[0] ?? '');
      if (!comment) continue;
      const value = cells[col] ?? '';
      rows.push({
        line: j + 1 + offset,
        comment,
        value,
        key: classifyDisposition(value),
        cells: Object.fromEntries(header.map((h, k) => [h, cells[k] ?? ''])),
      });
    }
    const latest = new Map();
    for (const r of rows) latest.set(r.comment, r);
    const counts = Object.fromEntries(COUNT_KEYS.map((k) => [k, 0]));
    for (const r of latest.values()) if (r.key) counts[r.key]++;
    const bad = rows.filter((r) => !r.key).map(({ line, comment, value }) => ({ line, comment, value }));
    return { rows, latest: [...latest.values()], counts, bad };
  }
  return null;
}
