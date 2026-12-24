#!/usr/bin/env node
// Link a checkout's installed node_modules folders into a review worktree, so that judges can read
// the source of the libraries the reviewed code uses, and remove the links again before the worktree
// is removed. See ../SKILL.md, step 1, "Dependencies in a review worktree".
//
//   node link-dependencies.mjs link <checkout> <review worktree> <fixed point> <sha> [--out <file>]
//   node link-dependencies.mjs unlink <review worktree>
//
// link: every lockfile in the tree of <sha> (package-lock.json, npm-shrinkwrap.json, yarn.lock,
// pnpm-lock.yaml) names a folder. Only the folders that govern a file the reviewed diff changes are
// considered: each file in `git diff --name-only <fixed point> <sha>` belongs to the deepest folder
// at or above it that holds a lockfile at <sha>. Other folders are neither linked nor listed. When a
// considered folder in <checkout> holds an installed node_modules, and the checkout's lockfile has
// the same content as the lockfile at <sha>, the node_modules is linked into the same folder of
// <review worktree>. A folder whose lockfile differs is skipped: its installed packages may not be
// the versions the reviewed code was written against. The content is the same when the bytes are
// identical, or when git's own line-ending conversion makes them so.
//
// --out writes {"where":"worktree","linked":[<folder>...],"skipped":[{"folder","reason"}...]} to
// <file>, creating its folder: the run folder's dependencies.json, which write-front-matter.mjs
// copies into meta-review.md (../run-files.md, section `meta-review.md`). A folder that could not
// be linked is listed there as skipped, with the error as its reason.
//
// unlink: removes every node_modules link beside any lockfile in the tree of the review worktree's
// HEAD (a junction on Windows, a symbolic link elsewhere), whether or not link considered that
// folder. Only the link is removed, never anything it points to, so that `git worktree remove`
// cannot reach the checkout's packages through it. A node_modules that is a real folder is left in
// place and reported.
//
// Prints JSON: for link, the --out object, but with failed links in `errors` rather than `skipped`.
// Exit codes: 0 done, whatever was skipped; 1 a link could not be made or removed; 2 usage error.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const LOCKFILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml']);

function usage(message) {
  if (message) console.error(message);
  console.error('usage: link-dependencies.mjs link <checkout> <review worktree> <fixed point> <sha> [--out <file>]');
  console.error('       link-dependencies.mjs unlink <review worktree>');
  process.exit(2);
}

function git(cwd, args, encoding = 'utf8') {
  const r = spawnSync('git', args, { cwd, encoding, maxBuffer: 1 << 30 });
  if (r.status !== 0) {
    const err = Buffer.isBuffer(r.stderr) ? r.stderr.toString('utf8') : r.stderr;
    throw new Error(`git ${args.join(' ')}: ${(err || '').trim()}`);
  }
  return r.stdout;
}

// Folders, relative to the repository root with forward slashes ('.' for the root), that hold a
// lockfile in the tree of <rev>. A folder with two lockfiles is listed once, with the first.
function lockfileFolders(repo, rev) {
  const folders = new Map();
  for (const file of git(repo, ['ls-tree', '-r', '--name-only', '-z', rev]).split('\0')) {
    if (!file || !LOCKFILES.has(path.posix.basename(file))) continue;
    const folder = path.posix.dirname(file);
    if (!folders.has(folder)) folders.set(folder, file);
  }
  return folders;
}

// The lockfile folders that govern at least one file changed between <from> and <to>: for each
// changed file, the deepest folder at or above it that holds a lockfile.
function governingFolders(folders, changedFiles) {
  const governing = new Set();
  for (const file of changedFiles) {
    let dir = path.posix.dirname(file);
    for (;;) {
      if (folders.has(dir)) {
        governing.add(dir);
        break;
      }
      if (dir === '.') break;
      dir = path.posix.dirname(dir);
    }
  }
  return governing;
}

function changedFiles(repo, from, to) {
  return git(repo, ['diff', '--name-only', '-z', from, to]).split('\0').filter(Boolean);
}

const onDisk = (root, rel) => path.join(root, ...rel.split('/').filter((p) => p !== '.'));

function lstat(p) {
  try {
    return fs.lstatSync(p);
  } catch {
    return null;
  }
}

function sameContent(checkout, worktree, sha, lockfile) {
  const local = fs.readFileSync(onDisk(checkout, lockfile));
  const committed = git(worktree, ['cat-file', 'blob', `${sha}:${lockfile}`], 'buffer');
  if (local.equals(committed)) return true;
  // The working tree may hold the same content with other line endings (core.autocrlf). hash-object
  // applies the same conversion git would apply on commit, so equal hashes mean equal content.
  const stored = git(worktree, ['rev-parse', `${sha}:${lockfile}`]).trim();
  const wouldStore = git(checkout, ['hash-object', '--', lockfile]).trim();
  return stored === wouldStore;
}

function link(checkout, worktree, fixedPoint, sha) {
  checkout = path.resolve(checkout);
  worktree = path.resolve(worktree);
  if (checkout === worktree) usage('the checkout and the review worktree are the same folder');
  const linked = [];
  const skipped = [];
  const errors = [];
  const folders = lockfileFolders(worktree, sha);
  const governing = governingFolders(folders, changedFiles(worktree, fixedPoint, sha));
  for (const [folder, lockfile] of folders) {
    if (!governing.has(folder)) continue;
    const target = path.join(onDisk(checkout, folder), 'node_modules');
    const linkPath = path.join(onDisk(worktree, folder), 'node_modules');
    const installed = lstat(target);
    if (!installed || !(installed.isDirectory() || installed.isSymbolicLink())) {
      skipped.push({ folder, reason: 'not installed in the checkout' });
      continue;
    }
    if (!fs.existsSync(onDisk(checkout, lockfile))) {
      skipped.push({ folder, reason: `${path.posix.basename(lockfile)} missing in the checkout` });
      continue;
    }
    if (!sameContent(checkout, worktree, sha, lockfile)) {
      skipped.push({ folder, reason: `${path.posix.basename(lockfile)} differs from ${sha}` });
      continue;
    }
    if (!fs.existsSync(path.dirname(linkPath))) {
      skipped.push({ folder, reason: 'folder missing in the review worktree' });
      continue;
    }
    if (lstat(linkPath)) {
      skipped.push({ folder, reason: 'node_modules already present in the review worktree' });
      continue;
    }
    try {
      // 'junction' makes a directory junction on Windows, which needs no extra privilege; elsewhere
      // the type is ignored and a symbolic link is made.
      fs.symlinkSync(fs.realpathSync(target), linkPath, 'junction');
      linked.push(folder);
    } catch (e) {
      errors.push({ folder, error: e.message });
    }
  }
  return { where: 'worktree', linked, skipped, errors };
}

function writeOut(file, result) {
  const recorded = {
    where: result.where,
    linked: result.linked,
    skipped: [...result.skipped, ...result.errors.map(({ folder, error }) => ({ folder, reason: `link failed: ${error}` }))],
  };
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(recorded, null, 2) + '\n');
}

// Removes the link itself. unlink removes a symbolic link or a junction without following it; on
// Windows, a directory link that unlink refuses is removed with rmdir, which also never follows it
// and fails on a real folder. Nothing here removes recursively.
function removeLink(p) {
  try {
    fs.unlinkSync(p);
  } catch (e) {
    if (e.code !== 'EPERM' && e.code !== 'EISDIR') throw e;
    fs.rmdirSync(p);
  }
}

function unlink(worktree) {
  worktree = path.resolve(worktree);
  const unlinked = [];
  const notLinks = [];
  const errors = [];
  for (const folder of lockfileFolders(worktree, 'HEAD').keys()) {
    const linkPath = path.join(onDisk(worktree, folder), 'node_modules');
    const st = lstat(linkPath);
    if (!st) continue;
    if (!st.isSymbolicLink()) {
      notLinks.push({ folder, reason: 'node_modules is a real folder; left in place' });
      continue;
    }
    try {
      removeLink(linkPath);
      unlinked.push({ folder });
    } catch (e) {
      errors.push({ folder, error: e.message });
    }
  }
  return { unlinked, notLinks, errors };
}

const [command, ...args] = process.argv.slice(2);
const rest = [];
let out = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') {
    out = args[++i];
    if (out === undefined) usage('--out needs a file');
  } else if (args[i].startsWith('--')) usage(`unknown option ${args[i]}`);
  else rest.push(args[i]);
}
if (out !== null && command !== 'link') usage('--out goes with link only');
let result;
try {
  if (command === 'link' && rest.length === 4) {
    result = link(...rest);
    if (out !== null) writeOut(out, result);
  }
  else if (command === 'unlink' && rest.length === 1) result = unlink(rest[0]);
  else usage();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.errors.length ? 1 : 0);
