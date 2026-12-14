// YAML front matter for meta-review run files: split it from the body, parse it, and write it. See
// ../run-files.md for the fields.
//
// The parser reads the subset of YAML that run-files.md allows, which is what toYaml writes: block
// mappings and block sequences indented by two spaces, sequences of mappings, `[]` and `{}`, flow
// sequences of scalars, full-line comments, and scalars that are double- or single-quoted strings,
// integers, booleans or null. A plain scalar that is none of those is read as a string. Anything else
// throws, so a malformed block is reported rather than half-read.

const OPEN = /^﻿?---\r?\n/;

// The front matter block and the body after it, or null when the text has no front matter.
export function splitFrontMatter(text) {
  if (!OPEN.test(text)) return null;
  const start = text.match(OPEN)[0].length;
  const close = /^---[ \t]*(?:\r?\n|$)/m;
  const rest = text.slice(start);
  const m = rest.match(close);
  if (!m) return null;
  return { yaml: rest.slice(0, m.index), body: rest.slice(m.index + m[0].length) };
}

export const hasFrontMatter = (text) => splitFrontMatter(text) !== null;

// The parsed front matter, or null when there is none. Throws on a block it cannot read.
export function readFrontMatter(text) {
  const split = splitFrontMatter(text);
  return split ? parseYaml(split.yaml) : null;
}

// The front matter, or null when there is none or it cannot be read; for callers that fall back to
// the body either way.
export function tryFrontMatter(text) {
  try {
    return readFrontMatter(text);
  } catch {
    return null;
  }
}

// The body without its front matter.
export const bodyOf = (text) => splitFrontMatter(text)?.body ?? text;

function scalar(raw, where) {
  const s = raw.trim();
  if (s.startsWith('"')) {
    if (!/^"(?:[^"\\]|\\.)*"$/.test(s)) throw new Error(`${where}: unterminated double-quoted string`);
    return JSON.parse(s);
  }
  if (s.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(s)) throw new Error(`${where}: unterminated single-quoted string`);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  const plain = s.replace(/\s+#.*$/, '');
  if (plain === '' || plain === '~' || /^(null|Null|NULL)$/.test(plain)) return null;
  if (/^(true|True|TRUE)$/.test(plain)) return true;
  if (/^(false|False|FALSE)$/.test(plain)) return false;
  if (/^[-+]?\d+$/.test(plain)) return Number(plain);
  if (plain === '[]') return [];
  if (plain === '{}') return {};
  if (plain.startsWith('[')) {
    if (!plain.endsWith(']')) throw new Error(`${where}: unterminated flow sequence`);
    return splitFlow(plain.slice(1, -1), where).map((x) => scalar(x, where));
  }
  if (plain.startsWith('{')) throw new Error(`${where}: flow mappings are not supported; use a block mapping`);
  if (/^[&*!|>%@`]/.test(plain)) throw new Error(`${where}: unsupported YAML syntax "${plain}"`);
  return plain;
}

function splitFlow(s, where) {
  const out = [];
  let cur = '';
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      cur += ch;
      if (q === '"' && ch === '\\') cur += s[++i] ?? '';
      else if (ch === q) q = null;
    } else if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else if (ch === '[' || ch === '{') throw new Error(`${where}: nested flow collections are not supported`);
    else cur += ch;
  }
  if (q) throw new Error(`${where}: unterminated string in flow sequence`);
  if (cur.trim() !== '' || out.length) out.push(cur);
  return out.map((x) => x.trim()).filter((x, i, a) => !(x === '' && i === a.length - 1));
}

// Splits `key: value` outside quotes. Returns null when the line is not a mapping entry.
function keyValue(text) {
  const m = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:(?:\s+(.*)|\s*)$/);
  return m ? { key: m[1], value: m[2] ?? '' } : null;
}

export function parseYaml(yaml) {
  const lines = [];
  yaml.split(/\r?\n/).forEach((text, i) => {
    if (/^\s*(#.*)?$/.test(text)) return;
    if (/\t/.test(text.match(/^\s*/)[0])) throw new Error(`line ${i + 1}: tab in indentation`);
    const indent = text.match(/^ */)[0].length;
    lines.push({ n: i + 1, indent, text: text.slice(indent) });
  });
  let pos = 0;

  function block(indent) {
    const first = lines[pos];
    if (!first || first.indent < indent) return null;
    return first.text.startsWith('- ') || first.text === '-' ? sequence(first.indent) : mapping(first.indent);
  }

  function mapping(indent, seed = {}) {
    const out = seed;
    while (pos < lines.length && lines[pos].indent === indent && !lines[pos].text.startsWith('-')) {
      const line = lines[pos];
      const kv = keyValue(line.text);
      if (!kv) throw new Error(`line ${line.n}: expected "key: value"`);
      if (Object.hasOwn(out, kv.key)) throw new Error(`line ${line.n}: duplicate key "${kv.key}"`);
      pos++;
      if (kv.value.trim() === '' || /^#/.test(kv.value.trim())) {
        const next = lines[pos];
        if (next && next.indent > indent) out[kv.key] = block(next.indent);
        else if (next && next.indent === indent && next.text.startsWith('- ')) out[kv.key] = sequence(indent);
        else out[kv.key] = null;
      } else out[kv.key] = scalar(kv.value, `line ${line.n}`);
    }
    if (pos < lines.length && lines[pos].indent > indent) throw new Error(`line ${lines[pos].n}: unexpected indentation`);
    return out;
  }

  function sequence(indent) {
    const out = [];
    while (pos < lines.length && lines[pos].indent === indent && (lines[pos].text.startsWith('- ') || lines[pos].text === '-')) {
      const line = lines[pos];
      const rest = line.text.slice(1).replace(/^ +/, '');
      const inner = indent + (line.text.length - line.text.slice(1).replace(/^ +/, '').length);
      if (rest === '') {
        pos++;
        const next = lines[pos];
        out.push(next && next.indent > indent ? block(next.indent) : null);
        continue;
      }
      const kv = keyValue(rest);
      if (kv) {
        // A mapping that starts on the dash line: re-read the rest of the line at its own indent.
        lines[pos] = { n: line.n, indent: inner, text: rest };
        out.push(mapping(inner));
      } else {
        pos++;
        out.push(scalar(rest, `line ${line.n}`));
      }
    }
    return out;
  }

  if (!lines.length) return {};
  if (lines[0].indent !== 0) throw new Error(`line ${lines[0].n}: the block must start at column 0`);
  const out = mapping(0);
  if (pos < lines.length) throw new Error(`line ${lines[pos].n}: could not read`);
  return out;
}

// Writes a value in the form parseYaml reads: every string double-quoted, nested mappings and
// sequences in block style.
export function toYaml(value, indent = 0) {
  const pad = ' '.repeat(indent);
  const lines = [];
  for (const [k, v] of Object.entries(value)) lines.push(...entry(`${pad}${k}:`, v, indent));
  return lines.join('\n') + (indent === 0 ? '\n' : '');
}

function inline(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) throw new Error(`front matter holds integers only, not ${v}`);
    return String(v);
  }
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v) && !v.length) return '[]';
  if (!Array.isArray(v) && typeof v === 'object' && !Object.keys(v).length) return '{}';
  return null;
}

function entry(head, v, indent) {
  const one = inline(v);
  if (one !== null) return [`${head} ${one}`];
  const pad = ' '.repeat(indent);
  if (Array.isArray(v)) {
    const out = [head];
    for (const item of v) {
      const simple = inline(item);
      if (simple !== null) {
        out.push(`${pad}  - ${simple}`);
        continue;
      }
      if (Array.isArray(item)) throw new Error('front matter does not nest a sequence directly in a sequence');
      const inner = toYaml(item, indent + 4).split('\n');
      out.push(`${pad}  - ${inner[0].trimStart()}`, ...inner.slice(1));
    }
    return out;
  }
  return [head, toYaml(v, indent + 2)];
}

// The text with a front matter block added above the body.
export const withFrontMatter = (data, body) => `---\n${toYaml(data)}---\n\n${body.replace(/^﻿/, '')}`;

// The text with its front matter replaced, keeping the body as it is.
export function replaceFrontMatter(text, data) {
  const split = splitFrontMatter(text);
  return withFrontMatter(data, split ? split.body.replace(/^\r?\n/, '') : text);
}

// Every leaf path whose value is null: `run.ticket`, `judges[].tokens`.
export function nullPaths(value, prefix = '') {
  if (value === null || value === undefined) return [prefix];
  if (Array.isArray(value)) return value.flatMap((v) => (v !== null && typeof v === 'object' ? nullPaths(v, `${prefix}[]`) : v === null ? [`${prefix}[]`] : []));
  if (typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => nullPaths(v, prefix ? `${prefix}.${k}` : k));
  return [];
}
