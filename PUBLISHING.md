# Publishing to each client

Canva's skills ship to four clients: Claude, Codex, Cursor and Antigravity.
Each client has its own plugin package, with its own copy of the skills and its
own version, so a change can go to one client without going to the others.

## Why each client has its own package

The clients don't give the model the same Canva tools. Each client connects to
Canva's MCP server with its own set of tools, and that set changes as features
roll out per client. Some clients can reply to comments or export a design, and
some can't. Some get design and image generation, and some don't. A skill
written for one shared folder has to hedge ("use whichever tool the host
exposes") or describe steps that a client can't take.

The listings also have different rules and release processes. Claude's
directory reviews each version of `plugins/canva` from this repo. The ChatGPT
and Codex directory, Cursor and Antigravity each review a submitted package.
With one shared folder, a fix needed for one listing changed every client at
once, and every client's version had to move together.

With a package per client:

- a skill can say exactly what that client can do
- a change ships only to the clients whose packages changed
- each client's version tells its users when their package changed

## Layout

| Client | Package | Manifest (holds `version`) | Marketplace entry |
| --- | --- | --- | --- |
| Claude | `plugins/canva/` | `.claude-plugin/plugin.json` | `.claude-plugin/marketplace.json` |
| Codex | `plugins/canva-codex/` | `.codex-plugin/plugin.json` | `.agents/plugins/marketplace.json` |
| Cursor | `plugins/canva-cursor/` | `.cursor-plugin/plugin.json` | `.cursor-plugin/marketplace.json` |
| Antigravity | `plugins/canva-antigravity/` | `plugin.json` | `.antigravity-plugin/marketplace.json` |

Claude keeps `plugins/canva/` because the Claude directory reads its manifest
from that path. Don't move or rename it. What Claude loads from it (its
manifest, `.mcp.json` and skills) is exactly as it was, so Claude stays on
1.3.0 and its users get nothing new. The split removed the other clients' old
manifests from it (`.codex-plugin/`, `.cursor-plugin/`, `.cursor/`,
`plugin.json`, `mcp_config.json`): every marketplace now points at its client's
own package, and an install pinned to an older commit keeps that commit's
files. Its `README.md` now describes it as Claude's package only.

It is also the only package with `inactive-skills/`, where skills are drafted.
No client registers them.

## Making a change

1. **Edit the packages that should change.** For a fix every client needs,
   make it in one client's package and copy it to the others with
   `node scripts/sync-skills.mjs --write --from <that client>`. For a client-specific change, edit
   only that client's package and record it in `skill-drift.json` (see
   [Keeping skills in sync](#keeping-skills-in-sync)).
2. **Bump the version of every client whose package changed**, in that
   client's manifest. Only what the client loads counts: its manifest, the
   files the manifest points to, its skills and their references, and its MCP
   config. READMEs and drafts don't. Leave the other clients alone.
3. **Run the check:**

   ```bash
   node scripts/check-packages.mjs --base origin/main
   ```

   It prints what this change releases to each client, and fails if a client's
   package changed without a version bump.

## Keeping skills in sync

Each client's copy of a skill may be adapted to that client: wording, the tools
and commands it has, steps it can't take. It must offer the same features: the
tasks, inputs, outputs, checks and questions to the user (such as approval
before saving) that the other clients could offer too. CI checks this with
`scripts/compare-skills.mjs`:

- Only skills the change touches in any client's package are checked, and then
  every client's copy of each. No client is the reference: the copies are
  compared with each other.
- A skill whose copies all match passes without a review.
- The rest go to Claude in one request, each version of a file shown once with
  the clients that share it. A skill passes when Claude finds every copy
  offers the same features, however differently it's worded; drift names the
  feature and the clients out of line.
- The **Skills** check shows a table of each reviewed skill, how to fix
  drift, what differs file by file, and the tokens the review used. Each
  finding is also annotated on that client's file in the PR's diff.
- A difference recorded in `skill-drift.json` passes without a review.
- To cap spend, a run reviews at most 20 skills and 400 KB; past that it fails
  without calling Claude. A new push to a PR cancels the run it
  replaces.

It needs an `ANTHROPIC_API_KEY` repository secret. Without one, as on pull
requests from forks, it compares word for word instead, like
`sync-skills.mjs`. If the key isn't scoped to a workspace, add an
`ANTHROPIC_WORKSPACE_ID` repository secret naming the workspace to bill.

```bash
npm install --no-save @anthropic-ai/sdk@1.18.0
ANTHROPIC_API_KEY=... node scripts/compare-skills.mjs
```

`skill-drift.json` records drift that is meant to be there, with a reason. Keep
it short: match the copies where you can, and record drift only when a client
can't take the change.

```json
{
  "missing": [
    { "client": "antigravity", "skill": "canva-agent-guide", "reason": "..." }
  ],
  "different": [
    { "client": "codex", "file": "canva-instagram-post/SKILL.md", "reason": "..." }
  ]
}
```

`missing` is a skill a client leaves out. `different` is a file, or a whole
skill folder, under `skills/` whose copy is meant to differ from the other
clients'. That client's copy is left out when the copies are compared.

```bash
node scripts/sync-skills.mjs                       # exact check
node scripts/sync-skills.mjs --write --from codex  # copy Codex's skills to every client
```

A missing skill always needs an entry. The checks fail on a record without a
reason, and on a record that no longer matches a difference, so the file
always lists exactly the drift there is. `--write` skips what the file records,
removes files the `--from` client no longer has, and leaves version bumps to you;
`check-packages.mjs` then says which clients need one.

## The check

`scripts/check-packages.mjs` runs on every pull request and push to `main`.
It checks that:

- each client's marketplace entry points at a package of its own
- each manifest has a version, and a marketplace entry that sets a version
  agrees with it
- every skill a manifest lists exists, and its `name` matches its folder
- in a manifest that lists its skills, no skill folder is left unlisted
- compared with the base branch, a client whose package changed has a higher
  version, and no client's version goes down

It compares what each client loads rather than file paths, so moving a package
or dropping files the client never reads doesn't count as a change. Each
client's `loads` in `scripts/packages.mjs` lists the files it reads by
convention; add to it when a client starts reading another one.

## Why a changed package needs a new version

The install tests show what each client does when a package changes but its
version doesn't:

- **Claude** never delivers the change. `claude plugin update` reports the
  plugin is already at the latest version, which matches Claude's docs: users
  don't get new commits while `version` stays the same.
- **Codex** delivers it anyway. `codex plugin marketplace upgrade` refreshes the
  installed copy in place, so users get the new skill under the old version
  number, and the number no longer says what they have.

Antigravity's docs also say to raise the version on every release so installed
clients see the update, and Cursor's and the Agent Plugins spec recommend
semantic versions.

## Releasing

The same as today: merge to `main`. This repo tags, zips and uploads nothing.
Users pick up the new version with the commands they already run:

| Client | How a release reaches users |
| --- | --- |
| Claude, GitHub marketplace | On merge. Users run `claude plugin marketplace update canva-skills` and `claude plugin update canva@canva-skills`, or turn on auto-update |
| Claude directory | Follows a branch of this repo. Each new version is scanned, and a reviewer publishes it unless auto-publish is granted |
| Codex, repo marketplace | On merge. Users run `codex plugin marketplace upgrade canva-skills` |
| ChatGPT and Codex directory | Not automated here. OpenAI's portal takes a zip upload, made by hand, and reviews each one |
| Cursor Marketplace | Reviewed from this repo. Listings are pinned to a commit, and Cursor re-reviews and re-syncs each update |
| Antigravity | Through Antigravity's partner intake form. Before you submit, run `agy plugin validate --strict plugins/canva-antigravity` so the package passes their checks; the publish dry run runs it too. Installed copies update when the version goes up |

None of the stores publish a review time, so a store release can lag the merge.
Merging to `main` is a release for Claude, so review Claude package changes
with that in mind.

## Checks every PR must pass

Each check in `.github/workflows/check-packages.yml` is its own job, so a PR
shows one GitHub check per thing checked, named for what it checks. Make them
required checks on `main` so a merge can't skip them:

| Check | What it does |
| --- | --- |
| Skills: each changed skill offers the same features in every client | Copies of each skill this change touches are compared across clients; copies that differ are reviewed by Claude (see [Keeping skills in sync](#keeping-skills-in-sync)) |
| Script tests: version check | `check-packages.test.mjs` |
| Script tests: skill copying and drift records | `sync-skills.test.mjs` |
| Script tests: AI skill comparison | `compare-skills.test.mjs` |
| Script tests: skill references and manifest paths | `skill-references.test.mjs` |
| Script tests: marketplace files | `marketplaces.test.mjs` |
| Versions: every package that changed has a new version | `check-packages.mjs` against the base branch |
| Compatibility: every way clients install today still works | `compat.test.mjs` against the base branch |
| Claude: plugin passes claude plugin validate --strict | `claude plugin validate --strict plugins/canva` |
| Claude: marketplace passes claude plugin validate --strict | `claude plugin validate --strict .` |
| Install: Claude Code and Codex install and update with their real CLIs | `install.test.mjs`: installs this branch, running the README's commands, and updates installs made from the base branch to exactly this branch's packages and versions |
| Publish dry run: Claude Code users update with the real CLI | One client's rehearsal of the merge, as below |
| Publish dry run: Codex users update with the real CLI | As below |
| Publish dry run: ChatGPT and Codex directory upload zip meets OpenAI's rules | As below |
| Publish dry run: Cursor Marketplace delivers the Cursor package | As below |
| Publish dry run: Antigravity marketplace delivers the Antigravity package | As below |
| Antigravity: plugin passes agy plugin validate --strict | The intake form wants zero errors |
| Zips: each platform's upload zip is built | `scripts/build-zips.sh`, uploaded as the run's `platform-zips` artifact |

Each **Publish dry run** check rehearses the merge on GitHub itself for one
client. It pushes a throwaway branch at `main`, installs from it the way users
install from `main` today, moves the branch to this PR merged into `main`, and
updates. Claude Code and Codex use their real CLIs and the README's commands.
Cursor and Antigravity have no CLI that installs plugins, so their checks clone
the branch from GitHub and follow their marketplace file to the package. The
ChatGPT check zips Codex's package as a hand upload would, unpacks it, and
checks OpenAI's rules (no symlinks, no lifecycle hooks, one MCP server, images
under 5 MiB); the zip is deleted, never uploaded. A check fails if its client
misses a change, loads a change under the same version (files it never reads
may go), ends up on another version than `main` would publish, goes down a
version, changes its MCP servers, or gets a manifest that isn't named `canva`,
has no version, or lists a skill that is missing or misnamed. Each deletes its
branch. A pull request from a fork can't push branches, so there these checks
are skipped. Run one client yourself with `node scripts/publish-dry-run.mjs
--repo <owner/name> --client <claude\|codex\|chatgpt\|cursor\|antigravity>`

## Tests

```bash
node --test scripts/check-packages.test.mjs
node --test scripts/sync-skills.test.mjs
node --test scripts/compare-skills.test.mjs
node --test scripts/skill-references.test.mjs
node --test scripts/marketplaces.test.mjs
node --test scripts/compat.test.mjs     # compares with origin/main; set COMPAT_BASE to change it
node --test scripts/install.test.mjs
```

- `check-packages.test.mjs` builds a small repo with this layout for each
  test, breaks one rule, and checks the check catches it.
- `compare-skills.test.mjs` stands in for Claude, so it needs no key: copies
  that match need no review, Claude's verdict passes or fails a skill, one
  request holds every changed skill with each version of a file once, only
  changed skills are checked, recorded drift and missing
  skills, a failed review, and the fallback without a key.
- `skill-references.test.mjs` checks that every skill a package's manifest
  lists, every other skill a skill hands off to, and every file a skill links
  to is in that client's own package, since an install only has its folder. It
  also checks every path in each client's manifest and marketplace entry, for
  all four clients: each exists, stays inside the package, and skills live in
  `skills/` with a `SKILL.md` named after its folder, none left unlisted.
- `marketplaces.test.mjs` checks each client's marketplace file against that
  client's documented rules (kebab-case names, `owner.name`; for Codex
  `interface.displayName`, a local `./` source, `policy` and `category`), that
  all four use the same marketplace name, and that the `canva` entry points
  inside `plugins/` at a package whose manifest has the same name and
  description.
- `sync-skills.test.mjs` covers an edit made for one client, a new file or
  skill only some clients have, recorded and stale drift, and `--write`.
- `compat.test.mjs` works out what each install route hands a client, on the
  base branch and on this one: the Claude marketplace and directory, the Codex
  marketplace, the Cursor Marketplace, Cursor opening this repo or the plugin
  folder, and the Antigravity marketplace. A route's paths, marketplace and
  plugin names, install policy, and MCP servers and URLs must never change.
  What it delivers (skills, MCP config, manifest) may change only with a higher
  version (Cursor's project folders follow the Cursor package's), and the
  version may never drop below the highest one that client can read today. It
  also checks every path the READMEs mention exists.
- `install.test.mjs` serves a copy of this branch as a git repo over HTTP and
  runs the README's install and update commands with the real Claude Code and
  Codex CLIs, in throwaway homes. It checks that each client gets exactly its
  own package, that a version bump for one client reaches only that client,
  what happens without a bump, and that installs made from the base branch
  update to exactly this branch's packages and versions, never going down.
  Whether a version had to go up is `check-packages.mjs`'s job, so a release
  for one client, or a docs-only change, passes. One test is pinned to the
  split itself: from `main` just before it to the commit that made it, Claude
  keeps 1.3.0 and every file, and Codex goes up with every skill file the same,
  word for word. It skips itself when either CLI is missing, except in CI.

## Research

`docs/publishing-research.md` collects what each client's docs say about
publishing, updates, layout and versioning, with a link for every claim, and
how other repos ship one plugin to several clients.

## Known gaps

- Every `.mcp.json` says it follows the Agent Plugins 1.0.0 schema, but that
  schema only accepts `stdio`, `streamable-http` or `sse` for `type`, so
  `"type": "http"` fails it. Claude accepts `"http"`. The schema also expects the
  file to be called `mcp.json`.
- Antigravity reads its MCP config from `mcp_config.json`, and its docs
  describe a `.antigravity-plugin/plugin.json` for repos that serve several
  clients, but not a `.antigravity-plugin/marketplace.json`.
- Cursor's package uses a `.cursor/skills` symlink. The spec allows symlinks
  that stay inside the plugin, but Cursor's docs don't say how it handles them.
- The skills are copied into each package by hand. Nothing yet reports where
  the copies differ.
- Cursor and Antigravity are checked by cloning from GitHub and following
  their marketplace file, not by the clients themselves: neither has a CLI that
  installs plugins without signing in. Store reviews (Claude directory, ChatGPT
  and Codex directory, Cursor Marketplace, Antigravity intake) can't be run from
  CI either.
