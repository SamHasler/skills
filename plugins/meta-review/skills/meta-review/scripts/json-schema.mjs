// A small JSON Schema validator for the meta-review front matter schemas, so the scripts and tests need
// no dependency. It covers the keywords those schemas use and throws on any other, so a schema that
// starts using a new keyword cannot pass unchecked: type, const, enum, pattern, minimum, required,
// properties, additionalProperties, items, anyOf, $ref (local, or to a sibling file), and the
// annotations $schema, $id, $defs, title and description.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const KNOWN = new Set([
  'type', 'const', 'enum', 'pattern', 'minimum', 'required', 'properties', 'additionalProperties', 'items', 'anyOf', '$ref',
  '$schema', '$id', '$defs', 'title', 'description',
])

const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v)
const isType = (v, t) => typeOf(v) === t || (t === 'number' && typeof v === 'number')

export function loadValidator(schemaFile) {
  const cache = new Map()
  const load = file => {
    if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(file, 'utf8')))
    return cache.get(file)
  }
  const resolve = (ref, file) => {
    const [target, pointer = ''] = ref.split('#')
    const f = target ? join(dirname(file), target) : file
    let node = load(f)
    for (const part of pointer.split('/').filter(Boolean)) node = node[part]
    if (node === undefined) throw new Error(`unresolved $ref ${ref} in ${file}`)
    return { node, file: f }
  }

  function check(value, schema, file, at, errors) {
    for (const k of Object.keys(schema)) if (!KNOWN.has(k)) throw new Error(`unsupported keyword ${k} in ${file}`)
    if (schema.$ref) {
      const r = resolve(schema.$ref, file)
      check(value, r.node, r.file, at, errors)
    }
    if (schema.type) {
      const types = [].concat(schema.type)
      if (!types.some(t => isType(value, t))) {
        errors.push(`${at}: expected ${types.join(' or ')}, got ${typeOf(value)}`)
        return
      }
    }
    if ('const' in schema && value !== schema.const) errors.push(`${at}: expected ${JSON.stringify(schema.const)}`)
    if (schema.enum && !schema.enum.includes(value)) errors.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`)
    if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push(`${at}: ${JSON.stringify(value)} does not match ${schema.pattern}`)
    }
    if ('minimum' in schema && typeof value === 'number' && value < schema.minimum) errors.push(`${at}: below ${schema.minimum}`)
    if (schema.anyOf) {
      const ok = schema.anyOf.some(s => {
        const e = []
        check(value, s, file, at, e)
        return !e.length
      })
      if (!ok) errors.push(`${at}: matches none of anyOf`)
    }
    if (typeOf(value) === 'object') {
      for (const r of schema.required ?? []) if (!(r in value)) errors.push(`${at}: missing ${r}`)
      for (const [k, v] of Object.entries(value)) {
        if (schema.properties?.[k]) check(v, schema.properties[k], file, `${at}.${k}`, errors)
        else if (schema.additionalProperties === false) errors.push(`${at}: unexpected ${k}`)
      }
    }
    if (Array.isArray(value) && schema.items) value.forEach((v, i) => check(v, schema.items, file, `${at}[${i}]`, errors))
  }

  return value => {
    const errors = []
    check(value, load(schemaFile), schemaFile, '$', errors)
    return errors
  }
}
