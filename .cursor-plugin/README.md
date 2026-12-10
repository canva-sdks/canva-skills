# Cursor Marketplace Entrypoint

This folder contains the Cursor plugin marketplace catalog for this repo.

- `marketplace.json` exposes the Cursor plugin package at
  `./plugins/canva-cursor` from the repository root.
- The installable package contains its Cursor plugin manifest at
  `plugins/canva-cursor/.cursor-plugin/plugin.json`.
- The Cursor manifest registers skills from `plugins/canva-cursor/skills/` and MCP from
  `plugins/canva-cursor/.mcp.json`.

Install from the Cursor Marketplace after approval at
[cursor.com/marketplace/publish](https://cursor.com/marketplace/publish).

For workspace use (opening this repo directly in Cursor), see
[.cursor/README.md](../.cursor/README.md).
