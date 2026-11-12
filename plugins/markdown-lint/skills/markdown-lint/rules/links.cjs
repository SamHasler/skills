/**
 * Link rules: does the target exist, does the fragment exist, are the separators
 * right, and is a source line reference written so it actually scrolls.
 *
 * Split across several rule names rather than one, because markdownlint carries
 * severity per *rule* — so anything that should warn rather than fail has to be
 * its own rule. The alias in each name pair is the stable handle; use it in
 * config, not the number.
 */
'use strict';

const fs = require('node:fs');
const { links, isExternal, resolveTarget, slugsOfFile, headings, codeSpanRanges, maskCodeSpans } = require('./lib/md.cjs');
const { toAbsolute, matchesAny } = require('./lib/glob.cjs');

/** A file-ish reference with a line number: `useWidgetScopes.ts:222`. */
const REF = /([\w.@-]+\.[A-Za-z][\w]{0,5}):(\d+)/;
/** Code span closes, then the range carries on outside it. */
const SPLIT = /`[^`]*?:\d+`\s*[-–—]\s*\d+/;

/**
 * `s` with every inline code span removed outright (not masked). Used to test
 * whether a bare reference exists *outside* backticks — MDW002 below — so
 * deleting is correct where `links()`'s masking is not: there is no position
 * to preserve, and shrinking the string rules out a filler run accidentally
 * reassembling something REF could match. Shares delimiter-run matching with
 * `maskCodeSpans` so a double-backtick span (content containing a single
 * backtick) is handled the same way in both places.
 */
const stripCodeSpans = (s) => {
  const ranges = codeSpanRanges(s);
  if (ranges.length === 0) return s;
  let out = '';
  let last = 0;
  for (const r of ranges) {
    out += s.slice(last, r.start);
    last = r.end;
  }
  return out + s.slice(last);
};

/**
 * Does `target`, as written in the link, match one of the `allow` config
 * patterns? Matching is exact unless a pattern contains `*`, which matches
 * any run of characters (including none) — deliberately just the one
 * wildcard, not a full glob library, because the use case is "this one
 * fictional file" or "this whole folder of them", not path-segment matching.
 */
function targetAllowed(target, patterns) {
  return patterns.some((p) => {
    if (!p.includes('*')) return p === target;
    const re = new RegExp(
      '^' + p.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$',
    );
    return re.test(target);
  });
}

/**
 * `allow` config resolved for the file being linted.
 *
 * Two forms. A plain array means "every file" — unchanged from before. A map
 * keys each set of allowed targets to a glob matched against the LINTED
 * FILE's own absolute path (rules/lib/glob.cjs), so a worked-example
 * allowlist can be scoped to the one file it exists for rather than
 * applying everywhere. Matched on the absolute path for the same reason
 * `scope` is (see rules/toc.cjs): an `overrides` filter only ever sees a
 * path relative to the run's base directory, which is what made scoping the
 * override fragile whenever the linter ran from a folder other than the
 * one holding the file; an absolute path has no `..` to trip on, so
 * plain `**` is enough. A file matching more than one key gets the union of
 * their targets.
 */
function allowedTargets(params) {
  const allow = params.config.allow;
  if (!allow) return [];
  if (Array.isArray(allow)) return allow;
  const abs = toAbsolute(params.name);
  let targets = [];
  for (const [glob, patterns] of Object.entries(allow)) {
    if (matchesAny(abs, [glob])) targets = targets.concat(patterns);
  }
  return targets;
}

// ── MDE001 link-target ───────────────────────────────────────────────────────

const linkTarget = {
  names: ['MDE001', 'link-target'],
  description: 'Link target resolves to a file on disk',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    const allow = allowedTargets(params);
    for (const l of links(params.lines)) {
      if (!l.target || isExternal(l.dest)) continue;
      // A worked example deliberately pointing at a file that does not exist
      // — config, not a disable-comment, because a file may not be allowed to
      // carry markdownlint directives. Matched on the target as written,
      // before any resolving.
      if (targetAllowed(l.target, allow)) continue;
      // A `path/file.ts:222` destination is a malformed line reference, not a
      // missing file. Reporting both would send the author looking for a file
      // that is there; `link-line-form` names the actual fault.
      if (/:\d+(?:[-–—]\d+)?$/.test(l.target)) continue;
      // Only the extensions asked for — `.md` by default. A link into source
      // code is often written for the *published* site, where the relative
      // depth differs from the repo, so checking it here reports faults that
      // are not faults. Widen deliberately via config, not by accident.
      const exts = params.config.extensions || ['.md'];
      if (!exts.some((e) => l.target.toLowerCase().endsWith(e))) continue;
      const abs = resolveTarget(params.name, l.target);
      if (fs.existsSync(abs)) continue;
      onError({
        lineNumber: l.lineNumber,
        detail:
          `"${l.target}" does not exist, resolved against this file's own directory. ` +
          'Link paths are resolved from the file the link lives in, never from the repo root.',
        context: l.dest,
      });
    }
  },
};

// ── MDE002 link-fragment ─────────────────────────────────────────────────────

/** Lines of a file on disk, or none if it cannot be read. */
function readLines(absPath) {
  try {
    return require('node:fs').readFileSync(absPath, 'utf8').split(/\r?\n/);
  } catch {
    return [];
  }
}

/**
 * Ids of `<a id="…">` and `<a name="…">` anchors outside fenced code blocks,
 * HTML comments and inline code spans.
 *
 * Takes lines as written. For the linted file those are `params.lines`, which
 * markdownlint hands over with HTML-comment content masked but `<a>` elements
 * and other inline HTML untouched (checked by dumping `params.lines`); a linked
 * file is read raw from disk, so comments are removed here to treat both alike.
 */
function htmlAnchorIds(lines) {
  const kept = [];
  let fence = null;
  for (const line of lines) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (!fence) kept.push(line);
  }
  const text = kept
    .join('\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map(maskCodeSpans)
    .join('\n');
  const ids = new Set();
  const attr = /(?<=\s)(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const el of text.matchAll(/<a\s[^<>]*>/gi)) {
    for (const m of el[0].matchAll(attr)) ids.add(m[1] ?? m[2]);
  }
  return ids;
}

const linkFragment = {
  names: ['MDE002', 'link-fragment'],
  description: 'A #fragment names a heading, or an <a id|name> anchor, that exists',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    let ownSlugs = null;
    for (const l of links(params.lines)) {
      if (!l.fragment) continue;
      // `#L123` is a line reference for the file preview, not a heading anchor.
      if (/^L\d+/.test(l.fragment)) continue;
      if (isExternal(l.dest) && l.target) continue;

      let slugs;
      let where;
      if (!l.target) {
        ownSlugs ??= new Set(headings(params.lines).map((h) => h.slug));
        slugs = ownSlugs;
        where = 'this file';
      } else {
        if (!/\.md$/i.test(l.target)) continue;
        const abs = resolveTarget(params.name, l.target);
        slugs = slugsOfFile(abs);
        where = l.target;
        if (slugs === null) continue; // link-target reports the missing file
      }

      if (slugs.has(l.fragment)) continue;
      // An explicit `<a id="D01"></a>` or `<a name="D01">` anchor is a valid
      // target too. The id is matched exactly, case included, as a browser does.
      const anchorLines = l.target
        ? readLines(resolveTarget(params.name, l.target))
        : params.lines;
      if (htmlAnchorIds(anchorLines).has(l.fragment)) continue;
      onError({
        lineNumber: l.lineNumber,
        detail:
          `no heading in ${where} slugs to "#${l.fragment}", and no <a id> or <a name> ` +
          'anchor has that id. Slugs remove punctuation ' +
          'rather than replacing it, so an em dash leaves a double hyphen; do not hand-write ' +
          'an anchor, copy it from the rendered heading.',
        context: l.dest,
      });
    }
  },
};

// ── MDE003 / MDW001 separators ───────────────────────────────────────────────

const linkSeparatorMixed = {
  names: ['MDE003', 'link-separator-mixed'],
  description: 'Link path does not mix \\ and / as separators',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    for (const l of links(params.lines)) {
      if (!(l.dest.includes('\\') && l.dest.includes('/'))) continue;
      onError({
        lineNumber: l.lineNumber,
        detail:
          'mixes \\ and / as separators; use / throughout. Mixed separators are the form ' +
          'most likely to resolve on one machine and 404 everywhere else.',
        context: l.dest,
      });
    }
  },
};

const linkSeparatorBackslash = {
  names: ['MDW001', 'link-separator-backslash'],
  description: 'Link path uses / rather than \\',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    for (const l of links(params.lines)) {
      if (!l.dest.includes('\\') || l.dest.includes('/')) continue;
      onError({
        lineNumber: l.lineNumber,
        detail:
          'uses \\ as a separator; / is what resolves once published. A backslash works ' +
          'locally on Windows and 404s on the published site, so nothing catches it here.',
        context: l.dest,
      });
    }
  },
};

// ── MDE004 / MDW002 source line references ───────────────────────────────────

const linkLineForm = {
  names: ['MDE004', 'link-line-form'],
  description: 'A source line reference uses #L in the URL and one whole code span',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    for (const l of links(params.lines)) {
      if (SPLIT.test(l.text)) {
        onError({
          lineNumber: l.lineNumber,
          detail:
            'the code span closes before the line range ends; put the whole reference inside ' +
            'the backticks, as `file.ext:222-281`. Half a reference in a code span reads as ' +
            'two separate things and cannot be copied as one token.',
          context: l.text,
        });
      }
      const m = /:(\d+)(?:[-–—]\d+)?$/.exec(l.target);
      if (m && !isExternal(l.dest)) {
        onError({
          lineNumber: l.lineNumber,
          detail:
            `line number written as ":${m[1]}"; a browser needs "#L${m[1]}" to scroll to it, ` +
            'so as written the link opens the file at the top. It still *opens* the file, ' +
            'which is why this survives review.',
          context: l.dest,
        });
      }
    }
  },
};

const linkLineUnquoted = {
  names: ['MDW002', 'link-line-unquoted'],
  description: 'A source line reference in link text sits inside backticks',
  tags: ['links'],
  parser: 'none',
  function: (params, onError) => {
    for (const l of links(params.lines)) {
      const bare = REF.exec(stripCodeSpans(l.text));
      if (!bare) continue;
      onError({
        lineNumber: l.lineNumber,
        detail:
          'line reference is not in backticks; `file.ext:222` marks it as a location and ' +
          'keeps it copyable as one token.',
        context: bare[0],
      });
    }
  },
};

module.exports = [
  linkTarget,
  linkFragment,
  linkSeparatorMixed,
  linkSeparatorBackslash,
  linkLineForm,
  linkLineUnquoted,
];
