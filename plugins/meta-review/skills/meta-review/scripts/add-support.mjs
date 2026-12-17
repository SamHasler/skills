#!/usr/bin/env node
// Record one support agent's tokens in a run's meta-review.md: a new row in the "Total spend, by model"
// table, a new `support[]` item in the front matter, and the subtotals and totals that depend on them.
// The main session runs it after a dispatch returns, for the agents whose total only it can see: the
// search, panel and recorder subagents. See ../run-files.md ("support[]") and ../panel.md.
//
//   node add-support.mjs <meta-review.md> --role <panel|recorder|search|...> --tokens <n|"not reported">
//     --model-name "Sonnet 5" [--model-id claude-sonnet-5] --tier <tier> [--agent "<label>"]
//
// `--tokens "not reported"` records the entry with no figure; the subtotal and total then read
// "<known sum> + not reported" and the front matter's `tokens.total` is null. `--model-id` is left out
// when the agent did not report one. `--agent` is the table's Agent cell; it defaults to the role, and
// a parenthetical in it is not part of the role. Prints one JSON line with the new totals.

import fs from 'node:fs';

import { cellsOfRow } from './table-cells.mjs';
import { readFrontMatter, replaceFrontMatter, splitFrontMatter } from './front-matter.mjs';

const TIERS = new Set(['frontier', 'strong', 'standard', 'light']);

function fail(message, code = 2) {
  console.error(`add-support: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const v = argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      args[a.slice(2)] = v;
    } else args._.push(a);
  }
  return args;
}

const fmt = (n) => n.toLocaleString('en-GB');

// A token cell as a count, null for "not reported", and an error for anything else, including `pending`.
function figure(text) {
  const t = text.replace(/\*/g, '').trim();
  if (/^not reported$/i.test(t)) return null;
  if (/^\d{1,3}(,\d{3})*$|^\d+$/.test(t)) return Number(t.replace(/,/g, ''));
  throw new Error(`cannot read "${text}" as a token figure`);
}

function sumText(xs) {
  const known = xs.filter((x) => x !== null).reduce((a, b) => a + b, 0);
  const unknown = xs.some((x) => x === null);
  return { known, unknown, text: unknown ? (known ? `${fmt(known)} + not reported` : 'not reported') : fmt(known) };
}

// The spend table's line range, as indexes into `lines`, and its header cells.
function findTable(lines) {
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].startsWith('|')) continue;
    const h = cellsOfRow(lines[i]);
    if (h[0] !== 'Role' || h[1] !== 'Agent') continue;
    let end = i + 2;
    while (end < lines.length && lines[end].startsWith('|')) end++;
    return { head: i, first: i + 2, end, header: h };
  }
  return null;
}

export function addSupport(text, entry) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const t = findTable(lines);
  if (!t) throw new Error('no "Total spend, by model" table (a header row starting Role | Agent)');
  const col = (name) => {
    const k = t.header.indexOf(name);
    if (k < 0) throw new Error(`the spend table has no ${name} column`);
    return k;
  };
  const modelCol = col('Model');
  const tokensCol = col('Tokens');
  const rows = [];
  for (let i = t.first; i < t.end; i++) rows.push({ line: i, cells: cellsOfRow(lines[i]) });
  const role = (r) => r.cells[0].replace(/\*/g, '').trim();
  const data = rows.filter((r) => ['Judge', 'Support', 'Synthesis'].includes(role(r)));
  if (!data.length) throw new Error('the spend table has no Judge, Support or Synthesis row');

  const modelCell = entry.modelId ? `${entry.modelName} (\`${entry.modelId}\`) [${entry.tier}]` : `${entry.modelName} (not reported) [${entry.tier}]`;
  const newCells = t.header.map(() => '');
  newCells[0] = 'Support';
  newCells[1] = entry.agent;
  if (t.header.length > 2) newCells[2] = '—';
  if (t.header.length > 3) newCells[3] = '—';
  newCells[modelCol] = modelCell;
  newCells[tokensCol] = entry.tokens === null ? 'not reported' : fmt(entry.tokens);
  const render = (cells) => `| ${cells.join(' | ')} |`;

  const lastOf = (name) => data.filter((r) => role(r) === name).at(-1);
  const after = lastOf('Support') ?? lastOf('Judge') ?? data[0];
  const newData = [];
  for (const r of data) {
    newData.push(r.cells);
    if (r === after) newData.push(newCells);
  }

  const out = [];
  const subtotal = (label, model, xs, bold) => {
    const s = sumText(xs);
    const cells = t.header.map(() => '');
    cells[0] = `**${label}**`;
    cells[modelCol] = model;
    cells[tokensCol] = bold ? `**${s.text}**` : s.text;
    return render(cells);
  };
  const models = [...new Set(newData.map((c) => c[modelCol]))];
  const summary = [
    ...models.map((m) => subtotal('Subtotal', m, newData.filter((c) => c[modelCol] === m).map((c) => figure(c[tokensCol])), false)),
    subtotal('Combined', '', newData.map((c) => figure(c[tokensCol])), true),
  ];
  const combined = sumText(newData.map((c) => figure(c[tokensCol])));

  out.push(...lines.slice(0, t.first), ...newData.map(render), ...summary, ...lines.slice(t.end));
  let result = out.join(eol);

  // Front matter: one more support item, and the sums that depend on it.
  const split = splitFrontMatter(result);
  let totals = { support: null, total: combined.unknown ? null : combined.known };
  if (split) {
    const fm = readFrontMatter(result);
    fm.support = [...(fm.support ?? []), { role: entry.role, model: entry.modelId ?? null, tokens: entry.tokens }];
    const support = fm.support.map((s) => s.tokens);
    fm.tokens ??= {};
    fm.tokens.support = support.some((x) => x === null) ? null : support.reduce((a, b) => a + b, 0);
    const parts = [fm.tokens.judges, fm.tokens.synthesis ?? fm.synthesis?.tokens, fm.tokens.support];
    fm.tokens.total = parts.every(Number.isInteger) ? parts.reduce((a, b) => a + b, 0) : null;
    totals = { support: fm.tokens.support, total: fm.tokens.total };
    result = replaceFrontMatter(result, fm);
  }
  return { text: result, totals };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const [file] = args._;
  if (!file) fail('usage: add-support.mjs <meta-review.md> --role <role> --tokens <n|"not reported"> --model-name <name> --tier <tier> [--model-id <id>] [--agent <label>]');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(args.role ?? '')) fail('--role must be kebab-case');
  if (!TIERS.has(args.tier)) fail('--tier must be frontier, strong, standard or light');
  if (!args['model-name']) fail('--model-name is required');
  const raw = args.tokens ?? fail('--tokens is required');
  let tokens;
  if (/^not reported$/i.test(raw)) tokens = null;
  else if (/^\d+$/.test(raw)) tokens = Number(raw);
  else fail('--tokens must be a whole number or "not reported"');
  if (!fs.existsSync(file)) fail(`${file} does not exist`);
  try {
    const { text, totals } = addSupport(fs.readFileSync(file, 'utf8'), {
      role: args.role,
      agent: args.agent ?? args.role,
      tokens,
      modelName: args['model-name'],
      modelId: args['model-id'] ?? null,
      tier: args.tier,
    });
    fs.writeFileSync(file, text);
    console.log(JSON.stringify({ file, role: args.role, tokens, ...totals }));
  } catch (e) {
    fail(e.message, 1);
  }
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
