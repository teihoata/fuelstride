#!/bin/sh
# Prints "VERSION_NAME VERSION_CODE" for the Android app from git tags.
# A tag v0.1.0 gives version name 0.1.0; before the first tag the app starts at 0.2.0.
# The version code is the commit count, so every bundle is distinguishable.
set -eu

dir=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || true)
tag=""
count=1
if [ -n "$root" ]; then
  tag=$(git -C "$root" describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
  count=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)
fi

if [ -n "$tag" ]; then
  version=${tag#v}
else
  version=0.2.0
fi

case "$version" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) version=0.2.0 ;;
esac

case "$count" in
  ''|*[!0-9]*) count=1 ;;
esac
if [ "$count" -lt 1 ]; then count=1; fi

printf '%s %s\n' "$version" "$count"
