#!/usr/bin/env bash
# Simulator handling for ios.yml. It must run on macOS's bash 3.2.
#
#   sweep                      delete Fuelstride-* simulators whose workflow run is over
#   create <label> <family>    create and boot this run's simulator (iPhone or iPad), print its id
#   delete <label>             delete this run's simulator
#   clear <folder>             empty a folder of output left by an earlier run
#   test <id> <command...>     run xcodebuild, once more if the test runner never started
#   retryable <log>            succeed when a failed run's log allows that second try
set -euo pipefail

simulator_name() {
  echo "Fuelstride-$1-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
}

delete_device() {
  xcrun simctl shutdown "$1" >/dev/null 2>&1 || true
  xcrun simctl delete "$1" || echo "::warning::Could not delete simulator $1"
}

# A run is over when GitHub says it completed, or when it is an earlier attempt of this one.
# Anything that cannot be confirmed is kept.
run_is_over() {
  local run="$1" attempt="$2" status
  if [ "$run" = "$GITHUB_RUN_ID" ]; then
    [ "$attempt" -lt "$GITHUB_RUN_ATTEMPT" ]
    return
  fi
  status=$(curl -fsS --max-time 30 \
    -H "Authorization: Bearer $GH_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/actions/runs/$run" | jq -r .status) || return 1
  [ "$status" = "completed" ]
}

sweep() {
  local devices udid name
  devices=$(xcrun simctl list devices -j | jq -r '
    .devices[][] | select(.name | test("^Fuelstride-[A-Za-z]+-[0-9]+-[0-9]+$"))
    | "\(.udid) \(.name)"')
  while read -r udid name; do
    [ -n "$udid" ] || continue
    local attempt="${name##*-}" rest="${name%-*}"
    if run_is_over "${rest##*-}" "$attempt"; then
      echo "Deleting leftover simulator $name ($udid)"
      delete_device "$udid"
    else
      echo "Keeping simulator $name ($udid): its run is not known to be over"
    fi
  done <<<"$devices"
}

# Prints only the new simulator's id on stdout.
create() {
  local label="$1" family="$2" preferred selected type runtime id
  case "$family" in
    iPhone) preferred="Pro Max" ;;
    iPad) preferred="Pro 13" ;;
    *) echo "Unknown device family: $family" >&2; return 2 ;;
  esac
  selected=$(xcrun simctl list devices available -j | jq -c --arg family "$family" --arg preferred "$preferred" '
    [ .devices | to_entries[] as $rt
      | $rt.value[]
      | select(.isAvailable and (.name | test("^" + $family)) and (.name | test("Duo") | not))
      | {name, deviceTypeIdentifier, runtime: $rt.key} ]
    | (map(select(.name | test($preferred)))[0] // .[0]) // empty')
  if [ -z "$selected" ]; then
    echo "No $family simulator is available on this runner." >&2
    return 1
  fi
  type=$(printf '%s' "$selected" | jq -r .deviceTypeIdentifier)
  runtime=$(printf '%s' "$selected" | jq -r .runtime)
  id=$(xcrun simctl create "$(simulator_name "$label")" "$type" "$runtime")
  echo "Booting simulator $id ($type, $runtime)" >&2
  xcrun simctl bootstatus "$id" -b >&2
  echo "$id"
}

delete() {
  local name udid
  name=$(simulator_name "$1")
  for udid in $(xcrun simctl list devices -j | jq -r --arg name "$name" \
    '.devices[][] | select(.name == $name) | .udid'); do
    echo "Deleting simulator $name ($udid)"
    delete_device "$udid"
  done
}

# Moving the folder away works even while something is still writing into it, where `rm -rf`
# fails with "Directory not empty". The old files can then never be uploaded as this run's.
clear_folder() {
  local folder="$1" trash
  [ -e "$folder" ] || return 0
  trash=$(mktemp -d "${RUNNER_TEMP}/old-output.XXXXXX")
  mv "$folder" "$trash/"
  rm -rf "$trash" || echo "::warning::Old output from $folder is still being written; left in $trash"
}

# Only a test runner that never installed or launched is worth a second try. Once any test has
# started, the result stands.
retryable() {
  grep -qF "Failed to install or launch the test runner" "$1" &&
    ! grep -qE "Test Case '|^(◇|✔|✘) " "$1"
}

run_tests() {
  local id="$1" log status attempt bundle="" previous="" argument
  shift
  for argument in "$@"; do
    [ "$previous" != "-resultBundlePath" ] || bundle="$argument"
    previous="$argument"
  done
  log=$(mktemp "${RUNNER_TEMP}/xcodebuild.XXXXXX")
  for attempt in 1 2; do
    [ -z "$bundle" ] || rm -rf "$bundle"
    status=0
    "$@" 2>&1 | tee "$log" || status=$?
    [ "$status" -ne 0 ] || return 0
    if [ "$attempt" -ne 1 ] || ! retryable "$log"; then
      return "$status"
    fi
    echo "::warning::RETRY: the test runner failed to install or launch and no test ran. Restarting the simulator and trying once more."
    xcrun simctl shutdown "$id" || true
    xcrun simctl bootstatus "$id" -b
  done
}

command="$1"
shift
case "$command" in
  sweep) sweep ;;
  create) create "$@" ;;
  delete) delete "$@" ;;
  clear) clear_folder "$@" ;;
  test) run_tests "$@" ;;
  retryable) retryable "$@" ;;
  *) echo "Unknown command: $command" >&2; exit 2 ;;
esac
