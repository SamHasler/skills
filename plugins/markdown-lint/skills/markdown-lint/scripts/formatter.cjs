/**
 * Output formatter — a plain grouped report built on
 * markdownlint's structured results.
 *
 * Grouped by file, then ordered by line, because a reader fixing a document
 * works down it once. Within a line, findings keep the order the rules ran in;
 * that is arbitrary but stable, which is what a golden-file test needs.
 *
 * Severity comes from markdownlint natively — a rule configured as `"warning"`
 * arrives with `severity: "warning"` and does not affect the exit code. INFO is
 * not a markdownlint severity; a rule that wants it is configured as a warning
 * and named so its intent is obvious.
 */
'use strict';

const outputFormatter = (options) => {
  const { results, logMessage } = options;

  const byFile = new Map();
  for (const e of results) {
    if (!byFile.has(e.fileName)) byFile.set(e.fileName, []);
    byFile.get(e.fileName).push(e);
  }

  let errors = 0;
  let warnings = 0;

  // Deliberately "with findings", not "linted": a formatter only receives
  // results, so it cannot know how many files were examined. A linted
  // count would have to be guessed from this data.
  if (byFile.size === 0) {
    logMessage('markdown-lint: no findings');
  } else {
    logMessage(`markdown-lint: ${byFile.size} file(s) with findings`);
  }

  for (const fileName of [...byFile.keys()].sort()) {
    logMessage('');
    logMessage(fileName);
    const rows = byFile.get(fileName).sort((a, b) => a.lineNumber - b.lineNumber);
    for (const e of rows) {
      const warn = e.severity === 'warning';
      if (warn) warnings++;
      else errors++;
      const sev = warn ? 'WARN ' : 'ERROR';
      const alias = e.ruleNames[1] || e.ruleNames[0];
      logMessage(
        `  ${String(e.lineNumber).padEnd(5)} ${sev}  ${alias.padEnd(26)} ${e.errorContext || ''}`,
      );
      if (e.errorDetail) logMessage(`        ${e.errorDetail}`);
    }
  }

  logMessage('');
  logMessage(`${errors + warnings} finding(s): ${errors} error, ${warnings} warn`);
  return Promise.resolve();
};

module.exports = outputFormatter;
