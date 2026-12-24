#!/usr/bin/env node
// Write fields of a run's meta-review.md front matter from data files in the run folder, together
// with the body lines that state them, so that synthesis does not type them. The aim is for this
// script to write every field from data, leaving synthesis only the body; for now it writes the two
// fields in FIELDS below. See ../run-files.md, section `meta-review.md`, and ../panel.md.
//
//   node write-front-matter.mjs <meta-review.md>
//
// Each field reads one JSON file from the folder of <meta-review.md>, sets its front matter field,
// and inserts or replaces its body line after the reviewed-commit lines (the Reviewed as block, else
// the Meta-review line, else the Mode line, else the title). Running it again gives the same file.
//
//   reviewed.dependencies  dependencies.json, written by `link-dependencies.mjs link --out`, or
//                          {"where":"checkout"} by the main session; null when the file is missing.
//                          Body line `**Dependencies:**`.
//   reviewed.gates         gates.json, written by the main session: a list of
//                          {"gate","result","commit"}, or null when no gate results are available
//                          ([] here); null when the file is missing. Body line `**Gates:**`.
//
// A missing file means "not recorded", never "not linked" or "none available".
//
// Prints one JSON line: the file, each field's value and each body line. Exit codes: 0 written;
// 1 a data file or meta-review.md could not be read or is not in the expected form; 2 usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readFrontMatter, replaceFrontMatter, splitFrontMatter } from './front-matter.mjs';

const RULES = 'see run-files.md, section `meta-review.md`';

function fail(message, code = 2) {
  console.error(`write-front-matter: ${message}`);
  process.exit(code);
}

class FieldError extends Error {
  constructor(field, message) {
    super(`${field}: ${message}; ${RULES}`);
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

function readDependencies(folder) {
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

function readGates(folder) {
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

// One entry per front matter field this script writes. To add a field, add an entry: `read` turns the
// run folder's data into the field's value (null when not recorded), `set` puts it in the front
// matter, and `label` and `describe` give its body line, or are left out for a field with none.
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

export function writeFrontMatter(text, folder) {
  const split = splitFrontMatter(text);
  if (!split) throw new Error(`meta-review.md has no front matter; ${RULES}`);
  let fm;
  try {
    fm = readFrontMatter(text);
  } catch (e) {
    throw new Error(`meta-review.md front matter cannot be read (${e.message}); ${RULES}`);
  }
  if (!isObject(fm.reviewed)) throw new FieldError('reviewed', 'meta-review.md front matter has no `reviewed` block');
  const values = {};
  const lines = [];
  for (const f of FIELDS) {
    const v = f.read(folder);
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

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0].startsWith('--')) fail('usage: write-front-matter.mjs <meta-review.md>');
  const [file] = args;
  if (!fs.existsSync(file)) fail(`${file} does not exist`);
  try {
    const { text, values, lines } = writeFrontMatter(fs.readFileSync(file, 'utf8'), path.dirname(path.resolve(file)));
    fs.writeFileSync(file, text);
    console.log(JSON.stringify({ file, fields: values, body: lines }));
  } catch (e) {
    fail(e.message, 1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
