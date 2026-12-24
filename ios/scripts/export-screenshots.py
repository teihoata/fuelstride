#!/usr/bin/env python3
"""Export named UI test screenshot attachments from an .xcresult bundle.

Usage: python3 ios/scripts/export-screenshots.py <result.xcresult> <output-dir>
Only attachments whose name starts with a two-digit screenshot number (for example
"10-today") are copied; automatic failure screenshots are left in the result bundle.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

NAME_PATTERN = re.compile(r"^[0-9]{2}[a-z]?-")


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: export-screenshots.py <result.xcresult> <output-dir>", file=sys.stderr)
        return 2
    result = Path(sys.argv[1])
    output = Path(sys.argv[2])
    if not result.is_dir():
        print(f"Skipping missing result bundle: {result}")
        return 0
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="xcresult-screenshots-") as staging:
        staging_path = Path(staging)
        subprocess.run(
            [
                "xcrun",
                "xcresulttool",
                "export",
                "attachments",
                "--path",
                str(result),
                "--output-path",
                staging,
            ],
            check=True,
        )
        manifest_path = staging_path / "manifest.json"
        if not manifest_path.is_file():
            print("xcresulttool produced no manifest.json", file=sys.stderr)
            return 1
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        copied = 0
        for test in manifest:
            for attachment in test.get("attachments", []):
                exported = attachment.get("exportedFileName", "")
                suggested = attachment.get("suggestedHumanReadableName", "")
                if not exported or not suggested:
                    continue
                source = staging_path / exported
                if not source.is_file():
                    continue
                stem = Path(suggested).stem
                stem = re.sub(r"_\d+_[0-9A-Fa-f-]{36}$", "", stem)
                if suggested.lower().endswith(".ips") or "Crash Log" in suggested:
                    crash_dir = output / "crashlogs"
                    crash_dir.mkdir(parents=True, exist_ok=True)
                    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem)
                    safe = safe_stem if safe_stem.endswith(".ips") else safe_stem + ".ips"
                    shutil.copy2(source, crash_dir / safe)
                    continue
                suffix = Path(suggested).suffix.lower()
                if suffix not in (".png", ".txt"):
                    continue
                if not NAME_PATTERN.match(stem):
                    continue
                shutil.copy2(source, output / f"{stem}{suffix}")
                copied += 1
        print(f"Exported {copied} screenshots from {result} into {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
