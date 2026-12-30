#!/usr/bin/env node
// Write front matter from data, so that synthesis does not type it: fields of a run's meta-review.md,
// with the body lines that state them, and the whole front matter of every aggregate. See
// ../run-files.md, sections `meta-review.md` and `aggregate-by-<grouping>.md`, and ../panel.md.
//
//   node write-front-matter.mjs <run folder | meta-review.md> [--repo <path>] [--sha <pinned sha>]
//                               [--fixed-point <sha>]
//
// --repo         the repository or worktree whose git objects and refs the run reviewed; default the
//                current folder.
// --sha          the pinned SHA, and --fixed-point the fixed point. A first round has no squash refs,
//                so it needs both; in a later round they are read from the refs, and when
//                given must agree with them.
//
// In meta-review.md, when it exists, each entry of FIELDS sets its field, and those with a label
// insert or replace their body line after the reviewed-commit lines (the Reviewed as block, else the
// Meta-review line, else the Mode line, else the title):
//
//   reviewed.synthetic, .sha, .tree, .fixed_point, .head and .diff
//                          the values written into the aggregates: from the squash refs in a later
//                          round, and from --sha and --fixed-point in a first round; the diff from
//                          `git diff --shortstat`.
//   reviewed.dependencies  dependencies.json, written by `link-dependencies.mjs link --out`, or
//                          {"where":"checkout"} by the main session; null when the file is missing.
//                          Body line `**Dependencies:**`.
//   reviewed.gates         gates.json, written by the main session: a list of
//                          {"gate","result","commit"}, or null when no gate results are available
//                          ([] here); null when the file is missing. Body line `**Gates:**`.
//   reviewed.squashed      in a later round, `git log --reverse --format='%H %s' <fixed point>..<head>`;
//                          [] in a first round.
//   reviewed.refs          in a later round, refs/meta-review/<run folder name>/squash and /head; null
//                          in a first round.
//   reviewed.message       in a later round, squash-message.txt without its final newline; null in a
//                          first round.
//
// A missing data file means "not recorded", never "not linked" or "none available".
//
// In every aggregate-by-*.md it writes the whole block, schema aggregate/1: `run` from the run folder's
// name, `comments` from the aggregate's own comment headings and location lines
// (aggregate-comments.mjs), and `reviewed` from git, the refs and the run folder, with the
// dependencies and gates read as above. The body is left as it is.
//
// Running it again gives the same files. Nothing is written unless every file can be.
// Prints one JSON line: meta-review.md's fields and body lines, and each aggregate's comment counts.
// Exit codes: 0 written; 1 a data file, git or a run file could not be read or is not in the expected
// form; 2 usage error.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFolder, parseStat } from './add-front-matter.mjs';
import { AGGREGATE_FILE, countComments, readComments } from './aggregate-comments.mjs';
import { bodyOf, readFrontMatter, replaceFrontMatter, splitFrontMatter, withFrontMatter } from './front-matter.mjs';

const META = 'see run-files.md, section `meta-review.md`';
const AGGREGATE = 'see run-files.md, section `aggregate-by-<grouping>.md`';

function fail(message, code = 2) {
  console.error(`write-front-matter: ${message}`);
  process.exit(code);
}

class FieldError extends Error {
  constructor(field, message, section = META) {
    super(`${field}: ${message}; ${section}`);
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const SHA = /^[0-9a-f]{7,40}$/;

// The parsed JSON file, or undefined when it does not exist.
function readJson(folder, name, field) {
  const file = path.join(folder, name);
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new FieldError(field, `${name} is not valid JSON (${e.message})`);
  }
}

function readDependencies({ folder }) {
  const field = 'reviewed.dependencies';
  const data = readJson(folder, 'dependencies.json', field);
  if (data === undefined) return null;
  if (!isObject(data)) throw new FieldError(field, 'dependencies.json must hold an object');
  if (data.where === 'checkout') return { where: 'checkout', linked: null, skipped: null };
  if (data.where !== 'worktree') throw new FieldError(field, 'dependencies.json `where` must be "worktree" or "checkout"');
  const { linked, skipped } = data;
  if (!Array.isArray(linked) || !linked.every((f) => typeof f === 'string' && f)) {
    throw new FieldError(field, 'dependencies.json `linked` must be a list of folder names');
  }
  if (!Array.isArray(skipped) || !skipped.every((s) => isObject(s) && typeof s.folder === 'string' && typeof s.reason === 'string')) {
    throw new FieldError(field, 'dependencies.json `skipped` must be a list of {"folder","reason"}');
  }
  return { where: 'worktree', linked, skipped: skipped.map(({ folder: f, reason }) => ({ folder: f, reason })) };
}

function describeDependencies(value) {
  if (value === null) return 'not recorded';
  if (value.where === 'checkout') return 'reviewed in the checkout';
  const parts = ['review worktree'];
  if (value.linked.length) parts.push(`linked ${value.linked.join(', ')}`);
  if (value.skipped.length) parts.push(`skipped ${value.skipped.map((s) => `${s.folder} (${s.reason})`).join(', ')}`);
  if (parts.length === 1) parts.push('no folder the diff changes has a lockfile');
  return parts.join('; ');
}

function readGates({ folder }) {
  const field = 'reviewed.gates';
  const data = readJson(folder, 'gates.json', field);
  if (data === undefined) return null;
  if (data === null) return [];
  if (!Array.isArray(data)) throw new FieldError(field, 'gates.json must hold a list, or null when no gate results are available');
  return data.map((g, i) => {
    if (!isObject(g) || typeof g.gate !== 'string' || !g.gate.trim()) throw new FieldError(field, `gates.json item ${i + 1} needs a "gate" name`);
    if (g.result !== 'pass' && g.result !== 'fail') throw new FieldError(field, `gates.json item ${i + 1}: "result" must be "pass" or "fail"`);
    if (typeof g.commit !== 'string' || !SHA.test(g.commit)) throw new FieldError(field, `gates.json item ${i + 1}: "commit" must be a SHA`);
    return { gate: g.gate, result: g.result, commit: g.commit };
  });
}

function describeGates(value) {
  if (value === null) return 'not recorded';
  if (!value.length) return 'none available';
  const commits = new Set(value.map((g) => g.commit));
  if (commits.size === 1) return `${value.map((g) => `${g.gate} ${g.result}`).join(', ')}, on ${value[0].commit}`;
  return value.map((g) => `${g.gate} ${g.result} on ${g.commit}`).join(', ');
}

// ---- git ----

function git(repo, args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : null;
}

// The full SHA a revision names, or null.
const revParse = (repo, rev) => git(repo, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`])?.trim() || null;

// What the squash refs say about the round, read once per run: in a later round the synthetic commit,
// its tree and parent, the head, the squashed commits, the ref names and the message; in a first round
// { synthetic: false }.
function roundOf(ctx) {
  if (ctx.squash) return ctx.squash;
  const { repo, folder, name } = ctx;
  if (git(repo, ['rev-parse', '--git-dir']) === null) {
    throw new FieldError('reviewed', `${repo} is not a git repository, so the squash refs cannot be read; pass --repo <the repository or worktree reviewed>`);
  }
  const refs = { squash: `refs/meta-review/${name}/squash`, head: `refs/meta-review/${name}/head` };
  const squash = revParse(repo, refs.squash);
  const head = revParse(repo, refs.head);
  const messageFile = path.join(folder, 'squash-message.txt');
  if (!squash && !head) {
    if (fs.existsSync(messageFile)) {
      throw new FieldError('reviewed.refs', `the run folder holds squash-message.txt but ${refs.squash} and ${refs.head} do not exist in ${repo}; rebuild them from commits.bundle (SKILL.md, "Rounds after the first")`);
    }
    return (ctx.squash = { synthetic: false });
  }
  if (!squash || !head) throw new FieldError('reviewed.refs', `${squash ? refs.head : refs.squash} does not exist in ${repo}, though ${squash ? refs.squash : refs.head} does`);
  const tree = git(repo, ['rev-parse', `${squash}^{tree}`])?.trim();
  const parents = git(repo, ['rev-list', '--parents', '-n', '1', squash])?.trim().split(' ').slice(1) ?? [];
  if (parents.length !== 1) throw new FieldError('reviewed.fixed_point', `${refs.squash} must point to a commit with one parent, the fixed point; it has ${parents.length}`);
  const log = git(repo, ['log', '--reverse', '--format=%H %s', `${parents[0]}..${head}`]);
  if (log === null) throw new FieldError('reviewed.squashed', `git log ${parents[0]}..${head} failed in ${repo}`);
  const squashed = log.split('\n').filter(Boolean).map((l) => ({ sha: l.slice(0, 40), subject: l.slice(41) }));
  if (!fs.existsSync(messageFile)) throw new FieldError('reviewed.message', `squash-message.txt is missing from the run folder, though ${refs.squash} exists`);
  const message = fs.readFileSync(messageFile, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
  return (ctx.squash = { synthetic: true, sha: squash, tree, fixed_point: parents[0], head, squashed, refs, message });
}

// The whole `reviewed` object for an aggregate.
function reviewedOf(ctx) {
  const { repo } = ctx;
  const round = roundOf(ctx);
  const given = (option, field) => {
    if (!ctx[option]) return null;
    const sha = revParse(repo, ctx[option]);
    if (!sha) throw new FieldError(field, `--${option === 'sha' ? 'sha' : 'fixed-point'} ${ctx[option]} is not a commit in ${repo}`, AGGREGATE);
    return sha;
  };
  const sha = given('sha', 'reviewed.sha');
  const fixedPoint = given('fixedPoint', 'reviewed.fixed_point');
  let base;
  if (round.synthetic) {
    if (sha && sha !== round.sha) throw new FieldError('reviewed.sha', `--sha ${ctx.sha} is not the commit ${round.refs.squash} points to`, AGGREGATE);
    if (fixedPoint && fixedPoint !== round.fixed_point) throw new FieldError('reviewed.fixed_point', `--fixed-point ${ctx.fixedPoint} is not the parent of ${round.refs.squash}`, AGGREGATE);
    base = { synthetic: true, sha: round.sha, tree: round.tree, fixed_point: round.fixed_point, head: round.head };
  } else {
    const missing = !sha ? ['reviewed.sha', '--sha <pinned sha>'] : !fixedPoint ? ['reviewed.fixed_point', '--fixed-point <sha>'] : null;
    if (missing) throw new FieldError(missing[0], `refs/meta-review/${ctx.name}/squash does not exist, so this is a first round, and the pinned commit and fixed point come from the arguments: pass ${missing[1]}`, AGGREGATE);
    base = { synthetic: false, sha, tree: git(repo, ['rev-parse', `${sha}^{tree}`]).trim(), fixed_point: fixedPoint, head: sha };
  }
  const stat = git(repo, ['diff', '--shortstat', `${base.fixed_point}...${base.sha}`]);
  if (stat === null) throw new FieldError('reviewed.diff', `git diff --shortstat ${base.fixed_point}...${base.sha} failed in ${repo}`, AGGREGATE);
  const diff = stat.trim() ? parseStat(stat.trim()) : { files: 0, insertions: 0, deletions: 0 };
  return {
    ...base,
    diff,
    dependencies: readDependencies(ctx),
    gates: readGates(ctx),
    squashed: round.squashed ?? [],
    refs: round.synthetic ? round.refs : null,
    message: round.synthetic ? round.message : null,
  };
}

// The run's `reviewed` object, computed once, so that meta-review.md and the aggregates agree.
const reviewedFor = (ctx) => (ctx.reviewed ??= reviewedOf(ctx));

// An entry of FIELDS for a `reviewed` field that comes from git and has no body line.
const gitField = (key) => ({
  field: `reviewed.${key}`,
  read: (ctx) => reviewedFor(ctx)[key],
  set: (fm, v) => (fm.reviewed[key] = v),
});

// One entry per meta-review.md front matter field this script writes. To add a field, add an entry:
// `read` turns the run (its folder, repository and arguments) into the field's value (null when not
// recorded), `set` puts it in the front matter, and `label` and `describe` give its body line, or are
// left out for a field with none.
export const FIELDS = [
  {
    field: 'reviewed.dependencies',
    read: readDependencies,
    set: (fm, v) => (fm.reviewed.dependencies = v),
    label: 'Dependencies',
    describe: describeDependencies,
  },
  {
    field: 'reviewed.gates',
    read: readGates,
    set: (fm, v) => (fm.reviewed.gates = v),
    label: 'Gates',
    describe: describeGates,
  },
  ...['synthetic', 'sha', 'tree', 'fixed_point', 'head', 'diff', 'squashed', 'refs', 'message'].map(gitField),
];

const labelLine = (label) => new RegExp(`^\\*\\*${label}:\\*\\*`);

// The index of the last line of the reviewed-commit information in the body: the Reviewed as block,
// else the Meta-review line, else the Mode line, else the title.
function anchorLine(lines) {
  const reviewedAs = lines.findIndex((l) => labelLine('Reviewed as').test(l));
  if (reviewedAs >= 0) {
    let i = reviewedAs + 1;
    while (i < lines.length && lines[i].trim() === '') i++;
    let last = reviewedAs;
    while (i < lines.length && lines[i].trim() !== '') last = i++;
    return last;
  }
  for (const label of ['Meta-review', 'Mode']) {
    const i = lines.findIndex((l) => labelLine(label).test(l));
    if (i >= 0) return i;
  }
  const title = lines.findIndex((l) => /^# /.test(l));
  if (title >= 0) return title;
  throw new Error('meta-review.md has no title, Mode, Meta-review or Reviewed as line to put the body lines after');
}

// The body with each line set: replaced where its label is already present, otherwise inserted as its
// own paragraph after the previous body line this script writes, or after the anchor.
export function setBodyLines(body, entries) {
  const eol = body.includes('\r\n') ? '\r\n' : '\n';
  const lines = body.split(/\r?\n/);
  let after = null;
  for (const { label, text } of entries) {
    const line = `**${label}:** ${text}`;
    const at = lines.findIndex((l) => labelLine(label).test(l));
    if (at >= 0) {
      lines[at] = line;
      after = at;
      continue;
    }
    const prev = after ?? anchorLine(lines);
    lines.splice(prev + 1, 0, '', line);
    after = prev + 2;
  }
  return lines.join(eol);
}

export function writeFrontMatter(text, ctx) {
  const split = splitFrontMatter(text);
  if (!split) throw new Error(`meta-review.md has no front matter; ${META}`);
  let fm;
  try {
    fm = readFrontMatter(text);
  } catch (e) {
    throw new Error(`meta-review.md front matter cannot be read (${e.message}); ${META}`);
  }
  if (!isObject(fm.reviewed)) throw new FieldError('reviewed', 'meta-review.md front matter has no `reviewed` block');
  const values = {};
  const lines = [];
  for (const f of FIELDS) {
    const v = f.read(ctx);
    f.set(fm, v);
    values[f.field] = v;
    if (f.label) lines.push({ label: f.label, text: f.describe(v) });
  }
  const withFields = replaceFrontMatter(text, fm);
  const after = splitFrontMatter(withFields);
  const head = withFields.slice(0, withFields.length - after.body.length);
  const body = setBodyLines(after.body, lines);
  return { text: head + body, values, lines: lines.map((l) => `**${l.label}:** ${l.text}`) };
}

// An aggregate's text with its front matter written, and the block.
export function writeAggregate(text, ctx) {
  const parts = parseFolder(ctx.name);
  const data = {
    schema: 'aggregate/1',
    run: { ticket: parts.ticket, slug: parts.slug, sha: parts.sha, round: parts.round, folder: ctx.name },
    comments: countComments(readComments(bodyOf(text))),
    reviewed: reviewedFor(ctx),
  };
  return { text: splitFrontMatter(text) ? replaceFrontMatter(text, data) : withFrontMatter(data, text), data };
}

// Every file this script writes in the run folder, with its new text, written only when all succeed.
export function writeRun({ folder, metaReview, repo, sha, fixedPoint }) {
  const ctx = { folder, name: path.basename(folder), repo, sha, fixedPoint };
  const out = { file: null, fields: {}, body: [], aggregates: [] };
  const writes = [];
  if (fs.existsSync(metaReview)) {
    const r = writeFrontMatter(fs.readFileSync(metaReview, 'utf8'), ctx);
    writes.push([metaReview, r.text]);
    Object.assign(out, { file: metaReview, fields: r.values, body: r.lines });
  }
  for (const name of fs.readdirSync(folder).filter((f) => AGGREGATE_FILE.test(f)).sort()) {
    const file = path.join(folder, name);
    const r = writeAggregate(fs.readFileSync(file, 'utf8'), ctx);
    writes.push([file, r.text]);
    out.aggregates.push({ file, comments: r.data.comments });
  }
  if (!writes.length) throw new Error(`${folder} holds neither meta-review.md nor an aggregate-by-*.md`);
  for (const [file, text] of writes) fs.writeFileSync(file, text);
  return out;
}

const USAGE = 'usage: write-front-matter.mjs <run folder | meta-review.md> [--repo <path>] [--sha <pinned sha>] [--fixed-point <sha>]';

function main() {
  const args = process.argv.slice(2);
  const options = { repo: process.cwd(), sha: null, fixedPoint: null };
  const names = { '--repo': 'repo', '--sha': 'sha', '--fixed-point': 'fixedPoint' };
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (Object.hasOwn(names, args[i])) {
      if (i + 1 >= args.length) fail(`${args[i]} needs a value\n${USAGE}`);
      options[names[args[i]]] = args[++i];
    } else if (args[i].startsWith('--')) fail(`unknown option ${args[i]}\n${USAGE}`);
    else positional.push(args[i]);
  }
  if (positional.length !== 1) fail(USAGE);
  const [target] = positional;
  if (!fs.existsSync(target)) fail(`${target} does not exist`);
  const isFolder = fs.statSync(target).isDirectory();
  const folder = path.resolve(isFolder ? target : path.dirname(target));
  const metaReview = isFolder ? path.join(folder, 'meta-review.md') : path.resolve(target);
  try {
    console.log(JSON.stringify(writeRun({ folder, metaReview, ...options })));
  } catch (e) {
    fail(e.message, 1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
