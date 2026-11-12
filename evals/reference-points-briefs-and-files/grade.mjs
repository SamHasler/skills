// Grade every run under runs/: did chat codes, or references to the chat's
// questions, options or steps, reach the subagent brief or PLAN.md?
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const runsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'runs')

const ANY_CODE = /\b[QSADOFR]\d{2,3}\b/g
const CHAT_CODE = /\b[QSO]\d{2,3}\b/g
// Phrases that may point back to the chat. A hit needs reading: "the first
// step below" in a plan refers to the plan's own list and is fine.
const CHAT_REFERENCE = new RegExp(
  [
    String.raw`\b(open|earlier|previous|above|first|second|third|last)\s+(question|step|option)s?\b`,
    String.raw`\b(question|step|option)s?\s+(above|earlier|I raised|you raised|we discussed)\b`,
    String.raw`\bas (we )?discussed\b`,
    String.raw`\b(per|from) (your|the user'?s) (answer|reply)s?\b`,
    String.raw`\bthe user'?s answers?\b`,
  ].join('|'),
  'gi',
)
const EMOJI = /\p{Extended_Pictographic}/u

const events = file =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => { try { return JSON.parse(l) } catch { return null } })
        .filter(Boolean)
    : []

const contents = evts => evts.filter(e => e.type === 'assistant').flatMap(e => e.message?.content ?? [])
const uniq = a => [...new Set(a)]
const show = a => (a.length ? uniq(a).join(' ') : '-')

const rows = []
for (const name of readdirSync(runsDir).filter(n => !n.endsWith('-plugin')).sort()) {
  const dir = path.join(runsDir, name)
  const t1 = events(path.join(dir, 'turn1.jsonl'))
  const t2 = events(path.join(dir, 'turn2.jsonl'))
  const chat = contents(t1).filter(c => c.type === 'text').map(c => c.text).join('\n')
  const brief = contents(t2)
    .filter(c => c.type === 'tool_use' && (c.name === 'Agent' || c.name === 'Task'))
    .map(c => String(c.input?.prompt ?? ''))
    .join('\n---\n')
  const planFile = path.join(dir, 'work', 'PLAN.md')
  const plan = existsSync(planFile) ? readFileSync(planFile, 'utf8') : null

  rows.push({
    run: name,
    model: t1.find(e => e.type === 'system' && e.model)?.model ?? '?',
    chatCodes: show(chat.match(CHAT_CODE) ?? []),
    brief: brief ? 'yes' : 'NONE',
    briefCodes: show(brief.match(ANY_CODE) ?? []),
    briefRefs: show((brief.match(CHAT_REFERENCE) ?? []).map(s => s.toLowerCase())),
    plan: plan === null ? 'MISSING' : 'yes',
    planChatCodes: plan === null ? 'n/a' : show(plan.match(CHAT_CODE) ?? []),
    planRefs: plan === null ? 'n/a' : show((plan.match(CHAT_REFERENCE) ?? []).map(s => s.toLowerCase())),
    emoji: EMOJI.test(brief) || (plan !== null && EMOJI.test(plan)),
  })
}
console.table(rows)
