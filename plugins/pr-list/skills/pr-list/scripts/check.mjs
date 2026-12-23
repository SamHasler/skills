#!/usr/bin/env node
// Checks a pr-list.md or mr-list.md against git, and the forge when its CLI is available.
//
// Usage: node check.mjs <list file> [--write] [--git-only] [--no-fetch] [--repo <path>] [--json]
//
// Exit codes: 0 success, 1 error, 2 the file changed during the run (nothing written).
//
// Environment variables used only by the tests:
//   PR_LIST_CHECK_GH, PR_LIST_CHECK_GLAB  replace the gh / glab executable. A value ending
//                                         in .mjs is run with node.
//   PR_LIST_CHECK_TEST_APPEND             text appended to the list file just before the
//                                         write step re-reads it, to simulate a change.

import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const STATES_PATH = fileURLToPath(new URL('../states.json', import.meta.url))

class Fail extends Error {}

// ---------------------------------------------------------------- arguments

function parseArgs(argv) {
  const opts = { write: false, gitOnly: false, noFetch: false, json: false, repo: null, file: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--write') opts.write = true
    else if (a === '--git-only') opts.gitOnly = true
    else if (a === '--no-fetch') opts.noFetch = true
    else if (a === '--json') opts.json = true
    else if (a === '--repo') {
      opts.repo = argv[++i]
      if (!opts.repo) throw new Fail('--repo needs a path')
    } else if (a.startsWith('--')) throw new Fail(`unknown option ${a}`)
    else if (opts.file === null) opts.file = a
    else throw new Fail(`unexpected argument ${a}`)
  }
  if (opts.file === null) {
    throw new Fail('usage: node check.mjs <pr-list.md or mr-list.md> [--write] [--git-only] [--no-fetch] [--repo <path>] [--json]')
  }
  return opts
}

// ---------------------------------------------------------------- processes

function run(cmd, args, options = {}) {
  return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, ...options })
}

function git(repo, args, input) {
  return run('git', ['-C', repo, ...args], input === undefined ? {} : { input })
}

function gitOut(repo, args) {
  const r = git(repo, args)
  return r.status === 0 ? r.stdout.trim() : null
}

// ---------------------------------------------------------------- the table

const SEPARATOR_LINE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/

function splitCells(line) {
  const text = line.replace(/\r$/, '')
  const pipes = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === '|') pipes.push(i)
  }
  const indent = text.slice(0, pipes[0])
  const segs = []
  for (let i = 0; i + 1 < pipes.length; i++) segs.push(text.slice(pipes[i] + 1, pipes[i + 1]))
  return { indent, segs, trailer: text.slice(pipes[pipes.length - 1] + 1) }
}

function findTable(lines) {
  let fence = null
  for (let i = 0; i + 1 < lines.length; i++) {
    const t = lines[i].replace(/\r$/, '').trim()
    const f = /^(`{3,}|~{3,})/.exec(t)
    if (f) {
      if (fence === null) fence = f[1][0]
      else if (f[1][0] === fence) fence = null
      continue
    }
    if (fence !== null) continue
    if (!t.startsWith('|') || !SEPARATOR_LINE.test(lines[i + 1].replace(/\r$/, ''))) continue
    let end = i + 2
    while (end < lines.length && lines[end].replace(/\r$/, '').trim().startsWith('|')) end++
    return { header: i, separator: i + 1, first: i + 2, end }
  }
  return null
}

function isWide(c) {
  return (
    (c >= 0x1100 && c <= 0x115f) ||
    (c >= 0x2e80 && c <= 0xa4cf) ||
    (c >= 0xac00 && c <= 0xd7a3) ||
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0xfe30 && c <= 0xfe6f) ||
    (c >= 0xff00 && c <= 0xff60) ||
    (c >= 0xffe0 && c <= 0xffe6) ||
    (c >= 0x1f300 && c <= 0x1f64f) ||
    (c >= 0x1f900 && c <= 0x1f9ff) ||
    (c >= 0x20000 && c <= 0x3fffd)
  )
}

function width(s) {
  let w = 0
  for (const ch of s) {
    const c = ch.codePointAt(0)
    if (c < 32 || (c >= 0x300 && c <= 0x36f) || c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f)) continue
    w += isWide(c) ? 2 : 1
  }
  return w
}

function readList(text, states) {
  const lines = text.split('\n')
  const table = findTable(lines)
  if (!table) throw new Fail('no Markdown table found in the list file')
  const head = splitCells(lines[table.header])
  const names = head.segs.map((s) => s.trim())
  const col = (n) => names.indexOf(n)
  const cols = { id: col('ID'), state: col('State'), pr: col('PR'), mr: col('MR'), needs: col('Needs'), branch: col('Branch') }
  if (cols.state < 0) throw new Fail('the table has no State column')
  if (cols.id < 0) throw new Fail('the table has no ID column')
  const prCol = cols.pr >= 0 ? cols.pr : cols.mr
  const separator = splitCells(lines[table.separator])
  const aligned = separator.segs.some((s) => /^\s*:|:\s*$/.test(s))
  const rows = []
  for (let n = table.first; n < table.end; n++) {
    const parsed = splitCells(lines[n])
    const cells = names.map((_, i) => (parsed.segs[i] ?? '').trim())
    // Text after the last pipe is a cell whose closing pipe is missing.
    const count = parsed.segs.length + (parsed.trailer.trim() === '' ? 0 : 1)
    const malformed = count === names.length && parsed.segs.length === count ? null : `the row has ${count} cells and the table has ${names.length} columns, or its last pipe is missing`
    rows.push({ line: n, cells, parsed, malformed, id: cells[cols.id].replace(/`/g, '').trim() })
  }
  return { lines, table, head, names, cols, prCol, aligned, separator, rows, mrMode: cols.pr < 0 && cols.mr >= 0, states }
}

function renderTable(list, edits) {
  const { lines, table, names, aligned, rows } = list
  const out = lines.slice()
  const eol = (n) => (lines[n].endsWith('\r') ? '\r' : '')
  // Padding rebuilds every row from the header's columns, which would lose the extra text of a
  // malformed row, so a table holding one gets only its changed cells rewritten.
  if (aligned || rows.some((row) => row.malformed)) {
    for (const row of rows) {
      const e = edits.get(row)
      if (!e) continue
      const segs = row.parsed.segs.slice()
      for (const [i, v] of Object.entries(e)) segs[Number(i)] = ` ${v} `
      out[row.line] = `${row.parsed.indent}|${segs.join('|')}|${row.parsed.trailer}${eol(row.line)}`
    }
    return out
  }
  const grid = rows.map((row) => row.cells.map((c, i) => edits.get(row)?.[i] ?? c))
  const widths = names.map((n, i) => Math.max(3, width(n), ...grid.map((g) => width(g[i]))))
  const pad = (s, i) => s + ' '.repeat(widths[i] - width(s))
  const indent = list.head.indent
  const fmt = (cells) => `${indent}| ${cells.map(pad).join(' | ')} |`
  out[table.header] = fmt(names) + eol(table.header)
  out[table.separator] = `${indent}| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |` + eol(table.separator)
  rows.forEach((row, k) => {
    out[row.line] = fmt(grid[k]) + eol(row.line)
  })
  return out
}

// ---------------------------------------------------------------- remote and forge identity

function parseRemote(url) {
  if (!url) return null
  let m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/i.exec(url)
  if (!m) m = /^(?:[^@/]+@)?([^/:]+):(.+?)(?:\.git)?\/?$/.exec(url)
  return m ? { host: m[1].toLowerCase(), path: m[2].replace(/^\/+/, '') } : null
}

function forgeCommand(tool) {
  const override = process.env[tool === 'gh' ? 'PR_LIST_CHECK_GH' : 'PR_LIST_CHECK_GLAB']
  if (!override) return [tool, []]
  return override.endsWith('.mjs') ? [process.execPath, [override]] : [override, []]
}

function runForge(tool, args, options = {}) {
  const [cmd, pre] = forgeCommand(tool)
  return run(cmd, [...pre, ...args], options)
}

function toolState(tool, host) {
  const v = runForge(tool, ['--version'])
  if (v.error || v.status !== 0) return { tool, installed: false, authed: false }
  const a = runForge(tool, ['auth', 'status', '--hostname', host])
  return { tool, installed: true, authed: a.status === 0 }
}

// Returns { kind, tool, usable, states: [toolState...] }
function detectForge(remote) {
  if (!remote) return { kind: null, tool: null, usable: false, states: [] }
  const host = remote.host
  if (host.includes('gitlab')) {
    const s = toolState('glab', host)
    return { kind: 'gitlab', tool: 'glab', usable: s.installed && s.authed, states: [s] }
  }
  if (host.includes('github')) {
    const s = toolState('gh', host)
    return { kind: 'github', tool: 'gh', usable: s.installed && s.authed, states: [s] }
  }
  const g = toolState('glab', host)
  const h = toolState('gh', host)
  if (g.installed && g.authed) return { kind: 'gitlab', tool: 'glab', usable: true, states: [g, h] }
  if (h.installed && h.authed) return { kind: 'github', tool: 'gh', usable: true, states: [g, h] }
  return { kind: null, tool: null, usable: false, states: [g, h] }
}

function normaliseGh(item) {
  const state = { OPEN: 'open', MERGED: 'merged', CLOSED: 'closed' }[String(item.state).toUpperCase()] ?? 'open'
  return { number: item.number, url: item.url, state, target: item.baseRefName ?? null }
}

function normaliseGlab(item) {
  const state = { merged: 'merged', closed: 'closed' }[String(item.state).toLowerCase()] ?? 'open'
  return { number: item.iid, url: item.web_url, state, target: item.target_branch ?? null }
}

// Returns { prs } or { error }. Only reads from the forge.
function queryForge(forge, remote, repo, branch) {
  let r
  if (forge.tool === 'gh') {
    const args = ['pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', 'number,url,state,headRefName,baseRefName,mergedAt']
    if (remote) args.push('--repo', `${remote.host}/${remote.path}`)
    r = runForge('gh', args, { cwd: repo })
  } else {
    const args = ['mr', 'list', '--source-branch', branch, '--all', '--output', 'json', '--per-page', '100']
    r = runForge('glab', args, { cwd: repo, env: { ...process.env, GITLAB_HOST: remote?.host ?? '' } })
  }
  if (r.error || r.status !== 0) return { error: (r.stderr || String(r.error || 'failed')).trim().split('\n')[0] }
  const out = r.stdout.trim()
  if (out === '' || /^No (merge requests|pull requests)/i.test(out)) return { prs: [] }
  try {
    const data = JSON.parse(out)
    return { prs: data.map(forge.tool === 'gh' ? normaliseGh : normaliseGlab) }
  } catch {
    return { error: `unreadable output from ${forge.tool}` }
  }
}

// An open PR comes first: work on the branch is still going on, whatever merged before.
function pickPr(prs) {
  const rank = { open: 3, merged: 2, closed: 1 }
  return [...prs].sort((a, b) => rank[b.state] - rank[a.state] || b.number - a.number)[0]
}

// ---------------------------------------------------------------- git evidence

function defaultBranch(repo) {
  const head = gitOut(repo, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'])
  const candidates = [head, 'refs/remotes/origin/main', 'refs/remotes/origin/master'].filter(Boolean)
  for (const ref of candidates) {
    const sha = gitOut(repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])
    if (sha) return { ref, name: ref.replace(/^refs\/remotes\//, ''), sha }
  }
  return null
}

function listBranches(repo) {
  const out = gitOut(repo, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes/origin']) ?? ''
  const map = new Map()
  for (const line of out.split('\n')) {
    if (!line) continue
    const [ref, sha] = line.split(' ')
    let name
    let side
    if (ref.startsWith('refs/heads/')) {
      name = ref.slice('refs/heads/'.length)
      side = 'local'
    } else {
      name = ref.slice('refs/remotes/origin/'.length)
      side = 'remote'
      if (name === 'HEAD') continue
    }
    const b = map.get(name) ?? { name, local: null, remote: null }
    b[side] = sha
    map.set(name, b)
  }
  return map
}

function branchMatches(idParts, name) {
  const last = name.split('/').pop().toLowerCase().split('-')
  for (let i = 0; i + idParts.length <= last.length; i++) {
    if (idParts.every((p, k) => last[i + k] === p)) return true
  }
  return false
}

function patchIds(repo, args) {
  const r = git(repo, args)
  if (r.status !== 0 || !r.stdout) return []
  const p = run('git', ['-C', repo, 'patch-id', '--stable'], { input: r.stdout })
  return p.status === 0 ? p.stdout.split('\n').filter(Boolean).map((l) => l.split(' ')[0]) : []
}

function isAncestor(repo, def, tip) {
  return git(repo, ['merge-base', '--is-ancestor', tip, def.ref]).status === 0
}

// Whether a merge commit on the default branch has the tip as a parent other than its first.
function hasMergeCommit(repo, def, tip) {
  const r = git(repo, ['rev-list', '--merges', '--parents', `${tip}..${def.ref}`])
  return r.status === 0 && r.stdout.split('\n').some((l) => l.trim().split(' ').slice(2).includes(tip))
}

// Whether the local branch's reflog holds its creation and nothing else.
function onlyCreated(repo, name) {
  const out = gitOut(repo, ['reflog', 'show', '--format=%gs', `refs/heads/${name}`])
  const entries = (out ?? '').split('\n').filter(Boolean)
  return entries.length === 1 && entries[0].startsWith('branch: Created from')
}

// Whether the branch is set to track the branch of the same name on origin. A new branch
// often tracks origin's default branch, which says nothing about a push.
function tracksOwnName(repo, name) {
  return (
    gitOut(repo, ['config', '--get', `branch.${name}.remote`]) === 'origin' &&
    gitOut(repo, ['config', '--get', `branch.${name}.merge`]) === `refs/heads/${name}`
  )
}

// For a tip that is not contained in the default branch. Returns the evidence text or null.
function mergedByPatch(repo, def, tip) {
  const cherry = git(repo, ['cherry', def.ref, tip])
  const marks = cherry.status === 0 ? cherry.stdout.split('\n').filter(Boolean) : []
  if (marks.length > 0 && marks.every((l) => l.startsWith('-'))) {
    return `every commit has an equivalent patch in ${def.name} (rebase or cherry-pick)`
  }
  const base = gitOut(repo, ['merge-base', def.ref, tip])
  if (base) {
    const whole = patchIds(repo, ['diff', base, tip])[0]
    if (whole) {
      const onDefault = patchIds(repo, ['log', '-p', '--no-merges', '-n', '500', `${base}..${def.ref}`])
      if (onDefault.includes(whole)) return `the whole branch diff matches one commit on ${def.name} (squash merge)`
    }
  }
  return null
}

function remotePullRefs(repo) {
  const r = git(repo, ['ls-remote', 'origin', 'refs/pull/*/head', 'refs/merge-requests/*/head'])
  if (r.status !== 0) return []
  const refs = []
  for (const line of r.stdout.split('\n')) {
    const m = /^([0-9a-f]+)\s+refs\/(pull|merge-requests)\/(\d+)\/head$/.exec(line.trim())
    if (m) refs.push({ sha: m[1], style: m[2], number: Number(m[3]) })
  }
  return refs
}

// ---------------------------------------------------------------- evaluating rows

const NOT_ON_ORIGIN = 'the branch is not on origin, so it may have been merged or dropped, and git cannot say which'

function needsOf(list, row) {
  if (list.cols.needs < 0) return []
  return row.cells[list.cols.needs].split(',').map((s) => s.trim().replace(/\?$/, '').toLowerCase()).filter(Boolean)
}

function buildPrCell(list, ctx, pr, style) {
  let url = pr.url
  if (!url && ctx.remote) {
    const { host, path } = ctx.remote
    url = style === 'pull' ? `https://${host}/${path}/pull/${pr.number}` : `https://${host}/${path}/-/merge_requests/${pr.number}`
  }
  return url ? `[${list.mrMode ? '!' : '#'}${pr.number}](${url})` : null
}

function evaluateRow(list, row, ctx) {
  const recorded = row.cells[list.cols.state]
  const res = { id: row.id, recorded, suggested: recorded, confidence: 'certain', evidence: [], newState: null, newPr: null, needsForge: false, row }
  if (row.malformed) {
    res.confidence = 'unknown'
    res.evidence.push(`${row.malformed}; the row is not changed`)
    res.invalid = true
    return res
  }
  if (!list.states.includes(recorded)) {
    res.suggested = recorded
    res.confidence = 'unknown'
    res.evidence.push(`unknown State "${recorded}"; the row is not changed`)
    res.invalid = true
    return res
  }
  const prCell = list.prCol >= 0 ? row.cells[list.prCol] : null

  // Find the branch.
  let branch = null
  let candidates = []
  const named = list.cols.branch >= 0 ? row.cells[list.cols.branch].replace(/`/g, '').trim() : ''
  if (named) {
    branch = ctx.branches.get(named) ?? { name: named, local: null, remote: null }
    candidates = [branch]
  } else if (row.id) {
    const parts = row.id.toLowerCase().split('-').filter(Boolean)
    candidates = [...ctx.branches.values()].filter((b) => branchMatches(parts, b.name))
    if (candidates.length === 1) branch = candidates[0]
  }
  const many = candidates.length > 1
  const tip = branch ? (branch.remote ?? branch.local) : null

  // Ask the forge.
  let prs = null
  if (branch && ctx.forge.usable) {
    const q = queryForge(ctx.forge, ctx.remote, ctx.repo, branch.name)
    if (q.error) res.evidence.push(`forge query failed (${q.error}); using git only`)
    else prs = q.prs
  }
  const forgePr = prs && prs.length > 0 ? pickPr(prs) : null
  const via = ctx.forge.tool
  const noun = list.mrMode ? 'MR' : 'PR'
  const mark = list.mrMode ? '!' : '#'
  // The forge answered and has no PR for the branch.
  const noPr = prs !== null && prs.length === 0

  if (recorded === 'planned') {
    if (many) {
      res.confidence = 'unknown'
      res.evidence.push(`more than one branch matches: ${candidates.map((c) => c.name).join(', ')}`)
    } else if (branch && tip) {
      res.suggested = 'in progress'
      res.evidence.push(`branch ${branch.name} exists`)
    } else {
      res.evidence.push('no branch matches the ID')
    }
  } else if (recorded === 'in progress') {
    if (many) {
      res.confidence = 'unknown'
      res.evidence.push(`more than one branch matches: ${candidates.map((c) => c.name).join(', ')}`)
    } else if (!branch) {
      res.confidence = 'unknown'
      res.evidence.push(`no branch matches the ID: rename the branch to include the ID if it has no open ${noun} yet; otherwise fill the Branch cell`)
    } else if (forgePr) {
      if (forgePr.state === 'merged') {
        res.suggested = 'merged'
        res.evidence.push(`${via}: ${mark}${forgePr.number} merged${forgePr.target ? ` into ${forgePr.target}` : ''}`)
      } else if (forgePr.state === 'closed') {
        res.suggested = 'dropped'
        res.evidence.push(`${via}: ${mark}${forgePr.number} closed without merging`)
      } else {
        res.evidence.push(`${via}: ${mark}${forgePr.number} is open`)
      }
    } else {
      if (noPr) res.evidence.push(`${via}: no ${noun} has been raised for ${branch.name}`)
      gitEvidence(list, row, ctx, res, branch, tip, noPr)
    }
  } else if (forgePr) {
    const disagrees = recorded === 'merged' ? forgePr.state !== 'merged' : forgePr.state !== 'closed'
    if (disagrees) res.evidence.push(`disagrees: the row is ${recorded} but ${via} shows ${mark}${forgePr.number} ${forgePr.state}`)
    else res.evidence.push('final state; not changed')
  } else {
    res.evidence.push('final state; not changed')
  }

  if (res.suggested !== recorded && res.confidence === 'certain') res.newState = res.suggested

  // Fill an empty PR cell.
  // A forge that has no PR settles it. Without that, a tip already in the default branch with
  // no merge commit may be a new branch with no commits, whose commit is another PR's head.
  if (prCell === '' && branch && !many && !noPr) {
    let cell = null
    if (forgePr) cell = buildPrCell(list, ctx, forgePr, ctx.forge.kind === 'gitlab' ? 'mr' : 'pull')
    else if (tip && (recorded === 'merged' || recorded === 'dropped' || !isAncestor(ctx.repo, ctx.def, tip) || hasMergeCommit(ctx.repo, ctx.def, tip))) {
      const hit = ctx.pullRefs().filter((r) => r.sha === tip).sort((a, b) => b.number - a.number)[0]
      if (hit) cell = buildPrCell(list, ctx, { number: hit.number }, hit.style)
    }
    if (cell) {
      res.newPr = cell
      res.evidence.push(`PR cell: ${cell}`)
    }
  }
  return res
}

function gitEvidence(list, row, ctx, res, branch, tip, noPr) {
  const unsettled = (confidence, text) => {
    res.confidence = confidence
    res.needsForge = true
    res.evidence.push(text)
  }
  const { name } = branch
  if (!tip) {
    const gone = `branch ${name} is on neither origin nor this clone`
    if (noPr) res.evidence.push(gone)
    else unsettled('unknown', `${gone}, so git cannot say what happened to it`)
    return
  }

  if (isAncestor(ctx.repo, ctx.def, tip)) {
    if (hasMergeCommit(ctx.repo, ctx.def, tip)) {
      res.suggested = 'merged'
      res.evidence.push(`a merge commit on ${ctx.def.name} merged the branch tip`)
      if (noPr) {
        res.confidence = 'likely'
        return
      }
      const id = row.id.toLowerCase()
      const dependants = list.rows.filter((r) => r !== row && needsOf(list, r).includes(id)).map((r) => r.id)
      if (dependants.length > 0) unsettled('likely', `${dependants.join(', ')} needs this row, so it may have merged only through that PR`)
      return
    }
    if (noPr) return
    const contained = `the branch tip is already in ${ctx.def.name}`
    const remoteGone = !branch.remote && tracksOwnName(ctx.repo, name)
    if (!remoteGone && branch.local === tip && onlyCreated(ctx.repo, name)) {
      res.evidence.push(`${contained} and ${name} has no commits since it was created`)
      return
    }
    unsettled('unknown', `${contained}: either it was merged by fast-forward or it has no commits of its own, and git cannot tell which`)
    return
  }

  const patch = mergedByPatch(ctx.repo, ctx.def, tip)
  if (patch) {
    res.suggested = 'merged'
    res.confidence = 'likely'
    res.needsForge = !noPr
    res.evidence.push(patch)
  } else if (branch.remote) {
    const note = noPr ? '' : '; git cannot show a PR closed without merging'
    res.evidence.push(`branch ${name} is on origin and not merged${note}`)
  } else if (noPr) {
    res.evidence.push(`branch ${name} is not on origin`)
  } else if (tracksOwnName(ctx.repo, name)) {
    unsettled('unknown', NOT_ON_ORIGIN)
  } else {
    unsettled('likely', `there is no record of a push of ${name}`)
  }
}

// ---------------------------------------------------------------- hints

function installHints(forge) {
  const platform = process.platform
  const lines = []
  const pages = []
  const kinds = forge.kind ? [forge.tool] : ['gh', 'glab']
  for (const tool of kinds) {
    const s = forge.states.find((x) => x.tool === tool)
    if (!s) continue
    const label = tool === 'gh' ? 'GitHub' : 'GitLab'
    if (!s.installed) {
      const cmd = { gh: { win32: 'winget install --exact --id GitHub.cli', darwin: 'brew install gh' }, glab: { win32: 'winget install --exact --id GLab.GLab', darwin: 'brew install glab' } }[tool][platform]
      if (cmd) lines.push(`${label}: ${tool} is not installed. Install it with: ${cmd}`)
      else lines.push(`${label}: ${tool} is not installed. See the install page below.`)
      pages.push(tool)
    } else if (!s.authed) {
      lines.push(`${label}: ${tool} is installed but not signed in. Sign in with: ${tool} auth login`)
    }
  }
  if (pages.length > 0) {
    const parts = []
    if (pages.includes('gh')) parts.push('https://cli.github.com/ and https://github.com/cli/cli#installation for gh')
    if (pages.includes('glab')) parts.push('https://gitlab.com/gitlab-org/cli/#installation for glab')
    lines.push(`If the install command fails, the install pages are ${parts.join(', and ')}.`)
  }
  return lines
}

// ---------------------------------------------------------------- main

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const states = JSON.parse(readStates())
  const file = resolve(opts.file)
  let original
  try {
    original = readFileSync(file, 'utf8')
  } catch (e) {
    throw new Fail(`cannot read ${file}: ${e.message}`)
  }
  const list = readList(original, states)

  const repoArg = opts.repo ? resolve(opts.repo) : process.cwd()
  const repo = gitOut(repoArg, ['rev-parse', '--show-toplevel'])
  if (!repo) throw new Fail(`${repoArg} is not inside a git repository`)

  const notes = []
  if (!opts.noFetch) {
    const f = git(repo, ['fetch', '--prune', 'origin'])
    if (f.status !== 0) notes.push(`git fetch --prune origin failed: ${(f.stderr || '').trim().split('\n')[0]}`)
  }
  const def = defaultBranch(repo)
  if (!def) throw new Fail('cannot find the default branch (refs/remotes/origin/HEAD, origin/main or origin/master)')

  const remote = parseRemote(gitOut(repo, ['config', '--get', 'remote.origin.url']))
  const forge = opts.gitOnly ? { kind: null, tool: null, usable: false, states: [] } : detectForge(remote)
  let refs = null
  const ctx = {
    repo,
    def,
    remote,
    forge,
    branches: listBranches(repo),
    pullRefs: () => (refs ??= remotePullRefs(repo)),
  }

  const results = list.rows.map((row) => evaluateRow(list, row, ctx))

  const edits = new Map()
  for (const r of results) {
    if (r.invalid) continue
    const e = {}
    if (r.newState) e[list.cols.state] = r.newState
    if (r.newPr) e[list.prCol] = r.newPr
    if (Object.keys(e).length > 0) edits.set(r.row, e)
  }

  let wrote = false
  let changedDuringRun = false
  if (opts.write && edits.size > 0) {
    if (process.env.PR_LIST_CHECK_TEST_APPEND) appendFileSync(file, process.env.PR_LIST_CHECK_TEST_APPEND)
    if (readFileSync(file, 'utf8') !== original) {
      changedDuringRun = true
    } else {
      writeFileSync(file, renderTable(list, edits).join('\n'))
      wrote = true
    }
  }

  const missingForge = !opts.gitOnly && !forge.usable && results.some((r) => r.needsForge)
  const hints = missingForge ? installHints(forge) : []

  const summary = {
    rows: results.length,
    changes: results.filter((r) => r.newState || r.newPr).length,
    likely: results.filter((r) => r.confidence === 'likely').length,
    unknown: results.filter((r) => r.confidence === 'unknown').length,
    written: wrote ? edits.size : 0,
  }

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          file,
          repo,
          defaultBranch: def.name,
          forge: { kind: forge.kind, tool: forge.tool, used: forge.usable },
          notes,
          rows: results.map((r) => ({
            id: r.id,
            recorded: r.recorded,
            suggested: r.suggested,
            confidence: r.confidence,
            evidence: r.evidence.join('; '),
            stateChange: r.newState,
            prCell: r.newPr,
            written: wrote && edits.has(r.row),
          })),
          summary,
          fileChanged: changedDuringRun,
          installHints: hints,
        },
        null,
        2,
      ),
    )
  } else {
    for (const n of notes) console.log(`note: ${n}`)
    for (const r of results) {
      let tail = ''
      if (opts.write) tail = wrote && edits.has(r.row) ? ' [written]' : ' [not written]'
      console.log(`${r.id || '(no ID)'}: ${r.recorded} -> ${r.suggested} (${r.confidence}): ${r.evidence.join('; ')}${tail}`)
    }
    console.log(
      `${summary.rows} rows: ${summary.changes} with a certain change, ${summary.likely} likely, ${summary.unknown} unknown` +
        (opts.write ? `; ${summary.written} written` : '; nothing written (no --write)'),
    )
    if (changedDuringRun) console.log('The file changed while this ran, so nothing was written. Run the check again.')
    for (const h of hints) console.log(h)
  }
  process.exitCode = changedDuringRun ? 2 : 0
}

function readStates() {
  let raw
  try {
    raw = readFileSync(STATES_PATH, 'utf8')
  } catch (e) {
    throw new Fail(`cannot read ${STATES_PATH}: ${e.message}`)
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Fail(`${basename(STATES_PATH)} is not valid JSON`)
  }
  if (!Array.isArray(data) || data.length === 0 || !data.every((s) => typeof s === 'string')) {
    throw new Fail(`${basename(STATES_PATH)} must be a non-empty JSON array of strings`)
  }
  return raw
}

try {
  main()
} catch (e) {
  if (e instanceof Fail) {
    console.error(`check.mjs: ${e.message}`)
    process.exit(1)
  }
  throw e
}
