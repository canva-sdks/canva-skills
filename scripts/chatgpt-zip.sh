#!/bin/bash
# Zip ChatGPT's upload the way the 17.0.3 upload to OpenAI's portal was laid out:
# LICENSE, mcp.json, plugin.json, assets and skills at the root, nothing else.
# The manifest, MCP config and logo come from the package's chatgpt-upload/, kept
# out of its root because Codex's CLI reads a root plugin.json first.
#
#   scripts/chatgpt-zip.sh <codex-package-dir> <license> <out.zip>
set -euo pipefail
OUT=$(cd "$(dirname "$3")" && pwd)/$(basename "$3")
S=$(mktemp -d)
trap 'rm -rf "$S"' EXIT
cp "$2" "$S/LICENSE"
cp -R "$1/chatgpt-upload/mcp.json" "$1/chatgpt-upload/plugin.json" "$1/chatgpt-upload/assets" "$1/skills" "$S/"
rm -f "$OUT"
(cd "$S" && zip -q -r -D -X "$OUT" LICENSE mcp.json plugin.json assets skills)
