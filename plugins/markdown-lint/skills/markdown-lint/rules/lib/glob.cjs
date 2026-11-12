/**
 * Minimal glob matcher for path-shaped globs — used by `scope` (toc-required,
 * toc-depth-hint; entry forms and line thresholds are in lib/scope.cjs) and
 * the `allow`-map keys (link-target).
 *
 * Both match against the LINTED FILE's own ABSOLUTE path, never a
 * base-relative one. That is deliberate: an `overrides` filter glob is
 * matched by markdownlint-cli2 against a path relative to the run's base
 * directory (cwd, or VS Code's workspace folder), and whenever the linted
 * file sits outside that folder the relative path starts with one or more
 * `../` segments — which `**` cannot cross, so the filter silently stops
 * matching. An absolute path never contains `..`, so plain `**` suffices
 * here and no extglob workaround is needed. The trade-off is that these
 * globs also match ancestors outside any repo (`/home/...`,
 * `/mnt/...`) — accepted, because the alternative is the silent
 * failure above.
 *
 * Not micromatch: a custom rule's `require` resolves from the rule's own
 * directory (there is no guarantee micromatch is installed there), and VS
 * Code's markdownlint extension bundles micromatch into itself rather than
 * exposing it to a loaded custom rule. This is small enough to own directly.
 *
 * Supported: `**` — any number of path segments, including none; `*` — any
 * run of characters within one segment; `?` — one character within a
 * segment. Every other character is matched literally.
 */
'use strict';

const path = require('node:path');

/** `p`, resolved to an absolute path and normalised to forward slashes. */
function toAbsolute(p) {
  return path.resolve(p).replace(/\\/g, '/');
}

const REGEXP_SPECIAL = /[.+^${}()|[\]\\]/g;

/** One glob pattern, converted to a `RegExp` source fragment (no anchors). */
function convert(glob) {
  let out = '';
  let i = 0;
  const n = glob.length;
  while (i < n) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      const atStart = i === 0 || glob[i - 1] === '/';
      const atEnd = i + 2 === n;
      const slashAfter = glob[i + 2] === '/';
      if (atStart && slashAfter) {
        // '**/' — zero or more whole path segments, including none.
        out += '(?:.*/)?';
        i += 3;
        continue;
      }
      if (atStart && atEnd) {
        // trailing '**' — the rest of the path, however many segments.
        out += '.*';
        i += 2;
        continue;
      }
      // '**' not bounded by slashes on both sides — fall back to "any run
      // of characters", same shape as a lone '*' but also crossing '/'.
      out += '.*';
      i += 2;
      continue;
    }
    if (c === '*') {
      out += '[^/]*';
      i += 1;
      continue;
    }
    if (c === '?') {
      out += '[^/]';
      i += 1;
      continue;
    }
    out += c.replace(REGEXP_SPECIAL, '\\$&');
    i += 1;
  }
  return out;
}

// Case-insensitive on win32, matching the filesystem it runs on; the
// filenames these globs match are otherwise compared byte-for-byte.
const FLAGS = process.platform === 'win32' ? 'i' : '';

/** Compile one glob pattern to a `RegExp` anchored at both ends. */
function globToRegExp(glob) {
  return new RegExp(`^${convert(glob)}$`, FLAGS);
}

/** Does `absPath` (from `toAbsolute`) match any pattern in `globs`? */
function matchesAny(absPath, globs) {
  if (!globs || globs.length === 0) return false;
  return globs.some((g) => globToRegExp(g).test(absPath));
}

module.exports = { toAbsolute, globToRegExp, matchesAny };
