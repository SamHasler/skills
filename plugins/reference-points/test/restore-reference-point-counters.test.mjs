import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { OPEN_ROWS_LIMIT, formatCounts, formatOpenRows, highestIssuedCodes, lastOpenRows } from '../hooks/restore-reference-point-counters.mjs'

const fixture = await readFile(new URL('./fixtures/transcript.jsonl', import.meta.url), 'utf8')

test('takes the highest code per kind from assistant text lines carrying that kind’s emoji', () => {
  assert.deepEqual(highestIssuedCodes(fixture), { Q: 14, S: 2, D: 2, O: 7, F: 10, R: 1 })
})

test('ignores user and attachment content, tool calls and emoji-less prose', () => {
  const counts = highestIssuedCodes(fixture)
  assert.notEqual(counts.Q, 99, 'user content counted')
  assert.notEqual(counts.Q, 77, 'tool call counted')
  assert.notEqual(counts.F, 88, 'attachment counted')
})

test('counts option codes, which never restart', () => {
  const lines = [
    JSON.stringify({ type: 'assistant', message: { content: '\u{1F52E} O40 — an option\n\u{1F52E} O41 ➡️ the recommended one' } }),
    JSON.stringify({ type: 'assistant', message: { content: '\u{1F52E} O03 — an option quoted from earlier' } }),
  ].join('\n')
  assert.equal(highestIssuedCodes(lines).O, 41)
})

test('reads codes from tally lines, not only from headings', () => {
  const line = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: '- ❓ 3 Open: Q05, Q09, Q21' }] } })
  assert.equal(highestIssuedCodes(line).Q, 21)
})

test('accepts CRLF transcripts and string content', () => {
  const lines = [
    JSON.stringify({ type: 'assistant', message: { content: '\u{1F3C3} A04 — an action' } }),
    JSON.stringify({ type: 'assistant', message: { content: '\u{1F3C3} A02 — another' } }),
  ].join('\r\n')
  assert.deepEqual(highestIssuedCodes(lines), { A: 4 })
})

test('returns no counts for an empty transcript', () => {
  assert.deepEqual(highestIssuedCodes(''), {})
  assert.equal(formatCounts({}), '')
})

test('formats counts with a leading zero, in code-table order', () => {
  const text = formatCounts({ R: 3, O: 41, Q: 14, S: 6 })
  assert.match(text, /: Q14 S06 O41 R03\./)
  assert.match(text, /never reissue/)
})

test('takes the open rows of the last status update, dropping closed rows', () => {
  const update = text => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } })
  const lines = [
    update('- \u{1F463} 2 Todo: S01, S02'),
    update('Steps folded into prose: S03, S04\n\n- ⚠️ Mitigated: R02\n- ⚠️ Unmitigated: R01\n- ❓ 1 Shut: Q04\n- ❓ 2 Open: Q05, Q06\n- \u{1F463} 1 Done: S01\n- \u{1F463} 1 Todo: S02\n- \u{1F3C3} 1 Todo: A01'),
    update('A progress note with no status update'),
  ].join('\n')
  assert.deepEqual(lastOpenRows(lines), [
    '- ⚠️ Unmitigated: R01',
    '- ❓ 2 Open: Q05, Q06',
    '- \u{1F463} 1 Todo: S02',
    '- \u{1F3C3} 1 Todo: A01',
  ])
})

test('tells apart no status update and one that listed nothing open', () => {
  assert.equal(lastOpenRows(''), null)
  assert.match(formatOpenRows(null), /No status update was found/)
  const closed = JSON.stringify({ type: 'assistant', message: { content: '- ❓ 1 Shut: Q04' } })
  assert.deepEqual(lastOpenRows(closed), [])
  assert.match(formatOpenRows([]), /listed nothing open/)
})

test('cuts long open rows short at a code boundary', () => {
  const codes = Array.from({ length: 200 }, (_, i) => `Q${i + 1}`).join(', ')
  const text = formatOpenRows([`- ❓ 200 Open: ${codes}`])
  assert.ok(text.endsWith(', … (cut short)'))
  assert.ok(text.length < OPEN_ROWS_LIMIT + 100)
})

test('cuts a long row with no comma short at a space', () => {
  const text = formatOpenRows([`- \u{1F463} Todo: ${'word '.repeat(100)}`])
  assert.ok(text.includes('word, … (cut short)'))
  assert.ok(text.length < OPEN_ROWS_LIMIT + 250)
})

test('says when an open row lists items without a code', () => {
  assert.match(formatOpenRows(['- \u{1F463} Todo: confirm CI passes, then merge']), /without a code/)
  assert.doesNotMatch(formatOpenRows(['- \u{1F463} 1 Todo: S05', '- ⚠️ Unmitigated: R01']), /without a code/)
})