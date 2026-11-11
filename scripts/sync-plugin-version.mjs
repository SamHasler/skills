#!/usr/bin/env node
// Copies each plugin's package.json version into its .claude-plugin/plugin.json.
// Runs as part of `npm run version`, immediately after `changeset version`.
// With --check it changes nothing and exits 1 if any plugin's two versions differ.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const VERSION_FIELD = /("version"\s*:\s*")[^"]*(")/

export function syncPluginVersions(repo, { check = false } = {}) {
  const pluginsDir = join(repo, 'plugins')
  const results = []

  for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const pluginDir = join(pluginsDir, entry.name)
    const packagePath = join(pluginDir, 'package.json')
    const manifestPath = join(pluginDir, '.claude-plugin', 'plugin.json')

    if (!existsSync(packagePath)) {
      results.push({ plugin: entry.name, ok: false, message: `plugins/${entry.name} has no package.json` })
      continue
    }
    if (!existsSync(manifestPath)) {
      results.push({ plugin: entry.name, ok: false, message: `plugins/${entry.name} has no .claude-plugin/plugin.json` })
      continue
    }

    const { version } = JSON.parse(readFileSync(packagePath, 'utf8'))
    const source = readFileSync(manifestPath, 'utf8')
    const manifest = JSON.parse(source)

    if (manifest.version === version) {
      results.push({ plugin: entry.name, ok: true, message: `${entry.name}: plugin.json version is ${version} (in sync)` })
      continue
    }

    if (check) {
      results.push({
        plugin: entry.name,
        ok: false,
        message: `${entry.name}: plugin.json version is ${manifest.version}, package.json is ${version}. Run \`node scripts/sync-plugin-version.mjs\`.`,
      })
      continue
    }

    // Rewrite only the version line, to keep the key order and the formatting.
    const updated = source.replace(VERSION_FIELD, `$1${version}$2`)
    if (JSON.parse(updated).version !== version) {
      results.push({ plugin: entry.name, ok: false, message: `${entry.name}: no version field to replace in ${manifestPath}` })
      continue
    }

    writeFileSync(manifestPath, updated)
    results.push({ plugin: entry.name, ok: true, message: `${entry.name}: plugin.json version ${manifest.version} -> ${version}` })
  }

  return results
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
  const results = syncPluginVersions(repo, { check: process.argv.includes('--check') })
  for (const { ok, message } of results) (ok ? console.log : console.error)(message)
  process.exit(results.every(result => result.ok) ? 0 : 1)
}
