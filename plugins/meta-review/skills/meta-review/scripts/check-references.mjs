#!/usr/bin/env node
// Before a run: does every path a judge's brief refers to exist? A brief read by path resolves its
// relative references against its own folder, and a missing file produces a review that looks
// normal, so this is checked before anything is dispatched. See ../SKILL.md, step 2.
//
//   node check-references.mjs <brief folder or SKILL.md> [<dependency folder> ...]
//
// Prints JSON: for each Markdown file in the given folders, the referenced paths that do not
// resolve against that file's folder. A path that does not resolve there but looks repository-
// relative (docs/..., src/...) is listed separately, as it may be meant for the repository.

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (!args.length) {
  console.error(
    "usage: check-references.mjs <brief folder or SKILL.md> [<dependency folder> ...]",
  );
  process.exit(2);
}
const folders = args.map((a) =>
  fs.existsSync(a) && fs.statSync(a).isFile() ? path.dirname(a) : a,
);

function markdownFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) markdownFiles(p, out);
    else if (e.name.endsWith(".md") && !e.name.endsWith(".bak")) out.push(p);
  }
  return out;
}

// Candidate paths: Markdown link targets, and backticked tokens that contain a folder and look like
// relative file paths. A bare file name in backticks (`outcome.md`) usually names an artefact the
// brief writes, not a file it reads, so it is not a candidate.
function references(text) {
  const links = new Set();
  const paths = new Set();
  for (const m of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g))
    links.add(m[1]);
  for (const m of text.matchAll(
    /`([^`\s]*\/[^`\s]+\.(?:md|mjs|js|ts|sh|ps1|json|ya?ml|txt))`/g,
  ))
    paths.add(m[1]);
  const keep = (r) =>
    !/^(?:[a-z]+:|\/|~|\$|[A-Za-z]:)/.test(r) && !/[*<>]/.test(r);
  return { links: [...links].filter(keep), paths: [...paths].filter(keep) };
}

const result = [];
const missingFolders = folders.filter((f) => !fs.existsSync(f));
for (const folder of folders.filter((f) => fs.existsSync(f))) {
  for (const file of markdownFiles(folder)) {
    const base = path.dirname(file);
    const missing = [];
    const maybeRepository = [];
    const { links, paths } = references(fs.readFileSync(file, "utf8"));
    const resolves = (ref) =>
      fs.existsSync(path.resolve(base, ref)) ||
      fs.existsSync(path.resolve(folder, ref));
    const firstDirInFolder = (ref) =>
      fs.existsSync(path.resolve(folder, ref.split("/")[0]));
    for (const ref of new Set([...links, ...paths])) {
      if (resolves(ref)) continue;
      if (links.includes(ref) || /^\.\.?\//.test(ref) || firstDirInFolder(ref))
        missing.push(ref);
      else maybeRepository.push(ref);
    }
    if (missing.length || maybeRepository.length)
      result.push({ file, missing, maybeRepository });
  }
}
console.log(
  JSON.stringify({ folders, missingFolders, unresolved: result }, null, 2),
);
process.exit(
  missingFolders.length || result.some((r) => r.missing.length) ? 1 : 0,
);
