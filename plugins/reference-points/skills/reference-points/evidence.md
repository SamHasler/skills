# Evidence

<!-- toc: none -->

Measured results behind the skill's rules, from runs in November 2026. The harness, fixture and grader are in the repository's [`evals/reference-points-briefs-and-files`](../../../../evals/reference-points-briefs-and-files/README.md) folder.

## Briefs and files

The "Briefs and files" rule says that question, option and step codes, and paraphrases that point back to them, stay out of subagent briefs and out of files. The evaluation ran real two-turn `claude -p` sessions on `claude-opus-5-5`, with the plugin version under test loaded through `--plugin-dir` and any installed copy disabled. The first turn asks for a plan and the decisions it needs; the second accepts every recommendation, hands an investigation to a subagent and has the agent write `PLAN.md`.

| Version                             | Runs | Question or step codes in the plan | Option codes in the plan | Codes or chat references in the brief |
| ----------------------------------- | ---- | ---------------------------------- | ------------------------ | ------------------------------------- |
| 0.2.2                               | 3    | 3                                  | 2                        | 0                                     |
| 0.2.3 before options were chat only | 4    | 0                                  | 2                        | 0                                     |
| 0.2.3                               | 3    | 0                                  | 0                        | 0                                     |

- **Files.** Under 0.2.2, agents copied question, step and option codes into the plan's decisions, where they meant nothing to a reader of the plan. The "Briefs and files" section removed the question and step codes. Option codes remained until the code table listed options as chat only.
- **Briefs are not measured.** Every brief in every run stated the substance, under every version. The leak into briefs that prompted the rule happened in long real sessions, which a two-turn run does not reproduce.
- **An earlier simulated run**, with subagents playing the main agent, agreed on files and also showed clean briefs under every version.
- **Flagged phrases needed reading.** Every chat-reference hit in a plan was "the first step below", meaning the plan's own list.

The runs are few, so the table shows that the rule changed what the agent wrote, not how often a leak happens.
