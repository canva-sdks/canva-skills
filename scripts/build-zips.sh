#!/bin/bash
# Zip what each platform gets from a commit, built the way that platform builds it.
#
#   scripts/build-zips.sh <owner/name> <commit> <out-dir> [remote]
#
# Pushes a throwaway branch, installs from it with the real Claude Code and Codex
# CLIs, and follows each other marketplace file to its package. Needs push access,
# unless ZIP_BRANCH names a branch already on GitHub at that commit (such as main).
set -euo pipefail
REPO=$1
SHA=$(git rev-parse "$2")
mkdir -p "$3"
OUT=$(cd "$3" && pwd)
REMOTE=${4:-origin}
B=${ZIP_BRANCH:-publish-dry-run/zips-${SHA:0:7}-$$}
W=$(mktemp -d)
export CLAUDE_CONFIG_DIR=$W/claude CODEX_HOME=$W/codex GIT_TERMINAL_PROMPT=0
mkdir -p "$CLAUDE_CONFIG_DIR" "$CODEX_HOME"
if [ -n "${GH_TOKEN:-}" ]; then
  export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.https://x-access-token:${GH_TOKEN}@github.com/.insteadOf" GIT_CONFIG_VALUE_0=https://github.com/
fi
if [ -n "${ZIP_BRANCH:-}" ]; then
  trap 'rm -rf "$W"' EXIT
else
  git push -q "$REMOTE" "$SHA:refs/heads/$B"
  trap 'git push -q "$REMOTE" --delete "$B" 2>/dev/null || true; rm -rf "$W"' EXIT
fi

zipdir() { rm -f "$OUT/$2"; (cd "$1" && zip -q -r -y -X "$OUT/$2" . -x '.git/*'); echo "$2"; }
pkg() { node -e "const e=require(process.argv[1]).plugins.find(p=>p.name==='canva').source;console.log((e.path??e).replace(/^\.\//,'').replace(/\/$/,''))" "$1"; }
ver() { node -p "require(process.argv[1]).version" "$1"; }

# Claude Code and the Claude directory: the CLI copies the plugin folder into its cache.
claude plugin marketplace add "$REPO#$B" >/dev/null
claude plugin install canva@canva-skills >/dev/null
D=$(ls -d "$CLAUDE_CONFIG_DIR"/plugins/cache/canva-skills/canva/*)
zipdir "$D" "claude-code-canva-$(basename "$D").zip"

# Codex CLI: the same, from the agent-plugins marketplace file.
codex plugin marketplace add "$REPO@$B" >/dev/null
codex plugin add canva@canva-skills >/dev/null
D=$(ls -d "$CODEX_HOME"/plugins/cache/canva-skills/canva/*)
zipdir "$D" "codex-cli-canva-$(basename "$D").zip"

C=$W/clone
git clone -q --depth 1 --branch "$B" "https://github.com/$REPO.git" "$C"
# ChatGPT and the Codex directory: a hand-made upload zip of Codex's package.
P=$C/$(pkg "$C/.agents/plugins/marketplace.json")
zipdir "$P" "chatgpt-codex-directory-canva-$(ver "$P/.codex-plugin/plugin.json").zip"
# Cursor Marketplace: the folder its marketplace file names.
P=$C/$(pkg "$C/.cursor-plugin/marketplace.json")
zipdir "$P" "cursor-canva-$(ver "$P/.cursor-plugin/plugin.json").zip"
# Antigravity: Google bundles the package, moving .antigravity-plugin/plugin.json to the root if there is one.
A=$W/antigravity
cp -R "$C/$(pkg "$C/.antigravity-plugin/marketplace.json")" "$A"
if [ -f "$A/.antigravity-plugin/plugin.json" ]; then mv "$A/.antigravity-plugin/plugin.json" "$A/plugin.json"; fi
zipdir "$A" "antigravity-canva-$(ver "$A/plugin.json").zip"
