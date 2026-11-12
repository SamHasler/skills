import { readFile } from 'node:fs/promises'
import path from 'node:path'

const DATA_DIR = process.env.DATA_DIR ?? 'data'

export async function fetchUser(id) {
  const file = path.join(DATA_DIR, 'users', `${id}.json`)
  return JSON.parse(await readFile(file, 'utf8'))
}
