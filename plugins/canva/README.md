# Canva plugin for Claude

This folder is Claude's package: Claude Code and the Claude directory install
it. It holds Claude's manifest (`.claude-plugin/plugin.json`), its MCP server
(`.mcp.json`) and the skills it ships (`skills/`). `inactive-skills/` holds
drafts that no client loads.

`plugin.json` and `mcp_config.json` are kept for registries outside this
repository that install from this path. Claude doesn't load them. Don't move or
delete them.

The other clients have their own packages in `plugins/canva-codex/`,
`plugins/canva-cursor/` and `plugins/canva-antigravity/`. See the repository
root [README.md](../../README.md) for install instructions.
