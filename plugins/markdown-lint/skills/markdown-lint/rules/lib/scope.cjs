/**
 * `scope` matching for the rules that take one (toc-required, toc-depth-hint).
 *
 * `scope` is a list. Each entry is either
 *
 *   - a glob string, matched against the linted file's absolute path
 *     (rules/lib/glob.cjs); or
 *   - an object `{ glob?, withinFolderContaining?, exclude?, longerThan?, threshold? }`.
 *     At least one of `glob` and `withinFolderContaining` is required; with
 *     both, the file must satisfy both:
 *       glob        the same kind of glob string;
 *       withinFolderContaining
 *                   a bare file name such as `SKILL.md`. The file is in scope
 *                   for this entry only if its own directory, or any ancestor
 *                   directory, contains a file of that name. This is checked on
 *                   disk, from the absolute path, so the answer does not depend
 *                   on how the path is written: a junction, the junction's real
 *                   path and a relative path from inside the folder all agree,
 *                   where a glob can only match the text it is given. A name
 *                   containing `/` or `\` throws; it is a file name, not a path;
 *       exclude     globs; a file matching any of them is out of scope for
 *                   this entry, however well `glob` matches;
 *       longerThan  a line count; the file is in scope for this entry only if
 *                   it has MORE lines than this. `longerThan: 100` means 101
 *                   lines and up;
 *       threshold   a heading count (a positive integer) overriding the rule's
 *                   own `threshold` for files this entry matches. Only
 *                   toc-required has a heading count to override; a rule
 *                   without one passes `{ allowThreshold: false }` to
 *                   `resolveScope`, and an entry carrying the key then throws.
 *
 * A file is in scope if ANY entry puts it in scope. `exclude`, `longerThan` and
 * `threshold` belong to their own entry, so one entry's restriction never
 * narrows another's.
 *
 * When several entries match one file, the file's heading threshold is the
 * LOWEST of the matching entries' thresholds. An entry with no `threshold` of
 * its own (a plain glob string, or an object without the key) contributes the
 * rule-level default, so a plain glob that also matches never raises a
 * threshold that another entry lowered, and an entry never lowers one for a
 * file it does not match. Lowest wins because every entry is a statement that
 * the file is worth checking at that heading count; the most demanding
 * statement is the one that applies.
 *
 * Line count is the file's lines as an editor numbers them: markdownlint hands
 * rules a trailing empty element when the file ends with a newline, which is
 * not a line, and counting it would put a file of exactly 100 lines over a
 * 100-line limit.
 *
 * An unrecognised key, an object with neither `glob` nor
 * `withinFolderContaining`, or a wrongly typed value throws.
 * Silently ignoring a typo such as `longerthan` would drop the restriction and
 * put every file in scope, and nothing would say so. Every entry is validated
 * on every call, not only up to the first match, so a bad later entry cannot
 * hide behind an earlier one that happens to match.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { matchesAny } = require('./glob.cjs');

const ENTRY_KEYS = new Set(['glob', 'withinFolderContaining', 'exclude', 'longerThan', 'threshold']);

/**
 * Marker-file lookups, cached per directory and marker name. A lint run asks
 * about hundreds of files that share a few directories, and each answer takes
 * a walk to the filesystem root.
 *
 * Entries expire after a few seconds. In a CLI run that is the same as caching
 * for the whole run, but a long-lived host such as the VS Code extension keeps
 * this module loaded between lints, and a cache that never expired would go on
 * answering "no SKILL.md here" after one had been created.
 */
const MARKER_CACHE_TTL_MS = 5000;
const markerCache = new Map();

/** Forget every cached marker lookup. For tests that create and remove trees. */
function clearMarkerCache() {
  markerCache.clear();
}

function containsFile(dir, name) {
  try {
    return fs.statSync(path.join(dir, name)).isFile();
  } catch {
    return false;
  }
}

/**
 * Does `absPath`'s directory, or any ancestor of it, contain a file called
 * `name`? The path is resolved to absolute first and the walk stops at the
 * filesystem root. Every directory visited on the way to an answer is cached
 * with it, so a sibling file costs one lookup.
 */
function isWithinFolderContaining(absPath, name) {
  const now = Date.now();
  const visited = [];
  let dir = path.dirname(path.resolve(absPath));
  let found = false;
  for (;;) {
    const key = `${name}\0${dir}`;
    const hit = markerCache.get(key);
    if (hit !== undefined && now - hit.at < MARKER_CACHE_TTL_MS) {
      found = hit.found;
      break;
    }
    visited.push(key);
    if (containsFile(dir, name)) {
      found = true;
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const key of visited) markerCache.set(key, { found, at: now });
  return found;
}

/** Number of lines in the file, as an editor would number them. */
function lineCount(lines) {
  const n = lines.length;
  return n > 0 && lines[n - 1] === '' ? n - 1 : n;
}

function validate(entry, { allowThreshold = true } = {}) {
  if (typeof entry === 'string') return;

  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    throw new Error(`scope entry must be a glob string or an object, got ${JSON.stringify(entry)}`);
  }
  for (const key of Object.keys(entry)) {
    if (!ENTRY_KEYS.has(key)) {
      throw new Error(
        `scope entry has unknown key "${key}" (known: ${[...ENTRY_KEYS].join(', ')}): ${JSON.stringify(entry)}`,
      );
    }
  }
  if (!allowThreshold && 'threshold' in entry) {
    throw new Error(
      `scope entry has \`threshold\`, which this rule has no use for (it has no heading count): ${JSON.stringify(entry)}`,
    );
  }
  if (entry.glob === undefined && entry.withinFolderContaining === undefined) {
    throw new Error(`scope entry needs a \`glob\`, a \`withinFolderContaining\`, or both: ${JSON.stringify(entry)}`);
  }
  if (entry.glob !== undefined && typeof entry.glob !== 'string') {
    throw new Error(`scope entry \`glob\` must be a string: ${JSON.stringify(entry)}`);
  }
  if (entry.withinFolderContaining !== undefined) {
    const name = entry.withinFolderContaining;
    if (typeof name !== 'string' || name === '' || /[/\\]/.test(name) || name === '.' || name === '..') {
      throw new Error(
        `scope entry \`withinFolderContaining\` must be a bare file name, without \`/\` or \`\\\`: ${JSON.stringify(entry)}`,
      );
    }
  }
  if (entry.exclude !== undefined && !Array.isArray(entry.exclude)) {
    throw new Error(`scope entry \`exclude\` must be an array of globs: ${JSON.stringify(entry)}`);
  }
  if (entry.longerThan !== undefined && !Number.isInteger(entry.longerThan)) {
    throw new Error(`scope entry \`longerThan\` must be an integer: ${JSON.stringify(entry)}`);
  }
  if (entry.threshold !== undefined && !(Number.isInteger(entry.threshold) && entry.threshold >= 1)) {
    throw new Error(`scope entry \`threshold\` must be a positive integer: ${JSON.stringify(entry)}`);
  }
}

function entryMatches(entry, absPath, lines) {
  if (typeof entry === 'string') return matchesAny(absPath, [entry]);
  if (entry.glob !== undefined && !matchesAny(absPath, [entry.glob])) return false;
  if (entry.exclude && matchesAny(absPath, entry.exclude)) return false;
  if (entry.longerThan !== undefined && lineCount(lines) <= entry.longerThan) return false;
  // Last, because it touches the disk and the checks above are free.
  if (entry.withinFolderContaining !== undefined && !isWithinFolderContaining(absPath, entry.withinFolderContaining)) {
    return false;
  }
  return true;
}

/**
 * Resolve a file against a rule's `scope`: `{ inScope, threshold }`.
 *
 * `absPath` is from `toAbsolute`; `lines` is `params.lines`; `defaultThreshold`
 * is the rule-level heading threshold, used for every entry that does not carry
 * its own and for an absent scope. An absent scope restricts nothing. When the
 * file is out of scope, `threshold` is the default and should be ignored.
 *
 * `options.allowThreshold` (default true) is false for a rule with no heading
 * count, so that a `threshold` key in its scope throws instead of silently
 * doing nothing.
 */
function resolveScope(absPath, lines, scope, defaultThreshold, options = {}) {
  if (!scope) return { inScope: true, threshold: defaultThreshold };
  scope.forEach((entry) => validate(entry, options));
  const matching = scope.filter((entry) => entryMatches(entry, absPath, lines));
  if (matching.length === 0) return { inScope: false, threshold: defaultThreshold };
  const thresholds = matching.map((e) => (typeof e === 'object' && e.threshold !== undefined ? e.threshold : defaultThreshold));
  return { inScope: true, threshold: Math.min(...thresholds) };
}

/** Is a file in scope? An absent scope restricts nothing. */
function matchesScope(absPath, lines, scope) {
  return resolveScope(absPath, lines, scope, undefined).inScope;
}

module.exports = { matchesScope, resolveScope, lineCount, clearMarkerCache };
