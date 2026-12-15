---
"meta-review": minor
---

Auto mode's handover now ends by saying the commit is ready to push, giving the branch, the SHA of the last synthetic squash commit, and the merge request or pull request (or the run name's slug when there is none). It no longer asks for approval to squash and push, and it no longer shows four git commands for reviewing the change; the user squashes and pushes, and the handover asks the user to say when the push is done, unless something else records the pushed SHA. A Pushed SHA already in `triage.md` is left as it is. When the user says the push is done, the session records the pushed SHA in each `triage.md` and proposes outcome labelling. A decision an interruption needs is still asked for. Standing instructions can restore the earlier behaviour: `docs/auto-mode.md` has examples that make the handover ask for approval and then squash and push, and that show the four commands.
