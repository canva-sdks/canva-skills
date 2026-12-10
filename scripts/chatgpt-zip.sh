#!/bin/bash
# Zip ChatGPT's upload the way the 17.0.3 upload to OpenAI's portal was laid out:
# LICENSE, mcp.json, plugin.json, assets and skills at the root, nothing else.
# The manifest, MCP config and logo come from chatgpt-upload/, the skills from
# Codex's package; a root plugin.json in Codex's package would change what Codex installs.
#
#   scripts/chatgpt-zip.sh <codex-package-dir> <chatgpt-upload-dir> <license> <out.zip>
set -euo pipefail
OUT=$(cd "$(dirname "$4")" && pwd)/$(basename "$4")
S=$(mktemp -d)
trap 'rm -rf "$S"' EXIT
cp "$3" "$S/LICENSE"
cp -R "$2/mcp.json" "$2/plugin.json" "$2/assets" "$1/skills" "$S/"
rm -f "$OUT"
(cd "$S" && zip -q -r -D -X "$OUT" LICENSE mcp.json plugin.json assets skills)
