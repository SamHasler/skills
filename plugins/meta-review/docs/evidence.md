# Evidence

<!-- toc: none -->

What the skill's defaults and rules were built from: measured figures and the runs behind them, from
one team's repositories between August and November 2026. Ticket ids, merge request numbers, branch
names, SHAs and file names are left out. The skill's files call their defaults a starting point; the
figures here say where each starting point came from, and how thin the evidence is. Your own
`outcome.md` files, and the `outcome-summary.md` that `score-judges.mjs summary` writes from them,
replace all of it as they accumulate.

## The Quick default

The published Quick default is `code-review`, `cohesion` and `complexity`, plus `blind-spots` when the
project has a `blind-spots.md`. The panel it came from was larger, and included a repository's own
review command and a commit-message skill that the published skill cannot offer.

- Across the first ten settled runs, `complexity` and `cohesion` were among the three
  judges with the most credited fixes per 100k tokens. The third was the repository's own review
  command.
- `code-review` was the only judge in those runs to raise an issue that was later found in
  production.
- The commit-message judges never repeated another judge's finding, by construction, so they were
  close to free signal on any panel with a commit message.
- `blind-spots` is the one judge whose brief grows from run to run, so it was kept on although its
  measured detection rate was the lowest of the code judges.

[`outcome-summary.seed.md`](../skills/meta-review/data/outcome-summary.seed.md) in the skill's `data/` folder holds the anonymised per-run figures, restricted to the
judges the published skill can offer.

## The prompt-judge comparison

One run compared seven prompts over the same commit, to see whether asking about several concerns at
once beats asking about each separately.

- **Narrowing to one concern found more, not less.** A prompt naming three concerns found 10; its
  single-concern children found 10, 9 and 9, each within a third of the space. Every finding that only
  one arm reached came from a narrow arm.
- **"Readability" had the highest yield** of the single words: most findings, most of them unique, and
  the cheapest arm.
- **Compound concerns underperformed their parts.** "coupling/cohesion" as one phrase found 7; split,
  coupling found 9 and cohesion 8, and between them raised three the compound missed.
- **Asking for conventional-comment prefixes was worth about 3 findings** and cost nothing. Having to
  choose between `issue`, `suggestion`, `nitpick`, `question` and `praise` appears to license the
  low-severity end, which otherwise goes unvoiced.

One run, one commit: enough to choose the standing prompt judges, not enough to rank them.

## Running a fan-out reviewer's parts separately

Measured on a two-axis reviewer: 174,642 tokens split into two single-axis agents, against 181,345 for
the same skill fanning out from the main session. The difference is noise. In the same run one axis
died on a rate limit while the other had already written its file; under the skill's own fan-out both
would have been lost.

## Reviewing a superseded commit

Two runs reviewed a commit that had already been replaced:

- In another team's repository, ten judges reviewed a commit on an open merge request for about 1M
  tokens. The target branch already held a commit with the same author, title and stat, and
  `git cherry` marked it as upstream. The headline defect had been live on the target branch
  throughout.
- A dry run of this skill reviewed a commit that a commit with the same author and title had
  superseded four days earlier. The real defects the panel found were already fixed in the merged
  version.

## A disagreement that a written rule settled

On a run with no ticket, one judge flagged two rationale comments in a test as breaking the
repository's written rule that the reason for a surprising test choice goes in the commit message.
Two other judges had praised the same comments. Synthesis held the cluster as an unresolved
disagreement; the author then asked for it to be fixed, because the rule named that exact case. The
rule that a written rule settles a disagreement, now in `recommend-or-hold.md`, came from this run.

## A skill's rule that settled a disagreement

Of 44 runs with recorded outcomes, up to December 2026, five disagreements turned on a rule in a
skill that a judge cited rather than a repository rule:

- In two, the skill's rule covered the point, no repository rule did, and the author made the fix
  the skill's rule supports. Synthesis had held one of them as unresolved.
- In two more, one point raised in two rounds, the skill's rule pulled against the repository's rule
  on code comments, which the skill itself defers to. The author took neither side's fix.
- In the fifth, synthesis settled the disagreement on the skill's rule although a repository rule
  said the opposite. The change was abandoned, so there is no outcome.

The first two are why a skill's rule now settles a disagreement. The other three are why it gives
way to the repository's.
||||||| parent of 06c6f54 (Recommend commit-message comments that ask for a missing reason)

## Comments asking for a missing reason

Of 44 runs with recorded outcomes, up to December 2026:

- One commit-message comment asking for a missing reason was held because a reader could infer the
  reason and the ticket recorded it. The author fixed it anyway.
- None was held on those grounds and rightly left alone.
- Three more were held on other grounds and not fixed. In one the message already gave the reason;
  in another the comment's premise was wrong.
- Four that synthesis recommended were all fixed.

The first two are why such a comment is now recommended. The third is why a message that already
states the reason, and a proposed reason that is wrong, still hold it.

## Judges that invoked a skill

On one run, a judge called `code-review` from a subagent through the Skill tool. The skill forked into
the session's launch directory and reviewed unrelated uncommitted files, which the judge noticed and
discarded. Another judge called a personal slash command and got a launch stub. Both had to be re-run.
Pasting the command's text into the prompt worked first time. `code-review` called from the main
session expanded inline instead of forking, so that judge ran on the session's own model after it had
read every other judge's digest. The `meta-review-judge` agent definition, and passing briefs by path,
came from this run.
