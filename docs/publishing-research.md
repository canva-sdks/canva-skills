# Publishing one plugin to four agent clients: research notes

Linked from PUBLISHING.md. Where the install tests checked a client's behaviour directly, PUBLISHING.md says so.

Sources fetched 2026-12-08. Every claim cites its URL. "Unverified" means the official docs did not say.

## Claude Code (own marketplace + Anthropic directory)

**Publish.** Your own marketplace is published once `.claude-plugin/marketplace.json` is pushed to a git host. There is no form ([publish](https://code.claude.com/docs/en/plugins/publish.md)). Anthropic's directory takes submissions from a **GitHub repo plus an optional plugin path and branch/tag** in the developer portal (claude.ai/directory/manage). It does not take a zip. Each plugin folder is a separate submission ([submit](https://claude.com/docs/plugins/submit)). Every version gets automated validation and a security scan. A person reviews a new listing before it goes live. By default an Anthropic reviewer also publishes each passing version, unless auto-publish is granted. "Review time isn't fixed" ([directory/publish](https://claude.com/docs/directory/publish)).

**Updates.** The directory tracks a branch or tag, using a push webhook or a scheduled check. Merging to that branch creates a new version, which is scanned and then published under the plugin's publish setting. "If your `plugin.json` sets `version`, raise it with every release" ([submit](https://claude.com/docs/plugins/submit)). In self-hosted marketplaces, Claude Code computes a version in this order: `plugin.json` `version`, then the marketplace entry `version`, then the commit SHA (12 characters) for git/relative-path sources. **An unchanged `version` suppresses the update:** "If you set `"version": "1.0.0"` and push new commits without changing it, users don't receive them" ([host-marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md); [loading](https://code.claude.com/docs/en/plugins/loading.md)). Auto-update is off by default for third-party marketplaces. Users run `claude plugin update` or turn on auto-update ([loading](https://code.claude.com/docs/en/plugins/loading.md)). Don't set `version` in both `plugin.json` and the entry, because `plugin.json` wins silently ([host-marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md)).

**Layout.**
- `.claude-plugin/plugin.json`, where only `name` is required. Components sit at the plugin root: `skills/` and `.mcp.json`.
- `version` is "not checked against semver."
- Remote MCP types are `http`, `sse` and `ws`, so `"type": "http"` is valid here ([plugins-reference](https://code.claude.com/docs/en/plugins-reference)).
- **Symlinks:** a symlink is kept if it resolves inside the plugin. It is dereferenced (copied) if it points elsewhere in the same marketplace, and skipped if it points outside the marketplace ([host-marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md)).
- `archive` (zip) sources are limited to 256 MiB download and 1 GiB uncompressed (same page).
- A top-level `bin/` blocks install on claude.ai and Cowork ([plugins-reference](https://code.claude.com/docs/en/plugins-reference)).

**Versioning convention.** Tag releases as `{name}--v{version}` with `claude plugin tag --push`. Dependency ranges resolve against these tags ([publish](https://code.claude.com/docs/en/plugins/publish.md)). Dependency ranges are semver ([plugins-reference](https://code.claude.com/docs/en/plugins-reference)).

## OpenAI Codex / ChatGPT plugin directory

**Publish.** Repo or personal marketplaces live at `.agents/plugins/marketplace.json`. Each entry needs `name`, `source` (for example `{"source":"local","path":"./plugins/x"}`), `policy` and `category`. `path` must start with `./` and stay inside the root ([codex build](https://developers.openai.com/codex/plugins/build.md)). The public directory, shared by ChatGPT and Codex, takes a **ZIP upload** in the OpenAI Platform portal as "Skills only" or "With MCP". The "review team" reviews and sends feedback by email. Turnaround is not stated. Only one review can be active per plugin. After approval you choose when to publish ([submission](https://developers.openai.com/plugins/deploy/submission.md)). The publisher must complete identity verification, and lifecycle hooks must be removed ([submission](https://developers.openai.com/plugins/deploy/submission.md)).

**Updates.**
- **Directory:** upload a new complete ZIP. Each upload is a package version with its own review. Publishing replaces the previous version. MCP server changes go live through a Rescan or the daily scan, with no new ZIP. The docs require an explicit semver such as `1.0.0` but don't say it must increase (unverified) ([submission](https://developers.openai.com/plugins/deploy/submission.md)).
- **Local marketplaces:** installs are cached under `~/.codex/plugins/cache/$MARKETPLACE/$PLUGIN/$VERSION/`, and `$VERSION` is `local` for local plugins. `codex plugin marketplace upgrade` refreshes marketplaces, and git entries take `ref`/`sha`.
- **Unverified:** whether git sources key the cache on `plugin.json` `version` and whether an unchanged version suppresses the update ([codex build](https://developers.openai.com/codex/plugins/build.md)).

**Layout.**
- Two layouts are accepted:
  - Portable Agent Plugins: root `plugin.json` and `mcp.json`, with OpenAI fields under `extensions.com.openai`.
  - Codex compatibility: `.codex-plugin/plugin.json` and `.mcp.json`.
- "Don't just rename `.mcp.json`: the portable MCP format also declares a transport `type`." The examples use `"streamable-http"` ([package your plugin](https://developers.openai.com/plugins/build/plugins.md)).
- OpenAI accepts Claude-compatible manifests, but new packages should use the portable format (same page).
- A Claude plugin ZIP can be uploaded directly: `.claude-plugin/plugin.json` at the archive root or inside one top-level directory. The portal converts it to `.codex-plugin/plugin.json`. Skills-only uploads drop the MCP config, and hooks, `CLAUDE.md` and settings are removed ([submit-claude-plugin](https://developers.openai.com/plugins/guides/submit-claude-plugin.md)).
- Remote MCP submissions need `auth.type` (`none`/`oauth`/`mixed`). API keys and headers aren't allowed. Each plugin connects only one MCP server ([submission](https://developers.openai.com/plugins/deploy/submission.md)).
- Images are limited to 5 MiB. No archive-wide size limit is stated, and **symlinks in the ZIP are not addressed** (unverified, same page).

## Cursor

The docs URLs now redirect to docs.grok.com, where the product is called "Grok Build" but `.cursor-plugin`, `${CURSOR_PLUGIN_ROOT}` and cursor.com/marketplace/publish still appear ([reference](https://docs.grok.com/build/agents-window/reference/plugins.md)).

**Publish.** Submit a **public git repo** link at cursor.com/marketplace/publish. "Every plugin is manually reviewed before it's listed." "All plugins must be open source." The vendor team reviews, and turnaround is not stated ([plugins](https://docs.grok.com/build/agents-window/plugins.md)).

**Updates.**
- "Grok Build reviews each update before publishing." A running agent keeps the plugin versions it started with ([plugins](https://docs.grok.com/build/agents-window/plugins.md)).
- In a staff forum answer, official listings "are pinned to a specific commit and don't update on their own when you push." Each update "is reviewed and then re-synced from your repo on our side." No resubmission or tag is needed ([forum, Oct 2026](https://forum.cursor.com/t/how-do-we-publish-a-plugin-update/176372)).
- Whether a version bump is required is **unverified**.
- Team marketplaces imported from git can auto-refresh, re-indexing at most every 10 minutes ([plugins](https://docs.grok.com/build/agents-window/plugins.md)).

**Layout.**
- `.cursor-plugin/plugin.json`, where only `name` is required. `version` is semver such as `1.0.0`.
- Root `mcp.json`, which infers transport from `command`/`url`.
- `.cursor-plugin/marketplace.json` needs `name`, `owner` and `plugins`, and must be 10 MB or smaller.
- No `..` or absolute paths.
- Root `plugin.json` Agent Plugins packages also load, but `${PLUGIN_ROOT}` isn't expanded ([reference](https://docs.grok.com/build/agents-window/reference/plugins.md)).
- Symlinks are not mentioned.

## Google Antigravity

**Publish.** Submit through the Marketplace "partner intake form." Reviewer and turnaround are not stated. You must pass `agy plugin validate` with zero errors ([build-plugins](https://antigravity.google/docs/build-plugins.md)). The marketplaces are hosted catalogs (`antigravity-plugins-official`, `antigravity-plugins-partners`). Users can also install from a GitHub URL or a local directory ([marketplace](https://antigravity.google/docs/marketplace?tab=cli)). **No documented `.antigravity-plugin/marketplace.json`** (unverified, and not found in the docs).

**Updates.** "Increment on every release so installed clients detect updates." Use `MAJOR.MINOR.PATCH` semver. The install directory "is replaced when the plugin updates" ([build-plugins](https://antigravity.google/docs/build-plugins.md)). App-installed plugins update automatically ([marketplace](https://antigravity.google/docs/marketplace?tab=cli)).

**Layout.**
- `plugin.json` at the root or in `.antigravity-plugin/plugin.json`, which takes precedence and exists for multi-provider repos. It is promoted to root when the Marketplace bundle is built.
- MCP config is in `mcp_config.json`. `.mcp.json`/`mcp.json` are "safely ignored."
- Marketplace listings require `displayName`, `description`, `version`, `logo` and `author`.
- Remote servers use `url`/`serverUrl`, `headers` and `oauth`.
- `scripts/` keep 0755 permissions in bundles.
- Symlinks, zip upload and size limits are not documented ([build-plugins](https://antigravity.google/docs/build-plugins.md)).

## Agent Plugins spec 1.0.0 (agent-plugins.org)

- The required `plugin.json` sits at the root, and its schema is closed. `$schema` and `name` are required. Allowed fields are `version`, `description`, `author`, `homepage`, `repository`, `license`, `keywords` and `extensions` ([spec](https://agent-plugins.org/specification); [plugin schema](https://agent-plugins.org/schemas/1.0.0/plugin.schema.json)).
- **Versioning:** plugins "SHOULD use Semantic Versioning." Clients "MAY use `version`" to detect updates, and "MUST NOT reject" non-semver ([spec](https://agent-plugins.org/specification)).
- **MCP:** the file is exactly `mcp.json` (not `.mcp.json`) at the root, and must not be inline in `plugin.json`. **`type` must be `stdio`, `streamable-http` or `sse`. `"http"` fails validation**: it matches none of the `oneOf` branches, and each branch sets `additionalProperties: false` ([mcp schema](https://agent-plugins.org/schemas/1.0.0/mcp.schema.json)).
- **Multi-client:** client-specific data goes in `extensions.<reverse-domain>` and in top-level directories named for that namespace (for example `com.example.client/`). Clients ignore namespaces they don't implement. There are no portable per-client overrides ([spec](https://agent-plugins.org/specification)).
- **Packaging:** a plugin is a directory. Archive formats are explicitly rejected. Symlinks are allowed only if they resolve inside the plugin root. There is no size limit and no marketplace format ([spec](https://agent-plugins.org/specification)).

## Examples of multi-client repos

1. **gleanwork/pluginpack** is a build tool. One `shared/<plugin>/` source plus optional per-target `overrides` is compiled into Claude, Cursor, Codex (`.agents/plugins` + Agent Plugins package), Antigravity (`plugin.json` + `mcp_config.json`, no marketplace), Copilot and Agent Plugins outputs. It works by copying files, not symlinking. A top-level `version` is stamped into every manifest, and `pluginpack diff` catches stale output in CI ([repo](https://github.com/gleanwork/pluginpack)).
2. **xiaolai/claude-plugin-marketplace** has `.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json` side by side, and each plugin repo ships both layouts. Codex skills are usually per-client copies under `codex/skills/`, and one plugin shares a root `skills/` instead. There is no sync script, and versions visibly drift (0.8.0 for Claude vs 0.7.0 for Codex) ([repo](https://github.com/xiaolai/claude-plugin-marketplace)).
3. **upsun/ai** has one plugin folder, `plugins/upsun/` (`.claude-plugin/plugin.json`, `.mcp.json`, `skills/`), with `.claude-plugin/` and `.cursor-plugin/` marketplaces at the root that share the same skills folder ([repo](https://github.com/upsun/ai)).

## Implications for a per-client package repo

- **Zips are needed only for OpenAI's public directory.** Claude's directory and Cursor read a GitHub repo path or branch. Antigravity uses an intake form. This repo builds no zips: releases stay as they are today, and a directory submission is a hand-made zip of `plugins/canva-codex/`.
- **Bump `version` in every client package on every release.** Claude, Antigravity and Cursor all detect updates by version. An unchanged version blocks Claude updates. Keep `version` out of marketplace entries so it lives only in `plugin.json`. Use semver, which every client and the spec recommend.
- **Directory updates are not instant.** Claude re-scans each commit and may need reviewer publish. Cursor re-reviews and re-syncs from a pinned commit. OpenAI needs a new ZIP and review. Budget for review lag.
- **Symlinks:** Claude is safe within one marketplace (dereferenced into the cache). The spec allows them only inside the plugin root. OpenAI zip, Cursor and Antigravity behavior is unverified. **Materialize real files in each package**, through a build/copy step rather than symlinks.
- **MCP config differs per client.** Claude uses `.mcp.json` with `"type": "http"`. Agent Plugins and the OpenAI portable layout use `mcp.json` with `"streamable-http"`. Antigravity uses `mcp_config.json` with `url`/`serverUrl`. Cursor infers transport. Any manifest that cites the agent-plugins.org schema must not use `"http"`.
- **Build-from-one-source is common**, as in pluginpack and the shared-folder repos. Hand-maintained copies drift (xiaolai). Generate the per-client packages from one skills source plus per-client overrides, and add a CI drift check. We chose not to: each client keeps its own copy of every skill, written for that client, with the drift check and [AGENTS.md](../AGENTS.md) to carry a change across clients.
