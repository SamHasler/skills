/**
 * Table-of-contents extraction, shared by the five TOC rules.
 *
 * A TOC here is the anchor links appearing before the first `##`. Found
 * positionally rather than by a heading called "Contents", because none of these
 * documents label it.
 */
'use strict';

const { headings, eachContentLine, rawLines } = require('./md.cjs');

const DIRECTIVE_NONE = /<!--\s*toc:\s*none\s*-->/i;
const DIRECTIVE_DEPTH = /<!--\s*toc-depth:\s*([1-6])\s*-->/i;

/** Anchor links on one line: `[text](#slug)`, any number of them. */
const ANCHOR = /\[([^\]]+)\]\(#([^)]*)\)/g;

/**
 * Is this line part of a contents list rather than prose that happens to link
 * to a heading? Either a list item, or a line that is *only* anchor links and
 * the punctuation between them — which is how the flat `·`-separated form here
 * is written.
 */
function isTocLine(line) {
  if (!/\[[^\]]+\]\(#[^)]*\)/.test(line)) return false;
  if (/^\s*[-*+]\s/.test(line)) return true;
  const residue = line.replace(ANCHOR, '').replace(/[\s·•|,;:/–—-]/g, '');
  ANCHOR.lastIndex = 0;
  return residue === '';
}

function parse(params) {
  const lines = params.lines;
  const raw = rawLines(params);

  let optedOut = false;
  let declaredDepth = null;
  let firstH2Line = null;
  const entries = [];

  // Directives are read from the raw file: markdownlint masks comment content.
  for (const line of raw) {
    if (DIRECTIVE_NONE.test(line)) optedOut = true;
    const d = DIRECTIVE_DEPTH.exec(line);
    if (d) declaredDepth = Number(d[1]);
  }

  eachContentLine(lines, (line, i) => {
    if (firstH2Line === null && /^#{2,6}\s/.test(line)) firstH2Line = i + 1;
    if (firstH2Line !== null) return;
    if (!isTocLine(line)) return;

    let m;
    ANCHOR.lastIndex = 0;
    while ((m = ANCHOR.exec(line)) !== null) {
      entries.push({ text: m[1], slug: m[2], lineNumber: i + 1 });
    }
  });

  return { optedOut, declaredDepth, entries, firstH2Line, headings: headings(lines) };
}

/** The deepest heading level the TOC actually covers, or null if it covers none. */
function coveredDepth(toc) {
  const bySlug = new Map(toc.headings.map((h) => [h.slug, h]));
  let deepest = null;
  for (const e of toc.entries) {
    const h = bySlug.get(e.slug);
    if (h && (deepest === null || h.level > deepest)) deepest = h.level;
  }
  return deepest;
}

/**
 * Headings a TOC is expected to list: everything below the title, down to the
 * depth the TOC already demonstrates. A document whose TOC stops at H2 is not
 * failed for omitting H3s — that is reported once, by `toc-depth-hint`.
 */
function expectedHeadings(toc) {
  const limit = toc.declaredDepth || coveredDepth(toc) || 2;
  return toc.headings.filter((h) => h.level >= 2 && h.level <= limit);
}

module.exports = { parse, coveredDepth, expectedHeadings, isTocLine, DIRECTIVE_NONE, DIRECTIVE_DEPTH };
