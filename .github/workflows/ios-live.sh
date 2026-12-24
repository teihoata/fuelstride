#!/usr/bin/env bash
# Live-server UI tests: builds the API, starts it on this machine with invented data, and runs the
# UI tests that drive the app against it. It never talks to the deployed server. Runs from ios/ and
# must work with macOS's bash 3.2.
#
#   LIVE_SUITE   LiveServerUITests (the walk that keeps pictures, the default) or
#                LiveJourneyUITests (the journeys the full job asserts)
#   LIVE_TESTS   test names to run, comma-separated; empty runs the suite
set -euo pipefail

port=8787
while lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; do
  port=$((port + 1))
done

(cd .. && npm ci --no-audit --no-fund && npm run build)

mkdir -p build/live
server=""
stop_server() {
  [ -z "$server" ] || kill "$server" 2>/dev/null || true
}
trap stop_server EXIT

cd ../apps/api
PORT="$port" node --import tsx test/realistic/live.ts >../../ios/build/live/server.log 2>&1 &
server=$!
cd ../../ios

for _ in $(seq 1 180); do
  curl -fsS "http://127.0.0.1:$port/__live/set" >/dev/null 2>&1 && break
  kill -0 "$server" 2>/dev/null || { cat build/live/server.log; exit 1; }
  sleep 1
done

suite="FuelstrideUITests/${LIVE_SUITE:-LiveServerUITests}"
only=()
for name in $(echo "${LIVE_TESTS:-}" | tr ',' ' '); do
  only+=("-only-testing:$suite/$name")
done
[ "${#only[@]}" -gt 0 ] || only=("-only-testing:$suite")

device=$(bash ../.github/workflows/ios-sim.sh create Live iPhone)
# The walk imports an invented Apple Health export, about 90 MB, from where the Files picker looks.
if [ "${LIVE_SUITE:-LiveServerUITests}" = "LiveServerUITests" ]; then
  rm -rf build/export
  (cd ../apps/api && node --import tsx test/realistic/apple-export.ts ../../ios/build/export)
  (cd build/export && zip -qr export.zip apple_health_export)
  files=$(xcrun simctl get_app_container "$device" com.apple.DocumentsApp groups |
    awk -F'\t' '$1 == "group.com.apple.FileProvider.LocalStorage" { print $2 }')
  if [ -n "$files" ]; then
    mkdir -p "$files/File Provider Storage"
    cp build/export/export.zip "$files/File Provider Storage/"
  else
    echo "::warning::No Files storage on this simulator; the Health import test will fail"
  fi
fi

status=0
rm -rf build/Live.xcresult
# Signed to run locally, so the Keychain keeps the session as it does on a phone.
TEST_RUNNER_FUELSTRIDE_LIVE_URL="http://127.0.0.1:$port" \
TEST_RUNNER_FUELSTRIDE_LIVE_SHOTS="$PWD/build/live" \
  bash ../.github/workflows/ios-sim.sh test "$device" xcodebuild test \
  -project Fuelstride.xcodeproj \
  -scheme Fuelstride \
  -destination "platform=iOS Simulator,id=$device" \
  "${only[@]}" \
  -test-timeouts-enabled YES \
  -maximum-test-execution-time-allowance 900 \
  -resultBundlePath build/Live.xcresult \
  API_BASE_URL="http://localhost:$port" \
  CODE_SIGN_IDENTITY="-" || status=$?
exit "$status"
