# The handover as a table of rounds

<!-- toc: none -->

The default format for the first item of the handover (`after-review.md` section 8). Read it only
when the handover uses this format; the other format is in [`handover-comments.md`](handover-comments.md).

The handover opens with one table, one row per round of the run, oldest first, so the user sees how
the review went across the rounds without opening each one. A script prints it; the session does not
build it.

## Run the script

Pass the run folder of the last round. The script follows each round's `triage.md` back to round 1
(its "Previous round" line), and forward through `next_round`, so the earlier rounds need no
listing. Use `--absolute` when the table is pasted into chat, so each link is an absolute path that
does not depend on the session's working directory; leave it out for a table saved in a document
in the artefact root, where the links are relative to that folder.

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/meta-review/scripts/handover-table.mjs --absolute <run folder of the last round>
```

Several run folders, oldest first, replace the chain-following when the links between rounds are
missing. The command reads front matter and message files only and runs no git command, because a
round after the first reviews a synthetic squash commit that is not on the branch.

## Paste its output

Put the output under the searchable heading `# Meta Review Summary — <RUN_NAME>`, with the run
name of the last round (`SKILL.md` step 6), and paste it as it is. Do not retype a number, reorder a
column or add a row: the script reads the numbers from the run files, and a table edited by hand no
longer matches them. Everything else in the handover (questions, separate work, the Learning table
and what is asked) follows the table as `after-review.md` section 8 lists.

What was done about each comment is in each round's `triage.md`, which every number in the Triage
group links to. The table does not repeat it. A comment marked for the user is listed under the
questions, as before.

## What the table holds

| Group    | Columns                                                                                       |
| -------- | --------------------------------------------------------------------------------------------- |
| Commit   | Started (local time), Commit (short SHA reviewed), Message (subject line), Files/Added/Removed |
| Review   | Comments, Issues, Suggestions, Nits, Questions, Praise, Judges that completed                  |
| Triage   | Triage (comments triaged), Passed (before), Separate                                          |
| Outcomes | one column per outcome verdict, once outcome labelling has run                                |
| Cost     | Tokens, the round's total from `meta-review.md`                                              |

- **Message** is the subject line of the round's `squash-message.txt`, or of `original-message.txt`
  when the round has no squash message.
- **Judges** counts the judges whose status is `ok`: not those that failed, were stopped or were
  re-run.
- **Passed (before)** is the round's passed comments, with the number passed in an earlier round in
  brackets.
- Each number links to a section of one of the round's files, found by its heading and never by the
  title heading, whose anchor contains the run name. A count of 0 is not a link, and a section the
  file does not have gets a link to the file alone.
- A **blank** cell means the file the cell reads has not been made yet. A **?** means the file exists
  but the number is not recorded in it, as in a pending `outcome.md` or a run made before the field
  existed. A column group appears only when at least one round has the file it reads.
- A bold **Total** row follows when there is more than one round.
- A one-line key under the table explains the blank cell, the "?" and the brackets.

## When the script fails

The script exits with 1 and a message on standard error when a run folder does not exist or no round
has a file to read, and with 2 when it is called wrongly. On any failure, say in one line that the
table could not be made and why, then give the handover's first item as the per-round comment tables
in [`handover-comments.md`](handover-comments.md). Do not write the table by hand.
