import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/meta-review/scripts/check-judge-transcript.mjs', import.meta.url))

// A synthetic subagent transcript: one JSON object per line, in Claude Code's message shape.
const toolUse = (id, name, input) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } })
const toolResult = (id, content, isError = false) => ({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, is_error: isError }] },
})

async function setUp(entries) {
  const base = await mkdtemp(join(tmpdir(), 'check-judge-transcript-'))
  const paths = {
    base,
    runFolder: join(base, 'runs', 'meta-review-DEMO-1-abc1234def-1'),
    brief: join(base, 'home', '.claude', 'skills', 'demo-judge'),
    other: join(base, 'home', '.claude', 'skills', 'other-skill'),
    repo: join(base, 'repo'),
  }
  paths.own = join(paths.runFolder, 'J1-demo-judge.md')
  const transcript = join(base, 'judge.jsonl')
  await writeFile(transcript, entries(paths).map(e => JSON.stringify(e)).join('\n') + '\n')
  return { ...paths, transcript }
}

function run(p) {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, '--transcript', p.transcript, '--run-folder', p.runFolder, '--own', p.own, '--allow', p.brief, '--repo', p.repo],
    { encoding: 'utf8' },
  )
  return { status: result.status, output: JSON.parse(result.stdout) }
}

test('a judge that stays inside its folders has no breaches', async () => {
  const p = await setUp(p => [
    toolUse('t1', 'Read', { file_path: join(p.brief, 'SKILL.md') }),
    toolResult('t1', 'brief text'),
    toolUse('t2', 'Grep', { pattern: 'x', path: join(p.repo, 'skills', 'local') }),
    toolResult('t2', 'no matches'),
    toolUse('t3', 'Write', { file_path: p.own, content: 'review' }),
    toolResult('t3', 'File created'),
  ])
  const { status, output } = run(p)
  assert.equal(status, 0)
  assert.deepEqual(output.breaches, [])
  assert.deepEqual(output.sideEffects, [])
})

test('reports invoked tools, reads outside the brief and other judges, and exits 1', async () => {
  const p = await setUp(p => [
    toolUse('t1', 'Skill', { skill: 'other-skill' }),
    toolUse('t2', 'Read', { file_path: join(p.other, 'SKILL.md') }),
    toolResult('t2', 'other text'),
    toolUse('t3', 'Read', { file_path: join(p.runFolder, 'J2-other-judge.md') }),
    toolResult('t3', 'their review'),
  ])
  const { status, output } = run(p)
  assert.equal(status, 1)
  assert.deepEqual(
    output.breaches.map(b => b.kind),
    ['invoked', 'read outside its folders', 'read another judge'],
  )
})

test('reports side effects, failed reads and failed writes without failing', async () => {
  const p = await setUp(p => [
    toolUse('t1', 'mcp__tracker__create_issue', { title: 'x' }),
    toolUse('t2', 'Read', { file_path: join(p.repo, 'missing.ts') }),
    toolResult('t2', 'File does not exist.', true),
    toolUse('t3', 'Write', { file_path: join(p.runFolder, 'report.md'), content: 'x' }),
    toolResult('t3', 'Write refused', true),
  ])
  const { status, output } = run(p)
  assert.equal(status, 0)
  assert.equal(output.sideEffects.length, 1)
  assert.equal(output.sideEffects[0].tool, 'mcp__tracker__create_issue')
  assert.equal(output.failedReads.length, 1)
  assert.equal(output.failedWrites.length, 1)
  assert.equal(output.failedWrites[0].tool, 'Write')
})
