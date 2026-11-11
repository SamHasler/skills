#!/usr/bin/env node
// After a judge returns: did it stay inside what it was given? See ../panel.md, step 4.
//
//   node check-judge-transcript.mjs --transcript <agent .jsonl> --run-folder <dir> --own <J file>
//                                   --allow <folder> [--allow <folder> ...] [--repo <worktree>]
//
// Prints JSON listing breaches (a skill, command or agent invoked; a read inside a skill folder not
// in --allow; a read of another judge's file in the run folder), side effects (a call to an MCP tool
// or another tool the meta-review-judge definition blocks, such as a background-task chip) and failed
// reads (a file the judge tried to read that did not exist) and failed writes (a Write or Edit call
// whose result is an error, such as a refused write to the run folder). A breach means the judge is
// re-run. A side effect does not change the review, so it is reported, not re-run; but it should be
// impossible, so it means the agent definition did not take effect. Failed reads and failed writes
// are reported, not breaches.
//
// A path counts as a skill folder when it sits under any skills, commands or plugin-cache directory.
// --repo names the worktree under review: reads inside it are never breaches, so a repository that
// itself holds skills can be reviewed.

import fs from 'node:fs';
import path from 'node:path';

const opts = { allow: [] };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) {
  const k = argv[i].replace(/^--/, '');
  if (k === 'allow') opts.allow.push(argv[i + 1]);
  else opts[k] = argv[i + 1];
}
if (!opts.transcript || !opts['run-folder'] || !opts.own) {
  console.error('usage: check-judge-transcript.mjs --transcript <jsonl> --run-folder <dir> --own <J file> --allow <folder> ... [--repo <worktree>]');
  process.exit(2);
}

const norm = (p) => p.replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/').toLowerCase();
const allow = opts.allow.map((a) => norm(path.resolve(a)) + '/');
const runFolder = norm(path.resolve(opts['run-folder'])) + '/';
const own = norm(path.resolve(opts.own));
const repo = opts.repo ? norm(path.resolve(opts.repo)) + '/' : null;
const SKILL_ROOTS = [/\/skills\//, /\/commands\//, /\/plugins\/cache\//, /\/\.claude\/plugins\//];
const FORBIDDEN_TOOLS = new Set(['Skill', 'Agent', 'Task', 'SlashCommand']);
// Kept in step with meta-review-judge.md's disallowedTools, which also blocks every mcp__ tool.
const SIDE_EFFECT_TOOLS = new Set(['Artifact', 'SendMessage', 'EnterWorktree', 'ExitWorktree', 'Monitor', 'TaskStop']);
const DEFINITION_NOT_APPLIED = 'the agent definition did not take effect: this tool is blocked for meta-review-judge';

// Paths a tool call touches: Read/Grep/Glob inputs, and absolute paths inside shell commands.
function pathsOf(name, input) {
  const out = [];
  for (const k of ['file_path', 'path', 'notebook_path']) if (typeof input?.[k] === 'string') out.push(input[k]);
  if ((name === 'Bash' || name === 'PowerShell') && typeof input?.command === 'string') {
    for (const m of input.command.matchAll(/(?:[A-Za-z]:[\\/]|\/[a-z]\/|~\/|\$HOME\/|\$Env:\w+\\)[^\s'"`|;&<>)]+/g)) out.push(m[0]);
  }
  return out.map((p) => norm(p.replace(/^~\/|^\$HOME\//, `${process.env.HOME ?? ''}/`)));
}

const breaches = [];
const sideEffects = [];
const failedReads = [];
const failedWrites = [];
const pending = new Map();
for (const line of fs.readFileSync(opts.transcript, 'utf8').split(/\r?\n/)) {
  if (!line.trim()) continue;
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  const content = entry?.message?.content;
  if (!Array.isArray(content)) continue;
  for (const block of content) {
    if (block.type === 'tool_use') {
      pending.set(block.id, block);
      if (FORBIDDEN_TOOLS.has(block.name)) {
        breaches.push({ kind: 'invoked', tool: block.name, detail: JSON.stringify(block.input).slice(0, 200) });
        continue;
      }
      if (block.name.startsWith('mcp__') || SIDE_EFFECT_TOOLS.has(block.name)) {
        sideEffects.push({ tool: block.name, detail: JSON.stringify(block.input).slice(0, 200), note: DEFINITION_NOT_APPLIED });
        continue;
      }
      if (block.name === 'Write' || block.name === 'Edit') continue;
      for (const p of pathsOf(block.name, block.input)) {
        if (p.startsWith(runFolder) && /\/j\d+-[^/]*\.md$/.test(p) && p !== own) {
          breaches.push({ kind: 'read another judge', tool: block.name, path: p });
        } else if (SKILL_ROOTS.some((r) => r.test(p)) && !allow.some((a) => p.startsWith(a)) && !(repo && p.startsWith(repo))) {
          breaches.push({ kind: 'read outside its folders', tool: block.name, path: p });
        }
      }
    } else if (block.type === 'tool_result') {
      const text = typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? '');
      const call = pending.get(block.tool_use_id);
      if ((call?.name === 'Write' || call?.name === 'Edit') && block.is_error) {
        failedWrites.push({ tool: call.name, path: call.input?.file_path ?? null, message: text.slice(0, 160) });
        continue;
      }
      if (/does not exist|no such file|cannot find (?:the )?path|not found/i.test(text) && (block.is_error || text.length < 400)) {
        failedReads.push({ tool: call?.name, paths: call ? pathsOf(call.name, call.input) : [], message: text.slice(0, 160) });
      }
    }
  }
}
console.log(JSON.stringify({ transcript: opts.transcript, breaches, sideEffects, failedReads, failedWrites }, null, 2));
process.exit(breaches.length ? 1 : 0);
