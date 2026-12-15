# AGENTS.md

Guidance for coding agents working in this repository. `CLAUDE.md` imports this
file; keep shared guidance here, not there.

This file holds only what the other docs do not. Read these first:

- [README.md](README.md): what the repo is, the host layout, the active and
  inactive skills, and install steps.
- Section 6 of
  [`canva-agent-guide`](plugins/canva/skills/canva-agent-guide/SKILL.md): how
  to write or change a skill, with a template and a checklist.
- The `README.md` in a host folder (`.claude-plugin/`, `.agents/plugins/`,
  `.cursor-plugin/`, `.antigravity-plugin/`, `.cursor/`) before changing that
  host's files.

Whatever lands on `main` is what users install, so treat every merge as a
release of the skill text.

## Layout

| Host | Package | Manifest (holds `version`) | Skills it loads |
| --- | --- | --- | --- |
| Claude | `plugins/canva/` | `.claude-plugin/plugin.json` | the ones its manifest lists |
| Codex | `plugins/canva-codex/` | `.codex-plugin/plugin.json` | every folder in `skills/` |
| Cursor | `plugins/canva-cursor/` | `.cursor-plugin/plugin.json` | every folder in `skills/` |
| Antigravity | `plugins/canva-antigravity/` | `plugin.json` | the ones its manifest lists |

Each package is installed on its own, so a skill can only use files and hand
off to skills that are in the same package.

## Invariants

- **One package per host.** Each host has its own copy of every skill it
  ships, in its package's `skills/` folder (see [Layout](#layout)). Changing
  one host's copy changes only that host.
- **Two manifests list skills by name.** Adding, renaming or removing an active
  skill means updating `plugins/canva/.claude-plugin/plugin.json` and the
  Antigravity manifest `plugins/canva-antigravity/plugin.json`. Codex and Cursor discover
  `./skills/` on their own.
- **Keep symlinks intact.** `.cursor/skills` and `plugins/canva-cursor/.cursor/skills`
  are symlinks to Cursor's skills folder. Do not replace them with copies.
- **Versions change only in a release pull request.** Feature pull requests
  leave every `version` alone. See [Releasing](#releasing).
- **Keep `[skill:<name>]` tags.** Skills that require this `user_intent`
  prefix must keep it on every Canva tool call, including repeat and repair
  calls. Do not put the user's raw prompt in `user_intent`.
- **Shared reference files stay identical.** `references/publish-links.md`
  exists in four skills in every package, so sixteen copies. Change all copies
  together.
- **What Claude loads is a Claude release.** Merging a change to Claude's
  manifest, `.mcp.json` or skills in `plugins/canva/`, or to `.claude-plugin/`,
  reaches new Claude installs at once and existing ones at Claude's next
  release (see [Releasing](#releasing)). Leave them alone unless the change is a
  Claude release. Its README and `inactive-skills/` can change without one.
- **`plugins/canva/plugin.json` and `mcp_config.json` stay where they are.**
  Registries outside this repository install from that path, so moving or
  deleting them breaks installs there. Claude doesn't load them. They list
  skills in Claude's `skills/` folder, so keep every path in them valid.
- **A skill's folder name is its name.** `name:` in its `SKILL.md`
  frontmatter must match the folder.
- **Skills stay the same for every host.** Make the copies match before you
  reach for `skill-drift.json`, and add an entry only when a host can't take
  the change and the user agrees. Recorded today: Antigravity's
  `canva-social-media-campaign` keeps its narrative video steps in
  `references/narrative-video.md`, because Antigravity reads only the first
  24,000 bytes of a `SKILL.md` body.
- **Every difference between copies needs a reason.** A copy may be worded for
  its host (its tools, commands and UI, or a step it does another way)
  without a record. A copy that gives users different features needs a
  `skill-drift.json` entry, or the change is drift.
- **Drafts go in `plugins/canva/inactive-skills/`.** No host loads them.

## When you change a skill, suggest it for the other hosts

Most changes are wanted in more than one host. Don't stop at the copy you
were asked to change, and don't change the other copies without asking.

1. Make the change you were asked for, in that host's copy.
2. Find the other copies: `ls -d plugins/*/skills/<skill>`.
3. For each, decide whether the change applies there, given that host's
   tools, commands and UI, and how it would need adapting.
4. Before you finish, suggest them in one list and ask once, for example:

   > Also apply this to Codex and Cursor (same change) and Antigravity (adapted:
   > it has no export tool)? Claude's copy is left alone: changing it is a
   > Claude release.

5. On yes, make the change in each copy, adapted where the host differs. If
   the copies matched before, `node scripts/sync-skills.ts --write --from <client>`
   copies it to every host at once except Claude, and you record Claude's copy
   as `different` until Claude's next release. Add `--claude` only for a Claude
   release.
6. A host the user leaves out, whose copy now gives users different features
   from the others, needs a `skill-drift.json` entry with the reason. Ask before
   adding one:

   ```json
   { "client": "codex", "file": "canva-social-media-campaign/SKILL.md", "reason": "<what Codex users get differently, and why>" }
   ```

   `file` is one file, or the skill folder for the whole skill. Wording a copy
   for its host, without changing what users get, needs no entry. A recorded
   copy is left out of the comparison, and `--write` doesn't overwrite it.

### A change across many skills

For a change that touches several skills, such as a renamed tool or a new
approval step, find every copy with `grep -rl '<text>' plugins/*/skills`. Show
the user the skills and hosts it would change, as one table, and ask which
to change before you make them.

## Other changes

### Bring a copy back in line

Copy another host's version over it, for example
`node scripts/sync-skills.ts --write --from cursor` (add `--claude` when the
copy is Claude's), or edit it by hand. Delete
its `different` entry: the checks fail while an entry names a copy that
matches again.

### Ship a skill to some hosts only

1. Put the folder in the `skills/` of each host that should have it. Add it
   to Claude's and Antigravity's manifests if they get it.
2. For each host that leaves it out, add a `missing` entry:

   ```json
   { "client": "antigravity", "skill": "canva-agent-guide", "reason": "<why Antigravity leaves it out>" }
   ```

3. Check that no skill those hosts ship mentions the skill. The references
   test fails on a hand-off to a skill the host doesn't ship.

To take a skill away from one host later, delete its folder and its manifest
entry, and add the `missing` entry.

### Add a new skill

1. Draft it in `plugins/canva/inactive-skills/<name>/`.
2. Suggest which hosts should get it, as above. Copy it into the `skills/`
   of each one, written for that host, and list it in Claude's and
   Antigravity's manifests if they get it. Adding it to Claude is a Claude
   release.
3. Record `missing` for the hosts that leave it out, and add it to the
   README.

### Rename a skill

Rename the folder and its `name:` in every host's copy. Update the
manifests that list it, its entries in `skill-drift.json`, and every skill
that mentions it.


## Verification

There is no `bin/verify`. Run these from the repository root before handing
off a change.

```bash
npx tsc && node --test test/check-packages.test.ts test/sync-skills.test.ts test/compare-skills.test.ts test/skill-references.test.ts test/marketplaces.test.ts
node scripts/sync-skills.ts
node scripts/check-packages.ts --base origin/main
```

- `sync-skills.ts` passes when every copy matches or is recorded. CI also
  runs `compare-skills.ts`, which reviews the copies that differ, for every
  skill the PR touches, and passes copies that offer the same features however
  they're worded.
- `check-packages.ts` prints what the change releases to each host. A host
  whose files changed under the same version shows as waiting for a release,
  which is expected in a feature PR. In CI that step is [optional], so it's
  reported but doesn't fail the check.
- `skill-references.test.ts` checks every manifest and marketplace path, every
  skill a skill hands off to, and every file a skill links to.
- `marketplaces.test.ts` checks each marketplace file against its host's
  rules, and that all four agree with each other and with their manifests.

| The check says | Do this |
| --- | --- |
| `skills/<file> has N versions` | Copy the change to the other hosts with `--write --from <client>`, or record the copy that's meant to differ |
| `<Client> doesn't ship <skill>` | Copy it in, or add a `missing` entry |
| `... matches now. Remove the entry.` / `... ships it now. Remove the entry.` | Delete that `skill-drift.json` entry |
| `hands off to <skill>, which <Client> doesn't ship` | Ship that skill to the host, or reword the hand-off |
| `links to <path>, which isn't in its package` | Copy the file into that host's skill, or drop the link |
| `has drifted in <clients>` | Make the copies offer the same features, or record why one differs |


Check every tracked JSON file parses:

```bash
for f in $(git ls-files '*.json'); do jq empty "$f" || echo "INVALID $f"; done
```

Run the validator for each host whose manifest lists the skill you changed.
Claude and Antigravity list skills by name, so a skill can be in one and not
the other. Codex and Cursor load every folder under their package's `skills/`
and have no validator here. To see which manifests list a skill:

```bash
grep -l 'skills/canva-<name>"' plugins/canva/.claude-plugin/plugin.json plugins/canva-antigravity/plugin.json
```

If `plugins/canva/.claude-plugin/plugin.json` lists it, or you changed a
Claude manifest, run both:

```bash
claude plugin validate ./plugins/canva
```

```bash
claude plugin validate .
```

If `plugins/canva-antigravity/plugin.json` lists it, or you changed an Antigravity
manifest, run the Antigravity CLI:

```bash
agy plugin validate ./plugins/canva-antigravity
```

If a validator is not installed, say which one you skipped.

Check that every active skill is in both manifests that list skills, and that
each folder matches its `name`:

```bash
python3 -I - <<'EOF'
import json, os, re
for root, manifest in [("plugins/canva/skills", "plugins/canva/.claude-plugin/plugin.json"), ("plugins/canva-antigravity/skills", "plugins/canva-antigravity/plugin.json")]:
    dirs = set(os.listdir(root))
    listed = {os.path.basename(p) for p in json.load(open(manifest))["skills"]}
    print(manifest, "missing:", sorted(dirs - listed), "extra:", sorted(listed - dirs))
for root in ["plugins/canva/skills", "plugins/canva-codex/skills", "plugins/canva-cursor/skills", "plugins/canva-antigravity/skills"]:
    for d in sorted(os.listdir(root)):
        name = re.search(r"^name:\s*(\S+)", open(f"{root}/{d}/SKILL.md", encoding="utf-8").read(), re.M).group(1)
        if name != d:
            print("name mismatch:", f"{root}/{d}", "!=", name)
EOF
```

Load the package in Claude Code to try a skill end to end:

```bash
claude --plugin-dir ./plugins/canva
```

These checks cover structure only. Whether a skill works needs a real run
against the Canva MCP server with a signed-in Canva account; say so when you
have not done that run.

## Releasing

Existing Claude users get skill changes only when the `version` in
`plugins/canva/.claude-plugin/plugin.json` changes. Until a release, merged
skill changes reach new installs only.

Cut a release only when a maintainer asks for one:

1. Pick a version higher than every version in the manifests.
2. In one pull request that changes nothing else, set that version in every
   file the command below lists: the four `plugin.json` manifests, one in
   each package under `plugins/`, and the `metadata.version` of the Claude, Cursor and
   Antigravity marketplace catalogs.
3. Run the checks under [Verification](#verification), then check that every
   manifest prints the same version:

```bash
for f in .claude-plugin/marketplace.json .cursor-plugin/marketplace.json .antigravity-plugin/marketplace.json plugins/canva/.claude-plugin/plugin.json plugins/canva-codex/.codex-plugin/plugin.json plugins/canva-cursor/.cursor-plugin/plugin.json plugins/canva-antigravity/plugin.json; do printf '%s %s\n' "$(jq -r '.version // .metadata.version' "$f")" "$f"; done
```

## Git and pull requests

- Branch from `main`; changes land through pull requests on
  `canva-sdks/canva-skills`.
- Keep each PR to one skill or one concern. Commit subjects are plain
  imperative sentences describing the outcome, for example
  "Tag every campaign skill Canva call and keep prompts out of user_intent".
- When a PR changes what a skill does, update its README entry in the same PR.
