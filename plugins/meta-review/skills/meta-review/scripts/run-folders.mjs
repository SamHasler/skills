// Finding the run folders under an artefact root, shared by score-judges.mjs and select-panel.mjs.

import fs from 'node:fs';
import path from 'node:path';

export function isRunFolder(dir, name) {
  // Old form meta-review-<sha>-<n>; new form meta-review-[<TICKET>-]<slug>-<sha>-<n>.
  if (/^meta-review-(?:[0-9a-f]+|.+-[0-9a-f]{7,40})-\d+$/.test(name)) return true;
  try {
    return fs.readdirSync(dir).some((f) => /^J\d+-.*\.md$/.test(f));
  } catch {
    return false;
  }
}

export function findRuns(root, out = []) {
  for (const e of fs.readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = path.join(root, e.name);
    if (isRunFolder(p, e.name)) out.push(p);
    else findRuns(p, out);
  }
  return out;
}

// The run id: the run folder's name without the meta-review- prefix (ticket or slug, SHA, round).
export const runIdOf = (dir) => path.basename(dir).replace(/^meta-review-/, '');
