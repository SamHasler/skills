import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { syncPluginVersions } from './sync-plugin-version.mjs'

async function makeRepo(plugins) {
  const repo = await mkdtemp(join(tmpdir(), 'sync-plugin-version-'))
  for (const [name, { packageVersion, manifestVersion }] of Object.entries(plugins)) {
    const dir = join(repo, 'plugins', name)
    await mkdir(join(dir, '.claude-plugin'), { recursive: true })
    await writeFile(join(dir, 'package.json'), JSON.stringify({ name, version: packageVersion, private: true }))
    await writeFile(
      join(dir, '.claude-plugin', 'plugin.json'),
      `{\n  "name": "${name}",\n  "version": "${manifestVersion}",\n  "description": "x"\n}\n`,
    )
  }
  return repo
}

test('check passes when every plugin is in sync', async () => {
  const repo = await makeRepo({ a: { packageVersion: '0.1.0', manifestVersion: '0.1.0' } })
  const results = syncPluginVersions(repo, { check: true })
  assert.ok(results.every(result => result.ok))
})

test('check fails on a mismatch and changes nothing', async () => {
  const repo = await makeRepo({
    a: { packageVersion: '0.1.0', manifestVersion: '0.1.0' },
    b: { packageVersion: '0.2.0', manifestVersion: '0.1.0' },
  })
  const results = syncPluginVersions(repo, { check: true })
  const failed = results.filter(result => !result.ok)
  assert.equal(failed.length, 1)
  assert.match(failed[0].message, /^b: plugin\.json version is 0\.1\.0, package\.json is 0\.2\.0/)
  const manifest = JSON.parse(await readFile(join(repo, 'plugins', 'b', '.claude-plugin', 'plugin.json'), 'utf8'))
  assert.equal(manifest.version, '0.1.0')
})

test('sync copies the package version and keeps the rest of the file', async () => {
  const repo = await makeRepo({ b: { packageVersion: '0.2.0', manifestVersion: '0.1.0' } })
  const results = syncPluginVersions(repo)
  assert.ok(results.every(result => result.ok))
  const source = await readFile(join(repo, 'plugins', 'b', '.claude-plugin', 'plugin.json'), 'utf8')
  assert.equal(source, '{\n  "name": "b",\n  "version": "0.2.0",\n  "description": "x"\n}\n')
})

test('a plugin without package.json fails', async () => {
  const repo = await makeRepo({})
  await mkdir(join(repo, 'plugins', 'c', '.claude-plugin'), { recursive: true })
  const results = syncPluginVersions(repo, { check: true })
  assert.equal(results.length, 1)
  assert.equal(results[0].ok, false)
  assert.match(results[0].message, /has no package\.json/)
})
