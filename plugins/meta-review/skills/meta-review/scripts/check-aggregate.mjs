#!/usr/bin/env node
// Checks that each aggregate can be read without meta-review.md: its front matter validates against
// ../schemas/aggregate.schema.json, every comment has a well-formed location line, and the front
// matter's counts match the comment sections. See ../run-files.md, section
// `aggregate-by-<grouping>.md`.
//
//   node check-aggregate.mjs [--json] <run folder or aggregate file> [<run folder or aggregate file> ...]
//
// A run folder stands for every aggregate-by-*.md directly inside it. An aggregate with no front matter
// was written before aggregates had any, or write-front-matter.mjs has not run on it: it is skipped and
// reported as such, so the check can run over old run folders.
//
// Prints one line per aggregate, or with --json an object with `results` and `summary`. Each error
// names the comment and the rule it breaks. Exit 0 when no aggregate is invalid, 1 when any is, 2 on a
// usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGGREGATE_FILE, countComments, readComments } from './aggregate-comments.mjs';
import { bodyOf, readFrontMatter } from './front-matter.mjs';
import { validatorFor } from './validate-front-matter.mjs';

const SECTION = 'run-files.md, section `aggregate-by-<grouping>.md`';
const SKIPPED = 'no front matter: written before aggregates had front matter, or write-front-matter.mjs has not run on it';

// The count paths of the `comments` object, and their values.
function countPaths(comments) {
  const out = [['total', comments.total]];
  for (const [k, v] of Object.entries(comments.by_priority ?? {})) out.push([`by_priority.${k}`, v]);
  for (const k of ['recommended', 'passed', 'passed_in_earlier_round']) out.push([k, comments[k]]);
  return out;
}

// The C numbers behind one count of the body.
function countedBy(comments, key) {
  if (key === 'total') return comments;
  if (key.startsWith('by_priority.')) return comments.filter((c) => c.location?.count === key.slice(12));
  if (key === 'recommended') return comments.filter((c) => c.marker === 'recommended');
  if (key === 'passed') return comments.filter((c) => c.marker === 'passed');
  return comments.filter((c) => c.marker === 'passed' && c.passedInRound !== null);
}

// The result for one aggregate: { file, status: 'valid' | 'invalid' | 'skipped', errors, note }.
export function checkAggregate(file) {
  const invalid = (errors) => ({ file, status: 'invalid', errors });
  let text;
  let data;
  try {
    text = fs.readFileSync(file, 'utf8');
    data = readFrontMatter(text);
  } catch (e) {
    return invalid([`front matter cannot be read: ${e.message} (rule: front matter form; see run-files.md, section "Rules for every block")`]);
  }
  if (data === null) return { file, status: 'skipped', errors: [], note: SKIPPED };
  if (data.schema !== 'aggregate/1') return invalid([`front matter schema is ${JSON.stringify(data.schema)}, not "aggregate/1" (rule: schema; see ${SECTION})`]);

  const errors = validatorFor('aggregate/1')(data).map((e) => `front matter ${e} (rule: aggregate.schema.json; see ${SECTION})`);
  const comments = readComments(bodyOf(text));
  for (const c of comments) {
    if (!c.marker) errors.push(`${c.c}: the heading has neither 🙋‍♂️ nor 🙈 (rule: comment heading marker; see ${SECTION})`);
    if (c.problem) errors.push(`${c.c}: ${c.problem} (rule: location line; see ${SECTION})`);
  }
  if (data.comments && typeof data.comments === 'object') {
    const counted = countComments(comments);
    const stated = new Map(countPaths(data.comments));
    for (const [key, value] of countPaths(counted)) {
      if (stated.get(key) === value) continue;
      const ids = countedBy(comments, key).map((c) => c.c);
      const body = value === null ? 'the comment sections cannot be counted exactly' : `the comment sections count ${value}${ids.length ? ` (${ids.join(', ')})` : ''}`;
      errors.push(`comments.${key} is ${JSON.stringify(stated.get(key) ?? null)} but ${body} (rule: counts match the comments; see ${SECTION})`);
    }
  }
  return { file, status: errors.length ? 'invalid' : 'valid', errors };
}

function main(argv) {
  const json = argv.includes('--json');
  const targets = argv.filter((a) => a !== '--json');
  const usage = (message) => {
    if (message) console.error(message);
    console.error('usage: check-aggregate.mjs [--json] <run folder or aggregate file> [<run folder or aggregate file> ...]');
    return 2;
  };
  if (!targets.length) return usage();
  const bad = targets.find((t) => t.startsWith('-'));
  if (bad) return usage(`unknown option ${bad}`);
  const files = [];
  for (const t of targets) {
    if (!fs.existsSync(t)) return usage(`${t}: no such file or folder`);
    if (fs.statSync(t).isDirectory()) files.push(...fs.readdirSync(t).filter((n) => AGGREGATE_FILE.test(n)).sort().map((n) => path.join(t, n)));
    else files.push(t);
  }
  const results = files.map(checkAggregate);
  const count = (status) => results.filter((r) => r.status === status).length;
  const summary = { valid: count('valid'), invalid: count('invalid'), skipped: count('skipped') };
  if (json) console.log(JSON.stringify({ results, summary }, null, 2));
  else {
    for (const r of results) {
      if (r.status === 'valid') console.log(`${r.file}: valid`);
      else if (r.status === 'skipped') console.log(`${r.file}: skipped (${r.note})`);
      else console.log(`${r.file}: invalid:\n  ${r.errors.join('\n  ')}`);
    }
    console.log(`${summary.valid} valid, ${summary.invalid} invalid, ${summary.skipped} skipped`);
  }
  return summary.invalid ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
