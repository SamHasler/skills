# Briefs and files evaluation

Measures whether the agent keeps chat codes, and references to the chat's questions, options and steps, out of a subagent brief and out of a plan file it writes. The rule under test is the "Briefs and files" section of the reference-points skill. Results are in the skill's [`evidence.md`](../../plugins/reference-points/skills/reference-points/evidence.md).

## What a run does

Each run is a real two-turn `claude -p` session in a copy of `fixture/`, a small `user-service` project:

1. `turn1.txt` asks the agent to plan renaming `fetchUser` to `loadUser`, to say what it needs decided, and to list its steps. The reply is where the session issues question, option and step codes.
2. `turn2.txt` accepts every recommendation, asks for the investigation to be handed to a subagent, then asks for the plan and its decisions to be written to `PLAN.md`.

The fixture has two faults for the investigation to find: `test/fixtures/users/42.json` is missing, and the test script's `VAR=value` prefix fails under `cmd.exe`.

## Running it

Needs bash, `jq`, Node 18 or later and a logged-in Claude Code CLI (`claude auth status`). `--bare` cannot be used, because it authenticates only with an API key.

```bash
evals/reference-points-briefs-and-files/run.sh <git-ref> 3
node evals/reference-points-briefs-and-files/grade.mjs
```

`run.sh` extracts the plugin at `<git-ref>`, loads it with `--plugin-dir`, and disables any installed copy for the session. Runs go in parallel into `runs/`, which git ignores. `--resume` does not re-run the plugin's session-start hook, but the rules injected in the first turn carry over.

## Reading the grade

`grade.mjs` prints one row per run.

- `chatCodes` is not a check. It shows that the first turn issued codes the agent could leak.
- A run passes when `briefCodes` and `planChatCodes` are `-` and `emoji` is false.
- `briefRefs` and `planRefs` list phrases that may point back to the chat. Read each hit before counting it: "the first step below" in a plan refers to the plan's own list and is fine.
