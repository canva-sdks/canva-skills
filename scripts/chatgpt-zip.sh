#!/bin/bash
# Zip Codex's package the way the 17.0.3 upload to OpenAI's portal was laid out:
# LICENSE, mcp.json, plugin.json, assets and skills at the root, nothing else.
#
#   scripts/chatgpt-zip.sh <package-dir> <license> <out.zip>
set -euo pipefail
OUT=$(cd "$(dirname "$3")" && pwd)/$(basename "$3")
S=$(mktemp -d)
trap 'rm -rf "$S"' EXIT
cp "$2" "$S/LICENSE"
cp -R "$1/mcp.json" "$1/plugin.json" "$1/assets" "$1/skills" "$S/"
rm -f "$OUT"
(cd "$S" && zip -q -r -D -X "$OUT" LICENSE mcp.json plugin.json assets skills)
