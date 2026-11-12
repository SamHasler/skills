/**
 * Table structure rules that markdownlint's built-ins do not cover.
 *
 * `MD056` (table-column-count) catches a *body row* whose cell count disagrees
 * with the header. It does not catch a **separator** row that disagrees — the
 * more damaging fault, because a mismatched separator can stop the block being
 * parsed as a table at all, and the result reads as a wall of pipes rather than
 * as a broken table.
 */
'use strict';

const { eachContentLine } = require('./lib/md.cjs');

/**
 * Split a table row into cells.
 *
 * Walks characters rather than using a regex, for two reasons. An escaped `\|`
 * is a literal pipe and must not split. And in a POSIX ERE a backslash-escaped
 * pipe is *alternation*, not a literal — a trap that silently adds two cells to
 * every row in an awk implementation.
 */
function splitCells(line) {
  const cells = [];
  let cur = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && line[i + 1] === '|') {
      cur += '|';
      i++;
      continue;
    }
    if (ch === '|') {
      cells.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur);
  // A leading and trailing pipe each produce one empty edge cell.
  if (cells.length && cells[0].trim() === '') cells.shift();
  if (cells.length && cells[cells.length - 1].trim() === '') cells.pop();
  return cells;
}

const isSeparator = (line) =>
  /\|/.test(line) && /^[\s|:-]+$/.test(line) && /-/.test(line) && /[|]/.test(line);

/** Every table block: its header line, separator line, and any extra separators. */
function tables(lines) {
  const out = [];
  const content = [];
  eachContentLine(lines, (line, i) => content.push({ line, i }));

  for (let k = 0; k < content.length - 1; k++) {
    const head = content[k];
    const sep = content[k + 1];
    if (isSeparator(head.line) || !/\|/.test(head.line)) continue;
    if (!isSeparator(sep.line)) continue;

    const extras = [];
    let end = k + 2;
    while (end < content.length && /\|/.test(content[end].line)) {
      if (isSeparator(content[end].line)) extras.push(content[end]);
      end++;
    }
    out.push({ head, sep, extras });
    k = end - 1;
  }
  return out;
}

const tableSeparatorCount = {
  names: ['MDE008', 'table-separator-count'],
  description: 'Table separator row has the same column count as its header',
  tags: ['tables'],
  parser: 'none',
  function: (params, onError) => {
    for (const t of tables(params.lines)) {
      const h = splitCells(t.head.line).length;
      const s = splitCells(t.sep.line).length;
      if (h === s) continue;
      onError({
        lineNumber: t.sep.i + 1,
        detail:
          `separator has ${s} column(s), the header has ${h}; the block may not render as a ` +
          'table at all, in which case it reads as a wall of pipes rather than as a broken ' +
          'table.',
        context: '(separator row)',
      });
    }
  },
};

const tableDuplicateSeparator = {
  names: ['MDW005', 'table-duplicate-separator'],
  description: 'A table has one separator row, not several',
  tags: ['tables'],
  parser: 'none',
  function: (params, onError) => {
    for (const t of tables(params.lines)) {
      for (const extra of t.extras) {
        onError({
          lineNumber: extra.i + 1,
          detail:
            'a second separator row inside one table; renderers treat it as a body row of ' +
            'dashes, so it shows up as a visible row of hyphens rather than as a divider.',
          context: '(extra separator row)',
        });
      }
    }
  },
};

module.exports = [tableSeparatorCount, tableDuplicateSeparator];
module.exports.splitCells = splitCells;
