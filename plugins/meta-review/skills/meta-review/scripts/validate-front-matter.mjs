#!/usr/bin/env node
// Validates the front matter of meta-review run files against the JSON Schemas in ../schemas/.
//
//   node validate-front-matter.mjs [--json] <run file or run folder> [<run file or run folder> ...]
//
// A run folder stands for the run files directly inside it: meta-review.md, J<n>-*.md judge files,
// triage.md, outcome.md and remedies.md. Each is read with front-matter.mjs, the schema is chosen from
// the block's `schema` field, and the block is checked with json-schema.mjs. A run file with no front
// matter, an unreadable block, an unknown `schema` value, or a `schema` value that belongs to another
// kind of file is invalid. Any other file (report.md, aggregates, ...) has no schema and is skipped.
//
// Prints one line per file, or with --json an object with `results` and `summary`.
// Exit 0 when every run file is valid, 1 when any is invalid, 2 on a usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadValidator } from './json-schema.mjs';
import { readFrontMatter } from './front-matter.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));

// The `schema` value each kind of run file carries, and the JSON Schema file that checks it.
const SCHEMA_FILES = {
  'meta-review/1': 'meta-review.schema.json',
  'meta-review-judge/1': 'judge.schema.json',
  'meta-review-triage/1': 'triage.schema.json',
  'meta-review-outcome/1': 'outcome.schema.json',
  'meta-review-remedies/1': 'remedies.schema.json',
};

// The `schema` value a run file's name calls for, or null when the name is not a run file's.
export function expectedSchema(file) {
  const name = path.basename(file);
  if (name === 'meta-review.md') return 'meta-review/1';
  if (name === 'triage.md') return 'meta-review-triage/1';
  if (name === 'outcome.md') return 'meta-review-outcome/1';
  if (name === 'remedies.md') return 'meta-review-remedies/1';
  if (/^J\d+-.*\.md$/.test(name)) return 'meta-review-judge/1';
  return null;
}

const validators = {};
const validatorFor = (schemaValue) =>
  (validators[schemaValue] ??= loadValidator(path.join(SCHEMAS, SCHEMA_FILES[schemaValue])));

// The result for one file: { file, status: 'valid' | 'invalid' | 'skipped', schema, errors }.
export function validateFile(file) {
  const expected = expectedSchema(file);
  if (!expected) return { file, status: 'skipped', schema: null, errors: [] };
  const invalid = (errors, schema = null) => ({ file, status: 'invalid', schema, errors });
  let data;
  try {
    data = readFrontMatter(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return invalid([`front matter cannot be read: ${e.message}`]);
  }
  if (data === null) return invalid([`no front matter; ${path.basename(file)} needs a ${expected} block`]);
  if (typeof data !== 'object' || Array.isArray(data) || typeof data.schema !== 'string') {
    return invalid([`front matter has no \`schema\` field; expected "${expected}"`]);
  }
  if (!Object.hasOwn(SCHEMA_FILES, data.schema)) {
    return invalid([`unknown schema "${data.schema}"; expected "${expected}"`]);
  }
  if (data.schema !== expected) {
    return invalid([`schema "${data.schema}" does not belong to ${path.basename(file)}; expected "${expected}"`], data.schema);
  }
  const errors = validatorFor(data.schema)(data);
  return { file, status: errors.length ? 'invalid' : 'valid', schema: data.schema, errors };
}

function main(argv) {
  const json = argv.includes('--json');
  const targets = argv.filter((a) => a !== '--json');
  const usage = (message) => {
    if (message) console.error(message);
    console.error('usage: validate-front-matter.mjs [--json] <run file or run folder> [<run file or run folder> ...]');
    return 2;
  };
  if (!targets.length) return usage();
  const bad = targets.find((t) => t.startsWith('-'));
  if (bad) return usage(`unknown option ${bad}`);

  const files = [];
  for (const t of targets) {
    if (!fs.existsSync(t)) return usage(`${t}: no such file or folder`);
    if (fs.statSync(t).isDirectory()) {
      const names = fs.readdirSync(t).filter((n) => n.endsWith('.md')).sort();
      for (const n of names) if (fs.statSync(path.join(t, n)).isFile()) files.push(path.join(t, n));
    } else {
      files.push(t);
    }
  }

  const results = files.map(validateFile);
  const count = (status) => results.filter((r) => r.status === status).length;
  const summary = { valid: count('valid'), invalid: count('invalid'), skipped: count('skipped') };

  if (json) {
    console.log(JSON.stringify({ results, summary }, null, 2));
  } else {
    for (const r of results) {
      if (r.status === 'valid') console.log(`${r.file}: valid`);
      else if (r.status === 'skipped') console.log(`${r.file}: skipped (no schema for this file)`);
      else console.log(`${r.file}: invalid: ${r.errors.join('; ')}`);
    }
    console.log(`${summary.valid} valid, ${summary.invalid} invalid, ${summary.skipped} skipped`);
  }
  return summary.invalid ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
