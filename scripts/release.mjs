#!/usr/bin/env node
// Finishes a release once the release commit is on main: tags each plugin whose version
// has no tag yet, pushes main and the tags on HEAD, and creates a GitHub release for each
// of those tags that has none. Running it again creates only what is missing.

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// The notes for one version: the lines under its "## <version>" heading, up to the next
// "## " heading. Returns null when the changelog has no such heading.
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/)
  const start = lines.indexOf(`## ${version}`)
  if (start === -1) return null
  let end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  if (end === -1) end = lines.length
  return `${lines.slice(start + 1, end).join('\n').trim()}\n`
}

// Splits a Changesets tag such as `reference-points@0.3.0` at its last `@`.
export function parseTag(tag) {
  const at = tag.lastIndexOf('@')
  if (at <= 0) return null
  return { plugin: tag.slice(0, at), version: tag.slice(at + 1) }
}

function run(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
}

export function release(repo) {
  const branch = run('git', ['branch', '--show-current'], repo)
  if (branch !== 'main') throw new Error(`Run the release on main, not ${branch || 'a detached HEAD'}.`)
  if (run('git', ['status', '--porcelain'], repo)) throw new Error('Commit or discard local changes first.')

  run('node', [join(repo, 'node_modules', '@changesets', 'cli', 'bin.js'), 'tag'], repo)

  const tags = run('git', ['tag', '--points-at', 'HEAD'], repo)
    .split('\n')
    .map(tag => ({ tag, ...parseTag(tag) }))
    .filter(({ plugin }) => plugin && existsSync(join(repo, 'plugins', plugin, 'CHANGELOG.md')))

  run('git', ['push', 'origin', 'main'], repo)
  if (tags.length === 0) {
    console.log('No plugin tags on HEAD, so there is nothing to release.')
    return
  }
  run('git', ['push', 'origin', ...tags.map(({ tag }) => `refs/tags/${tag}`)], repo)

  const notesDir = mkdtempSync(join(tmpdir(), 'release-notes-'))
  try {
    for (const { tag, plugin, version } of tags) {
      if (spawnSync('gh', ['release', 'view', tag], { cwd: repo, stdio: 'ignore' }).status === 0) {
        console.log(`${tag}: release already exists`)
        continue
      }
      const notes = changelogSection(readFileSync(join(repo, 'plugins', plugin, 'CHANGELOG.md'), 'utf8'), version)
      if (notes === null) throw new Error(`${tag}: plugins/${plugin}/CHANGELOG.md has no "## ${version}" section.`)
      const notesFile = join(notesDir, `${plugin}.md`)
      writeFileSync(notesFile, notes)
      console.log(run('gh', ['release', 'create', tag, '--verify-tag', '--title', tag, '--notes-file', notesFile], repo))
    }
  } finally {
    rmSync(notesDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    release(join(dirname(fileURLToPath(import.meta.url)), '..'))
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
