/**
 * Shared markdown parsing for the custom rules.
 *
 * Every rule here uses `parser: "none"` and walks `params.lines`. markdownlint's
 * micromark tokens would give a proper AST, but the checks we need are about the
 * *source text* — whether a reference sits inside backticks, whether a path uses
 * a backslash — and an AST normalises exactly those details away.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** `text` with inline HTML tags (`<a id="x">`, `</a>`, `<br/>`) removed. */
function stripHtmlTags(text) {
  return String(text).replace(/<\/?[A-Za-z][^<>]*>/g, '');
}

/**
 * GitHub/VitePress heading slug.
 *
 * The rule that trips everyone: punctuation is **removed, not replaced**, so an
 * em dash between words leaves the two spaces around it and yields a *double*
 * hyphen — `## A — b` becomes `#a--b`. Underscores survive; they are not
 * emphasis markers here, and stripping them mis-slugs any heading naming a
 * constant such as `WIDGET_MEMBER_ANY`.
 */
function slugify(text) {
  // Inline HTML tags contribute no text, as on GitHub: `<a id="D01"></a>D01`
  // slugs as `d01`. Only the tags go; text between them stays.
  let s = stripHtmlTags(String(text));
  s = s.replace(/`/g, '').replace(/\*\*/g, '').replace(/\*/g, '').replace(/~~/g, '');
  // A link in a heading contributes only its text.
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.toLowerCase().replace(/[^a-z0-9 _-]/g, '');
  s = s.trim();
  // One hyphen per space, NOT per run of spaces. Removing an em dash leaves the
  // spaces that flanked it, and those must become two hyphens — collapsing the
  // run here is the exact bug that makes a hand-written anchor look right.
  return s.replace(/ /g, '-');
}

/** An explicit `{#custom-id}` on a heading wins over the derived slug. */
function explicitId(text) {
  const m = /\{#([A-Za-z0-9_-]+)\}\s*$/.exec(text);
  return m ? m[1] : null;
}

/** Heading lines, with the duplicate-slug `-1`, `-2` suffixes GitHub adds. */
function headings(lines) {
  const out = [];
  const seen = new Map();
  eachContentLine(lines, (line, i) => {
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) return;
    const explicit = explicitId(m[2]);
    const base = explicit || slugify(m[2]);
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    out.push({
      level: m[1].length,
      text: m[2],
      // An explicit id is used verbatim; only derived slugs get GitHub's
      // duplicate suffix.
      slug: explicit || (n === 0 ? base : `${base}-${n}`),
      lineNumber: i + 1,
    });
  });
  return out;
}

/** The slugs a file on disk would expose, or null if it cannot be read. */
function slugsOfFile(absPath) {
  let src;
  try {
    src = fs.readFileSync(absPath, 'utf8');
  } catch {
    return null;
  }
  return new Set(headings(src.split(/\r?\n/)).map((h) => h.slug));
}

/**
 * Visit only lines outside fenced code blocks.
 *
 * Without this every rule reports the examples *in* the documentation — and this
 * suite's own SKILL.md is mostly worked examples of the faults it detects.
 */
function eachContentLine(lines, fn) {
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0].repeat(3);
      else if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    if (fence) continue;
    fn(line, i);
  }
}

/** True for anything a browser would fetch rather than resolve on disk. */
function isExternal(dest) {
  return /^([a-z][a-z0-9+.-]*:|\/\/|mailto:|#)/i.test(dest);
}

/**
 * Filler substituted for inline-code-span characters when masking a line.
 *
 * Chosen to be a character that cannot appear in ordinary markdown source and
 * cannot itself close or open anything the link regex or a downstream rule
 * cares about (`[`, `]`, `(`, `)`, backtick, whitespace) — so a masked span
 * can never accidentally re-form a bracket pair, a path separator, or a
 * `file.ext:222` line reference.
 */
const CODE_SPAN_FILLER = '\0';

/**
 * Ranges `{ start, end }` (end exclusive) of inline code spans in a string,
 * delimiters included.
 *
 * CommonMark closes a code span at the next run of backticks of *exactly* the
 * same length as the opener, not merely the next backtick — which is why a
 * span whose content itself contains a single backtick is written with a
 * double-backtick delimiter (`` `` `a\`b` `` ``). An opening run with no
 * matching closer is not a code span at all; those backticks are left as
 * literal text, per spec.
 */
function codeSpanRanges(s) {
  const runs = [];
  const runRe = /`+/g;
  let m;
  while ((m = runRe.exec(s)) !== null) {
    runs.push({ start: m.index, end: m.index + m[0].length, len: m[0].length });
  }
  const ranges = [];
  let i = 0;
  while (i < runs.length) {
    const open = runs[i];
    let j = i + 1;
    while (j < runs.length && runs[j].len !== open.len) j++;
    if (j < runs.length) {
      ranges.push({ start: open.start, end: runs[j].end });
      i = j + 1;
    } else {
      i++; // no run of the same length follows: literal backticks, not a span
    }
  }
  return ranges;
}

/** `line` with every inline code span replaced by same-length filler. */
function maskCodeSpans(line) {
  const ranges = codeSpanRanges(line);
  if (ranges.length === 0) return line;
  let out = line;
  for (const r of ranges) {
    out = out.slice(0, r.start) + CODE_SPAN_FILLER.repeat(r.end - r.start) + out.slice(r.end);
  }
  return out;
}

/**
 * Inline links, as source text.
 *
 * Deliberately not a full CommonMark parse: nested brackets in link text are
 * rare in this corpus and a greedy match would swallow following links. What
 * matters is that `text` keeps its backticks — the line-reference rules are
 * entirely about whether they are there.
 *
 * The regex runs against a **masked** copy of the line, not the line itself:
 * CommonMark resolves code spans before links, so `` `[text](target)` ``
 * written as a worked example of link syntax is never a link, and must not
 * be found as one. Masking (rather than a "skip if inside backticks" check
 * on the match) is what makes this correct for a code span merely *nested
 * inside* real link text, e.g. `` [`hooks.ts:78`](../hooks.ts#L78) `` — there
 * the opening `[` sits outside any code span, so it survives masking and the
 * match is still found; only its interior briefly reads as filler.
 *
 * Because the mask replaces every character with same-length filler, byte
 * offsets are identical between the masked and original line. So matching
 * happens on the masked copy (to decide *whether* something is a link) and
 * every substring — `text`, the destination, `column` — is then sliced back
 * out of the **original, unmasked** line at those same offsets, which is why
 * `text` still carries real backticks for the line-reference rules below.
 */
function links(lines) {
  const out = [];
  eachContentLine(lines, (line, i) => {
    const masked = maskCodeSpans(line);
    const re = /\[([^\]]*)\]\(([^)\s]*)(?:\s+"[^"]*")?\)/gd;
    let m;
    while ((m = re.exec(masked)) !== null) {
      const [tStart, tEnd] = m.indices[1];
      const [dStart, dEnd] = m.indices[2];
      const raw = line.slice(dStart, dEnd);
      const hash = raw.indexOf('#');
      out.push({
        text: line.slice(tStart, tEnd),
        dest: raw,
        target: hash === -1 ? raw : raw.slice(0, hash),
        fragment: hash === -1 ? '' : raw.slice(hash + 1),
        lineNumber: i + 1,
        column: m.index + 1,
        length: m[0].length,
        line,
      });
    }
  });
  return out;
}

/** Resolve a link target against the file being linted. */
function resolveTarget(fileName, target) {
  const dir = path.dirname(path.resolve(fileName));
  let t = target.replace(/\\/g, '/');
  try {
    t = decodeURIComponent(t);
  } catch {
    /* a malformed escape is still a path; use it as written */
  }
  return path.resolve(dir, t);
}

/**
 * The file's lines **as written on disk**.
 *
 * Necessary because markdownlint hands rules a masked copy: the content of an
 * HTML comment is replaced with dots, so `<!-- toc: none -->` arrives as
 * `<!-- .... .... -->`. Any directive of our own carried in a comment is
 * therefore invisible through `params.lines`.
 *
 * Use this **only** for reading directives. Everywhere else the masked copy is
 * what you want: it means a commented-out link or heading is correctly ignored
 * rather than linted.
 */
const rawCache = new Map();
function rawLines(params) {
  const key = params.name;
  if (rawCache.has(key)) return rawCache.get(key);
  let lines;
  try {
    lines = fs.readFileSync(path.resolve(key), 'utf8').split(/\r?\n/);
  } catch {
    lines = params.lines; // linting stdin, or the file has moved
  }
  rawCache.set(key, lines);
  return lines;
}

module.exports = {
  slugify,
  stripHtmlTags,
  explicitId,
  headings,
  slugsOfFile,
  eachContentLine,
  isExternal,
  codeSpanRanges,
  maskCodeSpans,
  links,
  resolveTarget,
  rawLines,
};
