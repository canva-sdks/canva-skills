# Claude Marketplace Entrypoint

The GitHub marketplace installs the repository root as the `canva` plugin.
The root manifest lists its skills and references the shared Canva MCP
configuration.

Install from GitHub with:

```bash
/plugin marketplace add canva-sdks/canva-skills
/plugin install canva@canva-skills
```

If you already installed Canva from this marketplace, refresh the marketplace
and update the plugin:

```bash
/plugin marketplace update canva-skills
/plugin update canva@canva-skills
```

Then connect the Canva MCP server and sign in when prompted. To try the Instagram
workflow, ask "Create an editable Instagram post in Canva for my spring menu launch."

To test a local checkout in Claude Code, run `claude --plugin-dir .` from the
repository root. For a marketplace install, use
`claude plugin details canva@canva-skills` to check that the inventory contains
one `canva-instagram-post` skill and one `canva` MCP server.

The public Claude directory scans `plugins/canva/` for its releases. Keep the
manifest at `plugins/canva/.claude-plugin/plugin.json` with paths relative to
that package. Both manifests load `plugins/canva/skills/canva-instagram-post/`,
whose `SKILL.md` contains the Claude workflow and links to the workflow for
other hosts. The directory discovers the same entry under its top-level
`skills/` directory.
