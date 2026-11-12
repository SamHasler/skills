/**
 * Table-of-contents rules: is there one, does it list every heading, is it in
 * document order, and has an entry's wording drifted from its heading.
 *
 * Four rule names because severity differs and because they need switching on
 * independently: the coverage rules are useful everywhere, `toc-required` only
 * where a TOC is the convention.
 */
'use strict';

const path = require('node:path');
const toc = require('./lib/toc.cjs');
const { stripHtmlTags } = require('./lib/md.cjs');
const { toAbsolute } = require('./lib/glob.cjs');
const { resolveScope } = require('./lib/scope.cjs');

const DEFAULT_EXEMPT = ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', 'README.md'];

/** Exempt on basename, from rule config. */
function exempt(params) {
  const list = params.config.exempt || DEFAULT_EXEMPT;
  return list.includes(path.basename(params.name));
}

/** The rule-level heading threshold when neither the config nor a scope entry sets one. */
const DEFAULT_THRESHOLD = 8;

/**
 * Is this file in scope for a rule config carrying a `scope` option? Absent
 * `scope` means no restriction — there is no default scope in code, only in
 * the shipping config — so every other caller of this rule (the fixtures
 * config, a future config) is unaffected unless it opts in. `scope` globs
 * match against the file's own absolute path (see rules/lib/glob.cjs):
 * an override filter only ever sees a path relative to the run's base
 * directory, which is what made the old `overrides`-based scoping fragile
 * outside a repo; matching here on the absolute path sidesteps that
 * entirely, at the cost of also matching ancestors outside any repo.
 *
 * A `scope` entry is a glob string or an object that can add `exclude` globs,
 * a `longerThan` line count, a heading `threshold` and a
 * `withinFolderContaining` marker file name (the file is in scope only inside
 * a folder holding that file, checked on disk rather than by path text, which
 * is how skill reference files are recognised) — see rules/lib/scope.cjs.
 * Returns `{ inScope, threshold }`, where `threshold` is
 * the lowest heading count among the matching entries, each defaulting to the
 * rule-level `threshold` (itself defaulting to 8) when it has none. A threshold
 * counts every heading of any level, the title included, outside fenced code.
 * `options` goes to `resolveScope`; toc-depth-hint, which has no heading count,
 * passes `{ allowThreshold: false }`.
 */
function resolve(params, options) {
  const ruleThreshold = params.config.threshold ?? DEFAULT_THRESHOLD;
  return resolveScope(toAbsolute(params.name), params.lines, params.config.scope, ruleThreshold, options);
}

// ── MDE005 toc-required ──────────────────────────────────────────────────────

const tocRequired = {
  names: ['MDE005', 'toc-required'],
  description: 'A document with several headings opens with a table of contents',
  tags: ['toc'],
  parser: 'none',
  function: (params, onError) => {
    if (exempt(params)) return;
    const { inScope, threshold } = resolve(params);
    if (!inScope) return;
    const t = toc.parse(params);
    if (t.optedOut || t.entries.length > 0) return;

    const count = t.headings.length;
    if (count < threshold) return;

    onError({
      lineNumber: 1,
      detail:
        `${count} headings and no anchor-link list before the first ##; add one after the ` +
        'title, or record the exemption with <!-- toc: none -->. A document this long is ' +
        'navigated by its contents list, and a missing one is invisible to every other check.',
      context: '(no table of contents)',
    });
  },
};

// ── MDE006 toc-coverage ──────────────────────────────────────────────────────

const tocCoverage = {
  names: ['MDE006', 'toc-coverage'],
  description: 'Every heading within the TOC depth appears in the TOC',
  tags: ['toc'],
  parser: 'none',
  function: (params, onError) => {
    const t = toc.parse(params);
    if (t.optedOut || t.entries.length === 0) return;

    const listed = new Set(t.entries.map((e) => e.slug));
    for (const h of toc.expectedHeadings(t)) {
      if (listed.has(h.slug)) continue;
      onError({
        lineNumber: h.lineNumber,
        detail:
          `heading (H${h.level}) is not in the table of contents. A contents list that has ` +
          'silently stopped matching the document is worse than none, because it reads as ' +
          'authoritative.',
        context: h.text,
      });
    }
  },
};

// ── MDE007 toc-order ─────────────────────────────────────────────────────────

const tocOrder = {
  names: ['MDE007', 'toc-order'],
  description: 'TOC entries appear in document order',
  tags: ['toc'],
  parser: 'none',
  function: (params, onError) => {
    const t = toc.parse(params);
    if (t.optedOut || t.entries.length === 0) return;

    const pos = new Map(t.headings.map((h, i) => [h.slug, i]));
    let high = -1;
    for (const e of t.entries) {
      const p = pos.get(e.slug);
      if (p === undefined) continue; // toc-coverage's business, not ours
      if (p < high) {
        onError({
          lineNumber: e.lineNumber,
          detail:
            'appears after an entry that comes later in the document. Reordering sections ' +
            'without reordering the list leaves both looking plausible in isolation.',
          context: e.text,
        });
      } else {
        high = p;
      }
    }
  },
};

// ── MDW003 toc-text-drift ────────────────────────────────────────────────────

const words = (s) =>
  new Set(
    stripHtmlTags(s)
      .toLowerCase()
      .replace(/`|\*+|~~/g, '')
      .split(/[^a-z0-9_]+/)
      .filter(Boolean),
  );

const tocTextDrift = {
  names: ['MDW003', 'toc-text-drift'],
  description: 'TOC entry wording still matches its heading',
  tags: ['toc'],
  parser: 'none',
  function: (params, onError) => {
    const t = toc.parse(params);
    if (t.optedOut || t.entries.length === 0) return;

    const bySlug = new Map(t.headings.map((h) => [h.slug, h]));
    for (const e of t.entries) {
      const h = bySlug.get(e.slug);
      if (!h) continue;
      const hw = words(h.text);
      const extra = [...words(e.text)].filter((w) => !hw.has(w));
      if (extra.length === 0) continue;
      onError({
        lineNumber: e.lineNumber,
        detail:
          `entry text has words not in the heading (${extra.join(', ')}): heading is ` +
          `"${h.text}". A deliberate abbreviation is fine — this warns rather than fails ` +
          'so it can be left alone.',
        context: e.text,
      });
    }
  },
};

// ── MDW004 toc-depth-hint ────────────────────────────────────────────────────

const tocDepthHint = {
  names: ['MDW004', 'toc-depth-hint'],
  description: 'Headings below the TOC depth are declared rather than merely absent',
  tags: ['toc'],
  parser: 'none',
  function: (params, onError) => {
    // Meant to FOLLOW toc-required's scope — the remedy this rule asks for
    // (a `<!-- toc-depth: N -->` directive) is this suite's own convention,
    // which should not be written outside the tree that convention applies
    // to. A rule cannot read another rule's options, so this is its own
    // copy of the same scope entries (exclusions and line thresholds
    // included, since both come through `resolve`), not a reference; the
    // shipping config's drift-guard test is what keeps the two copies from
    // diverging in what both use (glob, withinFolderContaining, exclude,
    // longerThan).
    //
    // An entry's heading `threshold` is toc-required's alone: this rule has no
    // heading-count criterion (it fires on a document that already has a TOC),
    // so there is nothing for the number to override, and a scope entry that
    // carries one throws rather than doing nothing.
    if (!resolve(params, { allowThreshold: false }).inScope) return;
    const t = toc.parse(params);
    if (t.optedOut || t.entries.length === 0 || t.declaredDepth) return;

    const depth = toc.coveredDepth(t);
    if (!depth) return;
    const below = t.headings.filter((h) => h.level === depth + 1);
    if (below.length === 0) return;

    onError({
      lineNumber: t.entries[0].lineNumber,
      detail:
        `${below.length} H${depth + 1} heading(s) sit below the TOC's depth of H${depth}. ` +
        `If that is deliberate, record it with <!-- toc-depth: ${depth} --> above the TOC; ` +
        'otherwise add them. Declaring it stops this being re-reported as drift.',
      context: `(H${depth + 1} headings omitted)`,
    });
  },
};

module.exports = [tocRequired, tocCoverage, tocOrder, tocTextDrift, tocDepthHint];
