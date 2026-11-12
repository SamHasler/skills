#!/usr/bin/env bash
# Run the briefs-and-files eval against one version of the plugin.
# Usage: run.sh <git-ref> [runs]   e.g. run.sh main 3
#
# Each run is a real two-turn `claude -p` session in a copy of fixture/, with
# the plugin at <git-ref> loaded through --plugin-dir and any installed copy of
# reference-points disabled for the session. Runs go in parallel. Results land
# in runs/<ref>-<n>/; grade them with grade.mjs.
set -uo pipefail

ref=${1:?usage: run.sh <git-ref> [runs]}
count=${2:-3}
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(git -C "$here" rev-parse --show-toplevel)"
label=$(printf '%s' "$ref" | tr '/' '-')

plugin="$here/runs/$label-plugin"
rm -rf "$plugin"
mkdir -p "$plugin"
git -C "$repo" archive "$ref" plugins/reference-points | tar -x -C "$plugin" || exit 1

run_one() {
  local n=$1 dir="$here/runs/$label-$1"
  rm -rf "$dir"
  mkdir -p "$dir"
  cp -r "$here/fixture" "$dir/work"
  cd "$dir/work" || return 1

  local common=(
    --plugin-dir "$plugin/plugins/reference-points"
    --settings '{"enabledPlugins":{"reference-points@samhasler":false}}'
    --permission-mode acceptEdits
    --allowedTools "Agent Read Glob Grep Write Edit"
    --output-format stream-json
    --verbose
  )

  claude -p "$(cat "$here/turn1.txt")" "${common[@]}" >"$dir/turn1.jsonl" 2>"$dir/turn1.err"
  local sid
  sid=$(jq -r 'select(.type=="result") | .session_id' "$dir/turn1.jsonl" | tail -1)
  if [ -z "$sid" ]; then
    echo "turn 1 produced no session id" >"$dir/FAILED"
    return 1
  fi
  claude -p "$(cat "$here/turn2.txt")" --resume "$sid" "${common[@]}" >"$dir/turn2.jsonl" 2>"$dir/turn2.err"
  echo "$sid" >"$dir/DONE"
}

for n in $(seq 1 "$count"); do run_one "$n" & done
wait
ls "$here"/runs/"$label"-*/FAILED 2>/dev/null && echo "some runs failed: see FAILED and turn*.err" >&2
echo "done: node \"$here/grade.mjs\""
