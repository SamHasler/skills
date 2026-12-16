---
name: auto-meta-review
description: Sets a standing trigger for the rest of the session — run the `meta-review` skill in auto mode at a set point, by default after the gates pass and a commit is made, before handing the commit to the user. Does not review anything itself. Invoke at the start of a session, or from a standing instruction or another skill; arguments set when the trigger fires and the round cap.
---

# Auto meta-review

This skill sets a trigger and nothing else. Invoking it reviews nothing.

## The trigger

From now until the session ends, whenever the trigger below fires, **invoke the `meta-review` skill
with `auto` in its arguments**, plus any cap or other setting from this skill's arguments. Invoke it
each time; never run a round from `meta-review` text already in context, because a fresh invocation
reads the current files. Installed from the `meta-review` plugin, the skill is named
`meta-review:meta-review`.

Keep applying the trigger for the rest of the session, including after compaction. The arguments
this skill was invoked with are the settings; if they are no longer visible, invoke this skill again
with the same arguments.

## Arguments

Read the arguments as free text. With none, use the defaults.

| Setting           | Default                                                                                        | Alternatives                                                                                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When it fires     | after the gates pass and the commit is made, before the commit is handed to the user           | `after user review`: hand the commit to the user first, and fire on their go signal; also fire after the user's review asks for changes, or after human reviewers' comments are addressed, before pushing |
| Round cap         | 5                                                                                              | `cap=<n>`; passed to `meta-review` as `auto cap=<n>`                                                                                                                                                      |
| First-round panel | as `meta-review` chooses: quick, or the `message` group alone for a small refactor or rename   | a named panel, passed to `meta-review`                                                                                                                                                                    |
| Separate work     | listed in the handover; where the harness can start child sessions, the user is asked per item | `separate work: subagent`, when child sessions are not available                                                                                                                                          |
| Throttling        | on, unless the user's standing instructions turn it off                                        | `no throttling` or `with throttling`, passed to `meta-review`                                                                                                                                             |
| Handover format   | a table of rounds, printed by a script                                                         | `comment tables`: a comment table for each round; passed to `meta-review`                                                                                                                         |

Pass every setting other than the timing on to `meta-review` in its arguments, after `auto`.

This skill starts no agents itself. Every agent `meta-review` starts, including a subagent for
separate work, is given its model from the tier table in `meta-review`'s `SKILL.md` ("Models").

## What stays with the session

The gates, the commit and its message follow the user's own instructions and commit-message skill:
`meta-review` in auto mode starts from an existing commit. The user squashes and pushes after the
handover.

When the trigger fires but the commit could still change — another commit below it in a stack whose
merge request is still open, for example — wait, and say why.

Confirm in one line that the trigger is set, with its settings, and carry on with the session's work.
