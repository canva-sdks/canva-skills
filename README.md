# Canva Agent Skills

Agent skills for working with Canva designs. This repo is a marketplace-style
package: each host's marketplace metadata points to that host's own plugin
package under `plugins/`.

## How This Repo Is Organized

This repo separates host entrypoints from the reusable Canva plugin package:

```text
marketplace/catalog -> exposes plugin package -> plugin contains skills
```

- **Marketplaces/catalogs** expose installable plugins to a host.
- **Plugins** are the installable distribution unit.
- **Skills** live inside the plugin package because they are bundled with the
  plugin when installed.

Each host gets its own plugin package with its own copy of the skills, so a
skill can change for one host without changing it for the others. The copies
may be adapted to their host but must say the same thing; CI has Claude
review copies that differ, and `skill-drift.json` records drift that is meant
to be there (see [AGENTS.md](AGENTS.md)):

| Host | Plugin package | Manifest |
| --- | --- | --- |
| Claude (GitHub marketplace and the Claude directory) | `plugins/canva/` | `.claude-plugin/plugin.json` |
| Codex | `plugins/canva-codex/` | `.codex-plugin/plugin.json` |
| Cursor | `plugins/canva-cursor/` | `.cursor-plugin/plugin.json` |
| Antigravity | `plugins/canva-antigravity/` | `plugin.json` |

Claude keeps the `plugins/canva/` path because the Claude directory reads its
manifest from there. What Claude loads from it is unchanged by the split. Every
package installs under the plugin name `canva`.

Each package has a `version` in its manifest. Versions change only in a
release pull request, which sets the same version in all of them; see
[AGENTS.md](AGENTS.md#releasing).

To see where hosts differ, compare their skill folders:

```bash
diff -r plugins/canva/skills plugins/canva-codex/skills
```

The root hidden folders are host entrypoints:

- `.agents/plugins/marketplace.json` — Codex marketplace entrypoint
- `.claude-plugin/marketplace.json` — Claude marketplace entrypoint
- `.cursor-plugin/marketplace.json` — Cursor marketplace entrypoint
- `.cursor/` — Cursor project config, not a marketplace
- `.antigravity-plugin/marketplace.json` — Antigravity marketplace entrypoint

Each host entrypoint folder has a small README with setup notes for that host.

## Active Plugin Skills

These skills are in every host's package.

### canva-resize-for-social-media

Resize designs for multiple social media platforms (Facebook, Instagram, LinkedIn) in one operation.

**Use when:** You want to quickly distribute a design across multiple social media formats.

**Capabilities:**

- Creates platform-optimized versions (e.g. Facebook post/story, Instagram post/story, LinkedIn post)
- Provides Canva edit links so users can download or refine each version
- Resizes selected formats in parallel

### canva-instagram-post

Create one editable Instagram feed post, Story, or carousel in Canva.

**Use when:** You want a new Instagram design built from your facts, photos, or brand resources, with optional resized formats and fresh variations.

**Capabilities:**

- Creates an editable Canva design with `create-design`, using brand kits or brand templates when requested
- Offers Canva Resize for Facebook and Instagram Stories, fresh variations, or both, after the first design
- Inspects every page for text fit, contrast, layering, and image proportions, and repairs defects before delivery
- Prefixes every Canva tool `user_intent` with `[skill:canva-instagram-post]`
- Routes coordinated requests to [canva-social-media-campaign](plugins/canva/skills/canva-social-media-campaign/SKILL.md)

The Claude directory and GitHub marketplace load this skill from
`plugins/canva/skills/canva-instagram-post/`.

### canva-thumbnail-maker

Create an editable YouTube thumbnail from the user's video or stills. It can sample recent thumbnails
for composition ideas, select a real frame, and check that the final design reads clearly at phone size.

### canva-social-media-campaign

Create a coordinated Instagram campaign in Canva from your brand references, website, images, or existing designs.

**Use when:** You want a set of matching campaign assets, not a single post: by default a feed post, a three-page carousel, and a short vertical video.

**Capabilities:**

- Confirms a short campaign plan and the formats with you before creating anything
- Takes layout, colour, type, and imagery cues from your website or supplied designs, and checks offers and dates against the source
- Creates an editable 1080 × 1350 post and a three-page carousel merged into one design
- Generates a 15-second 9:16 video and stitches a logo end card onto it as one playable MP4
- Inspects every page and the final video for layout, logo, and copy defects, and repairs them before delivery

### canva-create-flyer

Create a new single-page flyer in Canva from a brief, with every fact checked against what the user supplied.

**Use when:** You want a printable flyer, leaflet, or handout for an event, sale, opening, class, service, job ad, or community notice.

**Capabilities:**

- Gathers the facts the flyer must carry (what, when, where, who, price, call to action) and never invents missing ones
- Settles paper size and orientation, and uses a brand kit, brand template, or reference design when requested
- Creates an editable Canva design with `create-design`
- Verifies every date, price, and contact detail against the source, and repairs defects before delivery
- Returns the Canva edit link, plus a PDF or PNG export on request

### canva-product-ad

Create an editable ecommerce product ad in Canva from your own product image, and confirm the ad shows the same product.

**Use when:** You want a social or marketplace ad built around a real product photo, for one product or up to five from a catalogue.

**Capabilities:**

- Takes product details from a message, a CSV or spreadsheet, a product page URL, or a connected store, and never invents prices or discounts
- Uploads the product photo and creates an editable Canva design with `create-design`, using the photo as a reference
- Confirms the product in the ad matches the source photo, exporting at full size when the photo has a busy background
- Swaps the original photo back in when the product or scene was altered, and repairs layout defects before delivery
- Returns the Canva edit link with the product-match verdict for each ad

### canva-real-estate-listing-videos

Create a polished Canva walkthrough video for a property listing from photos, floor plans, and a listing link.

**Use when:** You want a listing video, property walkthrough, real estate reel, or home tour video built from real listing assets.

**Capabilities:**

- Uses the floor plan to decide how rooms connect and real photos for how they look
- Writes copy only from verified listing details
- Preserves photo layout and proportions, and applies supplied branding
- Uploads the supplied photos to Canva and creates a new video (prefers H3 Max); edits no existing design
- Not for static flyers, brochures, or social posts; use `create-design` for those

### canva-bulk-create

Bulk-create Canva designs from tabular data using a brand template, one design per row.

**Use when:** You want to generate many designs from a CSV, spreadsheet, pasted table, or JSON (e.g. one design per product or row).

**Capabilities:**

- Accepts tabular data from uploaded files, pasted content, or URLs
- Finds brand templates that support autofill and maps columns to template fields
- Creates one design per row with `autofill-design` (text, image, and chart fields where supported)
- Autofill is available on all paid Canva plans

### canva-autofill

Populate Canva Brand Templates (or existing designs) with structured data through the Canva autofill flow.

**Use when:** You have a template with data fields and want on-brand output from data — a single filled design, one design per record, or a refresh of an existing design.

**Capabilities:**

- Reads the template's field schema before filling and maps data to exact field names
- Fills text, image, video, and chart fields; uploads local or remote media first and passes asset IDs
- Creates one design per record from tabular data, titling each from a distinguishing value
- Leaves missing data unfilled and reports placeholder fields rather than inventing content
- Explains when a template has no data fields and offers setup or alternatives

### canva-template-autofill-setup

Turn a Canva design into a reusable template. The agent proposes which text, images and charts should change, asks you to approve the fields, tags a working copy and checks the saved fields and layout. Ask “Make this promo reusable so I can swap the smoothie, photo and price each week.”

### canva-implement-feedback

Implement reviewer feedback on a Canva design: read comment threads and apply the changes the API supports.

**Use when:** A design has been reviewed and you want to apply the feedback without manually reading every comment thread and editing each slide.

**Capabilities:**

- Reads all comment threads and replies across the design
- Triages feedback into actionable, ambiguous, and manual-only categories
- Applies API-supported changes (text, formatting, images) after user approval
- Presents a checklist of remaining manual changes with step-by-step instructions
- Replies to comment threads after changes are made

### canva-edit-design

Make safe, approval-gated edits to an existing Canva design.

**Use when:** You want to change, fix, replace, or reformat content in a specific Canva design.

**Capabilities:**

- Starts a Canva editing transaction, performs batched operations, and commits only after approval
- Changes text content and supported text formatting
- Replaces, inserts, deletes, repositions, or resizes supported media and elements
- Clearly flags changes that the Canva API cannot perform

### canva-design-feedback

Read a Canva design and return structured, actionable design feedback.

**Use when:** You want critique on visual hierarchy, copy, layout, spacing, consistency, readability, accessibility, or fit for purpose.

**Capabilities:**

- Reads rendered thumbnails and design text
- Uses read-only inspection for layout details where available
- Prioritizes page-specific findings with concrete fixes
- Never edits or commits changes

### canva-brand-check

Check a Canva design against a brand kit and report where it diverges.

**Use when:** You want to know whether a design is on brand, including colors, typography, logo handling, tone, and consistency.

**Capabilities:**

- Lists available brand kits and compares against the selected kit
- Uses design and brand-kit thumbnails when exact colors or fonts are not available from the API
- Marks findings as on brand, off brand, or can't verify
- Offers to hand off fixable items to `canva-edit-design` if the user wants changes made

## Inactive Skills

Skill drafts live in `plugins/canva/inactive-skills/`, the only package with
that folder. No client registers them: no manifest lists them and no `skills/`
folder holds them.

- `branded-presentation`
- `classroom-helper`
- `design-translation`
- `presentation-time-fitting`

## Installation

Each host uses the Canva MCP server at `https://mcp.canva.com/mcp`. Connect the
`canva` MCP server and sign in to Canva when prompted.

### Antigravity

Install from GitHub:

```bash
/plugin marketplace add canva-sdks/canva-skills
/plugin install canva@canva-skills
```

If you already added this marketplace before, refresh it instead:

```bash
/plugin marketplace update canva-skills
```

This works in Antigravity clients that support plugin marketplaces. 
See [.antigravity-plugin/README.md](.antigravity-plugin/README.md)
for details.

### Claude

Install from GitHub:

```bash
/plugin marketplace add canva-sdks/canva-skills
/plugin install canva@canva-skills
```

If you already installed Canva from this marketplace, update it:

```bash
/plugin marketplace update canva-skills
/plugin update canva@canva-skills
```

See [.claude-plugin/README.md](.claude-plugin/README.md) for Claude Code
installation and local testing.

### Cursor

Cursor Marketplace installs use `.cursor-plugin/marketplace.json` and
`plugins/canva-cursor/.cursor-plugin/plugin.json`. See
[.cursor-plugin/README.md](.cursor-plugin/README.md) for marketplace details.

To use the skills while working in this repo:

1. Open this repo in Cursor (`.cursor/mcp.json` and `.cursor/skills/` load automatically), or open `plugins/canva-cursor/` directly
2. In **Settings → MCP Tools**, connect the `canva` server and sign in with Canva
3. Use the skills naturally in agent chat — see [.cursor/README.md](.cursor/README.md) for details

### Codex

```bash
codex plugin marketplace add canva-sdks/canva-skills
codex plugin add canva@canva-skills
codex mcp login canva
```

If you already added this marketplace before, refresh it instead:

```bash
codex plugin marketplace upgrade canva-skills
```

Then start a new Codex thread and use `@canva` or ask for Canva workflows
naturally. See [.agents/plugins/README.md](.agents/plugins/README.md) for
details.

Codex uses `.agents/plugins/marketplace.json` to find the package at
`plugins/canva-codex/`, then `plugins/canva-codex/.codex-plugin/plugin.json` for
plugin metadata, `plugins/canva-codex/.mcp.json` for the Canva MCP server, and
`plugins/canva-codex/skills/` for the active skill set.

### ChatGPT

ChatGPT's plugin directory takes a zip of the Codex package, uploaded by hand in
OpenAI's portal. Every CI run on a pull request builds it: open the run from the
pull request's checks: its summary page has a "ChatGPT upload zip" heading
linking to `chatgpt-canva-<version>.zip`. Upload that file as
it is.

For main's zip, open the [ChatGPT zip · main](https://github.com/canva-sdks/canva-skills/releases/tag/chatgpt-zip)
release, the one marked Latest: every push to main replaces it with that commit's zip.
Nothing else publishes a zip unless a PR has the `chatgpt-test-release` label: then that PR's zip
is a Pre-release titled "Test build · PR #…", not for upload, rebuilt on each push and deleted when
the label comes off or the PR closes. To rebuild main's on demand, open Actions, pick "ChatGPT zip" and click "Run workflow" on `main`, or run:

```bash
gh workflow run chatgpt-zip.yml -R canva-sdks/canva-skills --ref main
```

## Usage

Simply reference the skills naturally in your conversations:

**Examples:**

```
# Agent guide
"Which Canva tool should I use to turn this outline into a deck?"
"Help me write a new Canva skill for monthly report designs"

# Social media resize
"Resize design DABcd1234ef for all social media platforms"

# Create flyer
"Make a flyer for our spring open day on 14 March"

# Social media campaign
"Create an Instagram campaign for our winter sale from example.com"

# Product ad
"Make an Instagram ad for this product photo: Trail Runner, $165, Shop now"

# Real estate listing video
"Make a walkthrough video of this listing from these photos and floor plan"

# Bulk create
"Bulk create designs from this spreadsheet using my brand template"

# Autofill
"Fill our sales pitch template with this account's numbers"

# Implement feedback
"Implement the feedback on my deck"

# Edit design
"Change the headline in this Canva design and make it bold"

# Design feedback
"Review this Canva design and tell me what to improve"

# Brand check
"Check this Canva design against my brand kit"
```

Works in Claude, Cursor, and Codex.

## Repository Structure

```
canva-skills/
├── LICENSE
├── README.md
├── AGENTS.md                             # Notes for coding agents changing the skills
├── scripts/check-packages.ts            # Package and version check, run in CI
├── scripts/compare-skills.ts            # Claude reviews skill copies that differ, run in CI
├── scripts/sync-skills.ts               # Copies a skill change to every host
├── skill-drift.json                      # Where a host's skills are meant to differ, and why
├── scripts/publish-dry-run.ts           # Rehearses a merge on GitHub for every client
├── scripts/packages.ts                  # What each client ships, shared with the tests
├── test/                             # Script tests; outside plugins/, so never packaged
│   ├── *.test.ts                     # Check tests, install-route compat tests, and real-CLI install tests
│   ├── test-repo.ts                  # Builds small fixture repos for the tests
│   └── git-http-server.ts            # Serves a repo over HTTP git for the install tests
├── package.json, tsconfig.json       # TypeScript and the SDK, for the type check and the skill review
├── .github/workflows/check-packages.yml
├── .agents/plugins/                      # Codex marketplace entrypoint
│   ├── README.md
│   └── marketplace.json
├── .claude-plugin/                       # Claude marketplace entrypoint
│   ├── README.md
│   └── marketplace.json
├── .cursor-plugin/                       # Cursor marketplace entrypoint
│   ├── README.md
│   └── marketplace.json
├── .cursor/                              # Cursor project config, not a marketplace
│   ├── README.md
│   ├── mcp.json
│   └── skills -> ../plugins/canva-cursor/skills
├── .antigravity-plugin/                  # Antigravity marketplace entrypoint
│   ├── README.md
│   └── marketplace.json
└── plugins/
    ├── canva/                            # Claude
    │   ├── README.md
    │   ├── .claude-plugin/plugin.json
    │   ├── .mcp.json
    │   ├── skills/
    │   └── inactive-skills/              # Skill drafts; no client registers them
    ├── canva-codex/                      # Codex
    │   ├── .codex-plugin/plugin.json
    │   ├── .mcp.json
    │   └── skills/
    ├── canva-cursor/                     # Cursor
    │   ├── .cursor-plugin/plugin.json
    │   ├── .cursor/                      # Config for opening the package directly
    │   ├── .mcp.json
    │   └── skills/
    └── canva-antigravity/                # Antigravity
        ├── plugin.json
        ├── mcp_config.json
        ├── .mcp.json
        └── skills/
```

## Contributing

To add a new skill:

1. Draft it in `plugins/canva/inactive-skills/<name>/`; only Claude's package keeps that folder. To ship it, copy it into the `skills/` folder of each client's package that should have it
2. Add a `SKILL.md` file with skill metadata and workflow
3. Follow the existing skill patterns for consistency
4. Register it in the manifests that list skills: `plugins/canva/.claude-plugin/plugin.json` and `plugins/canva-antigravity/plugin.json`. Codex and Cursor pick up everything in their `skills/` folder
5. Make the change in one client's package, then run `node scripts/sync-skills.ts --write --from <client>` to copy it to every host but Claude (add `--claude` for a Claude release). Adapting a copy to its host (tool names, steps it can't take) is fine; CI has Claude check the copies still say the same thing. When a change in substance is meant for one host only, record why in `skill-drift.json`
6. Leave every `version` alone: versions change in a release pull request (see [AGENTS.md](AGENTS.md#releasing)). Run `node scripts/check-packages.ts --base origin/main` to see what the change releases to each host
7. Update this README with the new skill

## License

Apache License 2.0 - see [LICENSE](LICENSE) for details.
