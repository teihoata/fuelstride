#!/bin/sh
# Prints "MARKETING_VERSION CURRENT_PROJECT_VERSION" for the app from git tags.
# A tag v0.1.0 gives 0.1.0; before the first tag the app starts at 0.3.0.
# The build number is the commit count, so every archive is distinguishable.
set -eu

root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
tag=$(git -C "$root" describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)

if [ -n "$tag" ]; then
  version=${tag#v}
else
  version=0.3.0
fi

count=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)
printf '%s %s\n' "$version" "$count"
