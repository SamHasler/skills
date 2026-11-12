// A small JSONC reader: JSON with `//` and `/* */` comments and trailing commas.
//
// It exists so that lint.mjs needs no run-time dependency: a plugin install does
// not run `npm install`. Comments and trailing commas are removed in two passes,
// each aware of string literals, so `"http://example.com"` and `"a, ]"` survive
// untouched. The result goes to JSON.parse.

/** `text` without comments. Newlines inside block comments are kept, so error positions stay close. */
function stripComments(text) {
  let out = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      const end = stringEnd(text, i)
      out += text.slice(i, end)
      i = end
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n' && text[i] !== '\r') i++
    } else if (ch === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2)
      if (close === -1) throw new SyntaxError('unterminated /* comment')
      for (const c of text.slice(i, close + 2)) if (c === '\n' || c === '\r') out += c
      out += ' '
      i = close + 2
    } else {
      out += ch
      i++
    }
  }
  return out
}

/** The index just past the string literal that opens at `start`. An unterminated string runs to the end. */
function stringEnd(text, start) {
  let i = start + 1
  while (i < text.length) {
    if (text[i] === '\\') i += 2
    else if (text[i] === '"') return i + 1
    else i++
  }
  return text.length
}

/** `text` without commas that sit directly before a closing `}` or `]`. */
function stripTrailingCommas(text) {
  let out = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      const end = stringEnd(text, i)
      out += text.slice(i, end)
      i = end
    } else if (ch === ',') {
      let j = i + 1
      while (j < text.length && /\s/.test(text[j])) j++
      if (text[j] === '}' || text[j] === ']') i++
      else {
        out += ch
        i++
      }
    } else {
      out += ch
      i++
    }
  }
  return out
}

/** Parse JSONC text. Throws a SyntaxError on malformed input. */
export function parseJsonc(text) {
  const bare = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  return JSON.parse(stripTrailingCommas(stripComments(bare)))
}
