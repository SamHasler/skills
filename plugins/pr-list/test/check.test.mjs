import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, describe, test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('../skills/pr-list/scripts/check.mjs', import.meta.url))
const STUB = fileURLToPath(new URL('./fixtures/forge-stub.mjs', import.meta.url))

// ---------------------------------------------------------------- fixtures

function baseEnv(dir) {
  const config = join(dir, 'gitconfig')
  writeFileSync(config, '')
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'T',
    GIT_AUTHOR_EMAIL: 't@example.com',
    GIT_COMMITTER_NAME: 'T',
    GIT_COMMITTER_EMAIL: 't@example.com',
    PR_LIST_CHECK_GH: '',
    PR_LIST_CHECK_GLAB: '',
  }
}

function run(cmd, args, { cwd, env, input } = {}) {
  return new Promise((resolve, reject) => {
    // Without input, stdin stays closed: on Linux, writing to a child that has already exited
    // raises EPIPE.
    const stdin = input === undefined ? 'ignore' : 'pipe'
    const child = spawn(cmd, args, { cwd, env, stdio: [stdin, 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (d) => (stdout += d))
    child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d))
    child.on('error', reject)
    child.on('close', (status) => resolve({ status, stdout, stderr }))
    child.stdin?.end(input)
  })
}

async function gitIn(cwd, env, args, input) {
  const r = await run('git', ['-c', 'commit.gpgsign=false', ...args], { cwd, env, input })
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

const slashes = (p) => p.replace(/\\/g, '/')

// One repository with an initial commit pushed to a bare origin. Each test works on a copy,
// which takes no git processes.
let template
function buildTemplate() {
  template ??= (async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-list-template-'))
    const env = baseEnv(dir)
    const bare = slashes(join(dir, 'origin.git'))
    const work = join(dir, 'work')
    await gitIn(dir, env, ['init', '-q', '--bare', '-b', 'main', bare])
    mkdirSync(work)
    await gitIn(work, env, ['init', '-q', '-b', 'main'])
    await gitIn(work, env, ['remote', 'add', 'origin', bare])
    writeFileSync(join(work, 'README.md'), 'hello\n')
    await gitIn(work, env, ['add', 'README.md'])
    await gitIn(work, env, ['commit', '-q', '-m', 'initial'])
    await gitIn(work, env, ['push', '-q', '-u', 'origin', 'main'])
    return { dir, bare }
  })()
  return template
}

after(async () => {
  if (template) rmSync((await template).dir, { recursive: true, force: true, maxRetries: 5 })
})

async function fixture(t) {
  const source = await buildTemplate()
  const dir = mkdtempSync(join(tmpdir(), 'pr-list-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  const env = baseEnv(dir)
  const bare = slashes(join(dir, 'origin.git'))
  const work = join(dir, 'work')
  cpSync(join(source.dir, 'origin.git'), bare, { recursive: true })
  cpSync(join(source.dir, 'work'), work, { recursive: true })
  const config = join(work, '.git', 'config')
  const moved = readFileSync(config, 'utf8').replace(source.bare, bare)
  assert.ok(moved.includes(bare), 'the copied repository still points at the template')
  writeFileSync(config, moved)

  const fx = {
    dir,
    env,
    bare,
    work,
    g: (...args) => gitIn(work, env, args),
    async commit(file, content, message = `change ${file}`) {
      writeFileSync(join(work, file), `${content}\n`)
      await fx.g('add', file)
      await fx.g('commit', '-q', '-m', message)
    },
    // Creates a branch from main with one commit per [file, content] pair, then pushes it and
    // sets it to track its namesake. fast-import keeps this to two processes.
    async branch(name, files, from = 'main') {
      const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`
      const when = Math.floor(Date.now() / 1000)
      const stream = (files ?? [[`${name.replace(/\W/g, '_')}.txt`, name]])
        .map(
          ([file, content], i) =>
            `commit refs/heads/${name}\ncommitter T <t@example.com> ${when} +0000\n` +
            data(`change ${file}`) +
            (i === 0 ? `from refs/heads/${from}^0\n` : '') +
            `M 644 inline ${file}\n` +
            data(`${content}\n`),
        )
        .join('')
      await gitIn(work, env, ['fast-import', '--quiet'], stream)
      await fx.g('push', '-q', '-u', 'origin', name)
    },
    pushMain: () => fx.g('push', '-q', 'origin', 'main'),
    // Makes origin look like a hosted repository while fetching still goes to the bare repository.
    async hostedOrigin(url) {
      await fx.g('config', `url.${bare}.insteadOf`, url)
      await fx.g('remote', 'set-url', 'origin', url)
    },
    tip: (ref) => fx.g('rev-parse', ref),
  }
  return fx
}

// Unpadded Markdown table. Each row is [ID, Summary, State, PR, Needs, Plan, Branch?].
function listText(rows, { mr = false, branch = false, eol = '\n', before = [], after = [] } = {}) {
  const head = ['ID', 'Summary', 'State', mr ? 'MR' : 'PR', 'Needs', 'Plan', ...(branch ? ['Branch'] : [])]
  const line = (cells) => `| ${cells.join(' | ')} |`
  const table = [line(head), line(head.map(() => '---')), ...rows.map((r) => line(head.map((_, i) => r[i] ?? '')))]
  return [...before, ...table, ...after].join(eol) + eol
}

// The table as Prettier lays out a plain table: widest cell per column, one space inside each pipe.
function padded(head, rows) {
  const widths = head.map((h, i) => Math.max(3, h.length, ...rows.map((r) => (r[i] ?? '').length)))
  const line = (cells) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`
  return [line(head), `| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`, ...rows.map((r) => line(head.map((_, i) => r[i] ?? '')))]
}

async function check(fx, text, { args = ['--git-only', '--no-fetch'], name = 'pr-list.md', env = {} } = {}) {
  const file = join(fx.dir, name)
  writeFileSync(file, text)
  const r = await run(process.execPath, [SCRIPT, file, '--repo', fx.work, '--json', ...args], {
    cwd: fx.dir,
    env: { ...fx.env, ...env },
  })
  let json = null
  try {
    json = JSON.parse(r.stdout)
  } catch {
    // Leave json null; the caller's assertion on status shows stderr.
  }
  const byId = Object.fromEntries((json?.rows ?? []).map((row) => [row.id, row]))
  return { ...r, json, byId, file, after: () => readFileSync(file, 'utf8') }
}

const P1 = 'feature/proj-1-p1-first'
const P2 = 'feature/proj-1-p2-second'

const WRITE = ['--git-only', '--no-fetch', '--write']

describe('check.mjs', { concurrency: 8 }, () => {
  // ---------------------------------------------------------------- matching branches to rows

  test('planned becomes in progress when exactly one branch matches', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const r = await check(fx, listText([['P1', 'First', 'planned'], ['P2', 'Second', 'planned']]))
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.equal(r.byId.P2.suggested, 'planned')
  })

  test('a branch with no commits of its own still counts', async (t) => {
    const fx = await fixture(t)
    await fx.g('branch', 'feature/p1-empty')
    await fx.g('push', '-q', 'origin', 'feature/p1-empty')
    const r = await check(fx, listText([['P1', 'First', 'planned']]))
    assert.equal(r.byId.P1.suggested, 'in progress')
  })

  test('two matching branches give unknown and list the candidates', async (t) => {
    const fx = await fixture(t)
    await fx.branch('feature/p1-a')
    await fx.branch('feature/p1-b')
    const r = await check(fx, listText([['P1', 'First', 'planned']]))
    assert.equal(r.byId.P1.confidence, 'unknown')
    assert.equal(r.byId.P1.suggested, 'planned')
    assert.match(r.byId.P1.evidence, /feature\/p1-a/)
    assert.match(r.byId.P1.evidence, /feature\/p1-b/)
  })

  test('a local branch and its remote counterpart count as one', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.g('checkout', '-q', '-b', 'copy', P1)
    await fx.g('checkout', '-q', 'main')
    const r = await check(fx, listText([['P1', 'First', 'planned']]))
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.equal(r.byId.P1.suggested, 'in progress')
  })

  test('pr1 does not match a pr10 branch, and a multi-part ID matches whole parts', async (t) => {
    const fx = await fixture(t)
    await fx.branch('feature/proj-1-pr10-big')
    await fx.branch('feature/proj-1-123-pr2-paged')
    const r = await check(fx, listText([['PR1', 'One', 'planned'], ['PR10', 'Ten', 'planned'], ['123-PR2', 'Paged', 'planned'], ['23-PR2', 'No', 'planned']]))
    assert.equal(r.byId.PR1.suggested, 'planned')
    assert.equal(r.byId.PR10.suggested, 'in progress')
    assert.equal(r.byId['123-PR2'].suggested, 'in progress')
    assert.equal(r.byId['23-PR2'].suggested, 'planned')
  })

  test('the Branch column overrides the ID match', async (t) => {
    const fx = await fixture(t)
    await fx.branch('custom/odd-name')
    await fx.branch('feature/p1-other')
    const r = await check(fx, listText([['P1', 'First', 'planned', '', '', '', 'custom/odd-name']], { branch: true }))
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.match(r.byId.P1.evidence, /odd-name/)
  })

  // ---------------------------------------------------------------- merged by git

  test('merged by merge commit is certain', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p1', P1)
    await fx.pushMain()
    const r = await check(fx, listText([['P1', 'First', 'in progress']]))
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'certain')
  })

  test('a fast-forward merge is unknown under git only, and is not written', async (t) => {
    const fx = await fixture(t)
    await fx.g('checkout', '-q', '-b', P1)
    await fx.commit('a.txt', 'a')
    await fx.g('push', '-q', '-u', 'origin', P1)
    await fx.g('checkout', '-q', 'main')
    await fx.g('merge', '-q', '--ff-only', P1)
    await fx.pushMain()
    const text = listText([['P1', 'First', 'in progress']])
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'unknown')
    assert.match(r.byId.P1.evidence, /fast-forward or it has no commits of its own/)
    assert.equal(r.after(), text)
  })

  test('an empty branch stays in progress under git only, and nothing is written', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.g('branch', P1, 'main')
    await fx.g('push', '-q', '-u', 'origin', P1)
    // Another PR's head is the same commit; it must not be taken for this row's PR.
    await fx.g('push', '-q', 'origin', 'main:refs/pull/3/head')
    const text = listText([['P1', 'First', 'in progress']])
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.match(r.byId.P1.evidence, /no commits since it was created/)
    assert.equal(r.byId.P1.prCell, null)
    assert.equal(r.after(), text)
  })

  test('an empty branch with no PR on the forge stays in progress, and nothing is written', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.g('branch', P1, 'main')
    await fx.g('push', '-q', '-u', 'origin', P1)
    const text = listText([['P1', 'First', 'in progress']])
    const r = await check(fx, text, { args: ['--no-fetch', '--write'], env: stubEnv(fx, 'gh', []).env })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.match(r.byId.P1.evidence, /no PR has been raised/)
    assert.equal(r.after(), text)
  })

  test('with no PR on the forge, a merge commit or a squash is only likely and is not written', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1, [['a.txt', 'a']])
    await fx.branch(P2, [['b.txt', 'b'], ['c.txt', 'c']])
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p1', P1)
    await fx.g('merge', '-q', '--squash', P2)
    await fx.g('commit', '-q', '-m', 'squashed p2')
    await fx.pushMain()
    const text = listText([['P1', 'First', 'in progress'], ['P2', 'Second', 'in progress']])
    const r = await check(fx, text, { args: ['--no-fetch', '--write'], env: stubEnv(fx, 'gh', []).env })
    for (const id of ['P1', 'P2']) {
      assert.equal(r.byId[id].suggested, 'merged', id)
      assert.equal(r.byId[id].confidence, 'likely', id)
      assert.match(r.byId[id].evidence, /no PR has been raised/)
    }
    assert.equal(r.after(), text)
  })

  test('a merged PR on the forge decides for a fast-forwarded branch', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    await fx.g('merge', '-q', '--ff-only', P1)
    await fx.pushMain()
    const { env } = stubEnv(fx, 'gh', [{ number: 2, url: 'https://github.com/acme/widgets/pull/2', state: 'MERGED', baseRefName: 'main' }])
    const r = await check(fx, listText([['P1', 'First', 'in progress']]), { args: ['--no-fetch'], env })
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'certain')
  })

  test('a local-only branch tracking the default branch has no record of a push', async (t) => {
    const fx = await fixture(t)
    await fx.g('checkout', '-q', '-b', P1, '--track', 'origin/main')
    await fx.commit('a.txt', 'a')
    await fx.g('checkout', '-q', 'main')
    const text = listText([['P1', 'First', 'in progress']])
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'likely')
    assert.match(r.byId.P1.evidence, /no record of a push/)
    assert.doesNotMatch(r.byId.P1.evidence, /dropped/)
    assert.equal(r.after(), text)
  })

  test('a local-only branch with no PR on the forge stays in progress', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.g('checkout', '-q', '-b', P1)
    await fx.commit('a.txt', 'a')
    await fx.g('checkout', '-q', 'main')
    const r = await check(fx, listText([['P1', 'First', 'in progress']]), { args: ['--no-fetch'], env: stubEnv(fx, 'gh', []).env })
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'certain')
  })

  test('a failed forge query falls back to git', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p1', P1)
    await fx.pushMain()
    await fx.g('branch', P2, 'main')
    const { env } = stubEnv(fx, 'gh', [], { STUB_LIST: 'fail' })
    const r = await check(fx, listText([['P1', 'First', 'in progress'], ['P2', 'Second', 'in progress']]), { args: ['--no-fetch'], env })
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.byId.P1.evidence, /forge query failed \(could not reach the forge\)/)
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.equal(r.byId.P2.suggested, 'in progress')
    assert.doesNotMatch(r.byId.P2.evidence, /no PR has been raised/)
  })

  for (const [noun, options] of [
    ['PR', {}],
    ['MR', { mr: true }],
  ]) {
    test(`a row with no matching branch says what to do (${noun} list)`, async (t) => {
      const fx = await fixture(t)
      const r = await check(fx, listText([['P1', 'First', 'in progress']], options))
      assert.equal(r.byId.P1.confidence, 'unknown')
      assert.ok(r.byId.P1.evidence.includes(`rename the branch to include the ID if it has no open ${noun} yet; otherwise fill the Branch cell`), r.byId.P1.evidence)
    })
  }

  test('a stacked row merged only through its child is unknown under git only and is not written', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1, [['a.txt', 'a']])
    await fx.branch(P2, [['b.txt', 'b']], P1)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p2', P2)
    await fx.pushMain()
    const text = listText([['P1', 'First', 'in progress'], ['P2', 'Second', 'in progress', '', 'P1']])
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'unknown')
    assert.equal(r.byId.P2.confidence, 'certain')
    const after = r.after()
    assert.match(after, /\| P1\s+\| First\s+\| in progress \|/)
    assert.match(after, /\| P2\s+\| Second\s+\| merged\s+\|/)
  })

  test('a row another row needs, merged into that branch by a merge commit, is only likely', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P2, [['b.txt', 'b']])
    await fx.branch(P1, [['a.txt', 'a']])
    await fx.g('checkout', '-q', P2)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p1 into p2', P1)
    await fx.g('push', '-q', 'origin', P2)
    await fx.g('checkout', '-q', 'main')
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p2', P2)
    await fx.pushMain()
    const text = listText([['P1', 'First', 'in progress'], ['P2', 'Second', 'in progress', '', 'P1']])
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'likely')
    assert.match(r.byId.P1.evidence, /P2 needs this row/)
    assert.match(r.after(), /\| P1\s+\| First\s+\| in progress \|/)
  })

  test('a rebase merge is likely', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1, [['a.txt', 'a'], ['b.txt', 'b']])
    await fx.commit('other.txt', 'other')
    await fx.g('cherry-pick', `${P1}~2..${P1}`)
    await fx.pushMain()
    const r = await check(fx, listText([['P1', 'First', 'in progress']]))
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'likely')
    assert.match(r.byId.P1.evidence, /equivalent patch/)
  })

  test('a squash merge is likely', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1, [['a.txt', 'a'], ['b.txt', 'b']])
    await fx.g('merge', '-q', '--squash', P1)
    await fx.g('commit', '-q', '-m', 'squashed p1')
    await fx.pushMain()
    const r = await check(fx, listText([['P1', 'First', 'in progress']]))
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'likely')
    assert.match(r.byId.P1.evidence, /squash/)
  })

  test('an unmerged branch on origin stays in progress', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const r = await check(fx, listText([['P1', 'First', 'in progress']]))
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'certain')
  })

  test('a branch whose same-name upstream has gone from origin is unknown', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.g('push', '-q', 'origin', '--delete', P1)
    const r = await check(fx, listText([['P1', 'First', 'in progress']]))
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.confidence, 'unknown')
    assert.match(r.byId.P1.evidence, /not on origin, so it may have been merged or dropped/)
  })

  test('merged and dropped rows are never changed', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.branch(P2)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p2', P2)
    await fx.pushMain()
    const text = listText([['P1', 'First', 'merged'], ['P2', 'Second', 'dropped']])
    const r = await check(fx, text, { args: ['--git-only', '--no-fetch', '--write'] })
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P2.suggested, 'dropped')
    assert.equal(r.after(), text)
  })

  test('an unknown State is reported and never written', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const text = listText([['P1', 'First', 'wip']])
    const r = await check(fx, text, { args: ['--git-only', '--no-fetch', '--write'] })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.confidence, 'unknown')
    assert.match(r.byId.P1.evidence, /unknown State "wip"/)
    assert.equal(r.after(), text)
  })

  // ---------------------------------------------------------------- the PR cell

  for (const [label, url] of [
    ['https', 'https://github.com/acme/widgets.git'],
    ['scp-style ssh', 'git@github.com:acme/widgets.git'],
  ]) {
    test(`the PR cell is filled from a refs/pull ref (${label} origin)`, async (t) => {
      const fx = await fixture(t)
      await fx.hostedOrigin(url)
      await fx.branch(P1)
      await fx.g('push', '-q', 'origin', `${await fx.tip(P1)}:refs/pull/7/head`)
      const r = await check(fx, listText([['P1', 'First', 'in progress']]))
      assert.equal(r.status, 0, r.stderr)
      assert.equal(r.byId.P1.prCell, '[#7](https://github.com/acme/widgets/pull/7)')
    })
  }

  test('an mr-list gets an MR link from a refs/merge-requests ref', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://gitlab.example.com/group/sub/repo.git')
    await fx.branch(P1)
    await fx.g('push', '-q', 'origin', `${await fx.tip(P1)}:refs/merge-requests/3/head`)
    const r = await check(fx, listText([['P1', 'First', 'in progress']], { mr: true }), { name: 'mr-list.md' })
    assert.equal(r.byId.P1.prCell, '[!3](https://gitlab.example.com/group/sub/repo/-/merge_requests/3)')
  })

  test('a filled PR cell is left alone, and an unmatched ref leaves the cell empty', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    await fx.branch(P2)
    await fx.g('push', '-q', 'origin', `${await fx.tip(P1)}:refs/pull/7/head`)
    const r = await check(fx, listText([['P1', 'First', 'in progress', '[#1](https://example.com/1)'], ['P2', 'Second', 'in progress']]))
    assert.equal(r.byId.P1.prCell, null)
    assert.equal(r.byId.P2.prCell, null)
  })

  // ---------------------------------------------------------------- writing

  test('--write changes only the expected cells, re-pads the table and keeps CRLF', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    await fx.branch(P2)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p2', P2)
    await fx.pushMain()
    await fx.g('push', '-q', 'origin', `${await fx.tip(P1)}:refs/pull/9/head`)
    const before = ['# T PR list', '', 'Format: x', '']
    const after = ['', 'Notes: a | in a line that is not a table', '']
    const rows = [
      ['P1', 'First', 'planned', '', '', ''],
      ['P2', 'Second thing', 'in progress', '', 'P1', ''],
      ['P3', 'Third', 'merged', '[#1](https://example.com/x/1)', '', ''],
    ]
    const r = await check(fx, listText(rows, { eol: '\r\n', before, after }), { args: ['--git-only', '--no-fetch', '--write'] })
    assert.equal(r.status, 0, r.stderr)
    const head = ['ID', 'Summary', 'State', 'PR', 'Needs', 'Plan']
    const expectedRows = [
      ['P1', 'First', 'in progress', '[#9](https://github.com/acme/widgets/pull/9)', '', ''],
      ['P2', 'Second thing', 'merged', '', 'P1', ''],
      ['P3', 'Third', 'merged', '[#1](https://example.com/x/1)', '', ''],
    ]
    const expected = [...before, ...padded(head, expectedRows), ...after].join('\r\n') + '\r\n'
    assert.equal(r.after(), expected)
  })

  test('--write keeps an aligned separator row and changes only the changed cells', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.g('merge', '-q', '--no-ff', '-m', 'merge p1', P1)
    await fx.pushMain()
    const text = [
      '| ID | Summary | State | PR | Needs | Plan |',
      '| :-- | --- | :-: | --- | --- | --- |',
      '| P1 | First  | in progress |  |  |  |',
      '| P2 | Second | planned | | | |',
      '',
    ].join('\n')
    const r = await check(fx, text, { args: ['--git-only', '--no-fetch', '--write'] })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.after(), text.replace('| in progress |', '| merged |'))
  })

  test('--write never loses text from a row whose cells do not match the header', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.branch(P2)
    const extra = '| P2 | Read a|b | planned |  |  | plan |'
    const open = '| P3 | Third | planned |  |  | the last cell'
    const text = listText([['P1', 'First', 'planned']], { after: [extra, open] })
    const r = await check(fx, text, { args: WRITE })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.after(), text.replace('| First | planned |', '| First | in progress |'))
    assert.equal(r.byId.P2.confidence, 'unknown')
    assert.match(r.byId.P2.evidence, /7 cells.*6 columns/)
    assert.equal(r.byId.P2.written, false)
    assert.equal(r.byId.P3.confidence, 'unknown')
  })

  test('an open PR outranks a merged one from the same branch', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.hostedOrigin('https://github.com/acme/app.git')
    const prs = [
      { number: 4, url: 'https://github.com/acme/app/pull/4', state: 'MERGED', baseRefName: 'main' },
      { number: 9, url: 'https://github.com/acme/app/pull/9', state: 'OPEN', baseRefName: 'main' },
    ]
    const r = await check(fx, listText([['P1', 'First', 'in progress']]), {
      args: ['--no-fetch', '--write'],
      env: { PR_LIST_CHECK_GH: STUB, STUB_OUT: JSON.stringify(prs) },
    })
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.byId.P1.prCell, '[#9](https://github.com/acme/app/pull/9)')
  })

  test('the report cites a merge request with ! in an MR list', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    await fx.hostedOrigin('https://gitlab.com/acme/app.git')
    const mrs = [{ iid: 7, web_url: 'https://gitlab.com/acme/app/-/merge_requests/7', state: 'opened', target_branch: 'main' }]
    const r = await check(fx, listText([['P1', 'First', 'in progress']], { mr: true }), {
      name: 'mr-list.md',
      args: ['--no-fetch'],
      env: { PR_LIST_CHECK_GLAB: STUB, STUB_OUT: JSON.stringify(mrs) },
    })
    assert.match(r.byId.P1.evidence, /glab: !7 is open/)
  })

  test('without --write the file is not touched', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const text = listText([['P1', 'First', 'planned']])
    const r = await check(fx, text)
    assert.equal(r.byId.P1.suggested, 'in progress')
    assert.equal(r.after(), text)
  })

  test('a file changed during the run exits 2 and writes nothing', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const text = listText([['P1', 'First', 'planned']])
    const r = await check(fx, text, { args: ['--git-only', '--no-fetch', '--write'], env: { PR_LIST_CHECK_TEST_APPEND: '\nA late edit.\n' } })
    assert.equal(r.status, 2)
    assert.equal(r.json.fileChanged, true)
    assert.equal(r.after(), `${text}\nA late edit.\n`)
  })

  // ---------------------------------------------------------------- the plain report and errors

  test('the default report is one line per row and a summary', async (t) => {
    const fx = await fixture(t)
    await fx.branch(P1)
    const file = join(fx.dir, 'pr-list.md')
    writeFileSync(file, listText([['P1', 'First', 'planned'], ['P2', 'Second', 'planned']]))
    const r = await run(process.execPath, [SCRIPT, file, '--repo', fx.work, '--git-only', '--no-fetch'], { env: fx.env })
    assert.equal(r.status, 0, r.stderr)
    const lines = r.stdout.trim().split('\n')
    assert.match(lines[0], /^P1: planned -> in progress \(certain\): branch /)
    assert.match(lines[1], /^P2: planned -> planned \(certain\)/)
    assert.match(lines[2], /^2 rows: /)
  })

  test('errors exit 1: no table, no State column, not a repository, bad states.json', async (t) => {
    const fx = await fixture(t)
    const noTable = await check(fx, '# Nothing here\n')
    assert.equal(noTable.status, 1)
    assert.match(noTable.stderr, /no Markdown table/)
    const noState = await check(fx, '| ID | Summary |\n| --- | --- |\n| P1 | x |\n')
    assert.equal(noState.status, 1)
    assert.match(noState.stderr, /no State column/)

    const elsewhere = mkdtempSync(join(tmpdir(), 'pr-list-nogit-'))
    t.after(() => rmSync(elsewhere, { recursive: true, force: true, maxRetries: 5 }))
    const file = join(elsewhere, 'pr-list.md')
    writeFileSync(file, listText([['P1', 'x', 'planned']]))
    const notRepo = await run(process.execPath, [SCRIPT, file, '--git-only'], { cwd: elsewhere, env: { ...fx.env, GIT_CEILING_DIRECTORIES: elsewhere } })
    assert.equal(notRepo.status, 1)
    assert.match(notRepo.stderr, /not inside a git repository/)

    const skill = join(elsewhere, 'skill')
    mkdirSync(join(skill, 'scripts'), { recursive: true })
    copyFileSync(SCRIPT, join(skill, 'scripts', 'check.mjs'))
    writeFileSync(join(skill, 'states.json'), '{"not": "an array"}')
    const bad = await run(process.execPath, [join(skill, 'scripts', 'check.mjs'), file, '--repo', fx.work], { env: fx.env })
    assert.equal(bad.status, 1)
    assert.match(bad.stderr, /states\.json/)
  })

  // ---------------------------------------------------------------- forge paths, through a stub CLI

  function stubEnv(fx, tool, out, extra = {}) {
    const log = join(fx.dir, 'forge.log')
    const key = tool === 'gh' ? 'PR_LIST_CHECK_GH' : 'PR_LIST_CHECK_GLAB'
    return { env: { [key]: STUB, STUB_LOG: log, STUB_OUT: JSON.stringify(out), ...extra }, log }
  }

  test('gh: a merged PR is certain whatever its target, and the PR cell comes from the forge', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    const { env, log } = stubEnv(fx, 'gh', [{ number: 12, url: 'https://github.com/acme/widgets/pull/12', state: 'MERGED', baseRefName: 'release/1', headRefName: P1 }])
    const r = await check(fx, listText([['P1', 'First', 'in progress']]), { args: ['--no-fetch'], env })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'merged')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.match(r.byId.P1.evidence, /release\/1/)
    assert.equal(r.byId.P1.prCell, '[#12](https://github.com/acme/widgets/pull/12)')
    const calls = readFileSync(log, 'utf8')
    assert.match(calls, /auth status --hostname github\.com/)
    assert.match(calls, new RegExp(`pr list --head ${P1} --state all --limit 100 --json [^ ]+ --repo github\\.com/acme/widgets`))
  })

  test('gh: an open PR keeps the row in progress, and a closed one drops it', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    const open = stubEnv(fx, 'gh', [{ number: 4, url: 'https://github.com/acme/widgets/pull/4', state: 'OPEN', baseRefName: 'main' }])
    const a = await check(fx, listText([['P1', 'First', 'in progress']]), { args: ['--no-fetch'], env: open.env })
    assert.equal(a.byId.P1.suggested, 'in progress')
    const closed = stubEnv(fx, 'gh', [{ number: 4, url: 'https://github.com/acme/widgets/pull/4', state: 'CLOSED', baseRefName: 'main' }])
    const b = await check(fx, listText([['P1', 'First', 'in progress']]), { args: ['--no-fetch', '--write'], env: closed.env })
    assert.equal(b.byId.P1.suggested, 'dropped')
    assert.equal(b.byId.P1.confidence, 'certain')
    assert.match(b.after(), /\| dropped /)
  })

  test('glab: a closed MR drops the row and the cell uses the MR style', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://gitlab.example.com/group/repo.git')
    await fx.branch(P1)
    const { env, log } = stubEnv(fx, 'glab', [{ iid: 5, web_url: 'https://gitlab.example.com/group/repo/-/merge_requests/5', state: 'closed', target_branch: 'main' }])
    const r = await check(fx, listText([['P1', 'First', 'in progress']], { mr: true }), { args: ['--no-fetch'], env, name: 'mr-list.md' })
    assert.equal(r.status, 0, r.stderr)
    assert.equal(r.byId.P1.suggested, 'dropped')
    assert.equal(r.byId.P1.confidence, 'certain')
    assert.equal(r.byId.P1.prCell, '[!5](https://gitlab.example.com/group/repo/-/merge_requests/5)')
    assert.match(readFileSync(log, 'utf8'), new RegExp(`mr list --source-branch ${P1} --all --output json --per-page 100`))
  })

  test('--git-only never calls the forge CLI', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    const { env, log } = stubEnv(fx, 'gh', [])
    await check(fx, listText([['P1', 'First', 'in progress']]), { env })
    assert.throws(() => readFileSync(log, 'utf8'), /ENOENT/)
  })

  test('a missing CLI prints the install hint; a signed-out one prints the login command', async (t) => {
    const fx = await fixture(t)
    await fx.hostedOrigin('https://github.com/acme/widgets.git')
    await fx.branch(P1)
    await fx.g('push', '-q', 'origin', '--delete', P1)
    const text = listText([['P1', 'First', 'in progress']])
    const missing = await check(fx, text, { args: ['--no-fetch'], env: { PR_LIST_CHECK_GH: join(fx.dir, 'no-such-gh') } })
    assert.equal(missing.byId.P1.confidence, 'unknown')
    const hints = missing.json.installHints.join('\n')
    assert.match(hints, /https:\/\/cli\.github\.com\//)
    assert.match(hints, /https:\/\/github\.com\/cli\/cli#installation/)
    if (process.platform === 'win32') assert.match(hints, /winget install --exact --id GitHub\.cli/)
    if (process.platform === 'darwin') assert.match(hints, /brew install gh/)

    const signedOut = await check(fx, text, { args: ['--no-fetch'], env: { PR_LIST_CHECK_GH: STUB, STUB_AUTH: 'fail' } })
    assert.match(signedOut.json.installHints.join('\n'), /gh auth login/)
  })
})
