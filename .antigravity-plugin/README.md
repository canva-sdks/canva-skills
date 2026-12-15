# Antigravity Marketplace Entrypoint

This folder contains the Antigravity plugin marketplace catalog for this repo.

- `marketplace.json` exposes the Antigravity plugin package at
  `./plugins/canva-antigravity` from the repository root.
- The installable package contains its Antigravity plugin manifest at
  `plugins/canva-antigravity/plugin.json`.
- The Antigravity manifest registers the skills it lists from
  `plugins/canva-antigravity/skills/`.

Install from GitHub with:

```bash
/plugin marketplace add canva-sdks/canva-skills
/plugin install canva@canva-skills
```

If you already added this marketplace before, refresh it instead:

```bash
/plugin marketplace update canva-skills
```

Then connect the Canva MCP server and sign in when prompted. Use the skills
naturally (e.g. "resize design DAB... for all social media platforms").

This works in Antigravity that support plugin marketplaces.
