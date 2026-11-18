// Table-row helpers shared by the scripts that read a markdown table: link-comments.mjs,
// dispositions.mjs.

// The offsets of a table row's unescaped pipes that sit outside code spans.
export function pipesOf(line) {
  const pipes = [];
  let tick = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\') i++;
    else if (ch === '`') {
      let n = 1;
      while (line[i + n] === '`') n++;
      if (tick === 0) tick = n;
      else if (tick === n) tick = 0;
      i += n - 1;
    } else if (ch === '|' && tick === 0) pipes.push(i);
  }
  return pipes;
}

// A row's cells, trimmed. The leading pipe is optional and so is the trailing one.
export function cellsOfRow(line) {
  const text = line.trim();
  const pipes = pipesOf(text);
  const bounds = [...(pipes[0] === 0 ? [] : [-1]), ...pipes];
  if (bounds[bounds.length - 1] !== text.length - 1) bounds.push(text.length);
  const cells = [];
  for (let k = 0; k + 1 < bounds.length; k++) cells.push(text.slice(bounds[k] + 1, bounds[k + 1]).trim());
  return cells;
}
