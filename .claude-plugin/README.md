# Claude Marketplace Entrypoint

The GitHub marketplace and the public Claude directory install the same Canva
plugin from `plugins/canva/`. Its manifest is
[`plugins/canva/.claude-plugin/plugin.json`](../plugins/canva/.claude-plugin/plugin.json).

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

To test a local checkout in Claude Code, run `claude --plugin-dir ./plugins/canva`
from the repository root. After a marketplace install, use
`claude plugin details canva@canva-skills` to inspect the installed package.
