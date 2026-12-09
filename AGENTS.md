# AGENTS.md

These notes are for coding agents changing this repository's skills. If you
are only using Canva's skills, ignore them. `CLAUDE.md` imports this file; keep
shared guidance here, not there.

Each AI client has its own package, with its own copy of every skill it ships,
written for that client's tools. Nothing is shared: changing one client's copy
changes only that client. [PUBLISHING.md](PUBLISHING.md) has the background.
Whatever lands on `main` is what users install, so treat every merge as a
release of the skill text.

This file holds only what the other docs do not. Read these first:

- [README.md](README.md): what the repo is, the host layout, the active and
  inactive skills, and install steps.
- Section 6 of `canva-agent-guide`, in any client's copy (for example
  [Claude's](plugins/canva/skills/canva-agent-guide/SKILL.md)): how to write
  or change a skill, with a template and a checklist.
- The `README.md` in a client's marketplace folder (`.claude-plugin/`,
  `.agents/plugins/`, `.cursor-plugin/`, `.antigravity-plugin/`, `.cursor/`)
  before changing that client's files.

## Layout

| Client | Package | Manifest (holds `version`) | Skills it loads |
| --- | --- | --- | --- |
| Claude | `plugins/canva/` | `.claude-plugin/plugin.json` | the ones its manifest lists |
| Codex | `plugins/canva-codex/` | `.codex-plugin/plugin.json` | every folder in `skills/` |
| Cursor | `plugins/canva-cursor/` | `.cursor-plugin/plugin.json` | every folder in `skills/` |
| Antigravity | `plugins/canva-antigravity/` | `plugin.json` | the ones its manifest lists |

Each package is installed on its own, so a skill can only use files and hand
off to skills that are in the same package.

## When you change a skill, suggest it for the other clients

Most changes are wanted in more than one client. Don't stop at the copy you
were asked to change, and don't change the other copies without asking.

1. Make the change you were asked for, in that client's copy.
2. Find the other copies: `ls -d plugins/*/skills/<skill>`.
3. For each, decide whether the change applies there, given that client's
   tools, commands and UI, and how it would need adapting.
4. Before you finish, suggest them in one list and ask once, for example:

   > Also apply this to Codex and Cursor (same change) and Antigravity (adapted:
   > it has no export tool)? Claude's copy is left alone: changing it is a
   > Claude release.

5. On yes, make the change in each copy, adapted where the client differs. If
   the copies matched before, `node scripts/sync-skills.ts --write --from <client>`
   copies it to every client at once, Claude's package included. Unless this
   is a Claude release, undo it there with `git checkout -- plugins/canva` and
   record Claude's copy as `different` until Claude's next release.
6. A client the user leaves out, whose copy now gives users different features
   from the others, needs a `skill-drift.json` entry with the reason. Ask before
   adding one:

   ```json
   { "client": "codex", "file": "canva-thumbnail-maker/SKILL.md", "reason": "<what Codex users get differently, and why>" }
   ```

   `file` is one file, or the skill folder for the whole skill. Wording a copy
   for its client, without changing what users get, needs no entry. A recorded
   copy is left out of the comparison, and `--write` doesn't overwrite it.

### A change across many skills

For a change that touches several skills, such as a renamed tool or a new
approval step, find every copy with `grep -rl '<text>' plugins/*/skills`. Show
the user the skills and clients it would change, as one table, and ask which
to change before you make them.

## Rules

- **What Claude loads is a Claude release.** Merging a change to Claude's
  manifest, `.mcp.json` or skills in `plugins/canva/`, or to `.claude-plugin/`,
  releases Claude. Leave them alone unless the change is a Claude release, and
  note Claude fixes that can wait in PUBLISHING.md for its next release. Its
  README and `inactive-skills/` can change without one. Existing Claude users
  get skill changes only when the `version` in
  `plugins/canva/.claude-plugin/plugin.json` changes; until then, merged
  changes reach new installs only.
- **Bump only the clients whose loaded files changed.** That means the
  manifest, the files it points to, the skills it loads, and the MCP config.
  READMEs and drafts don't count. A patch bump is enough. Don't bump a client
  to match another; versions are per client.
- **Two manifests list skills by name.** Adding, renaming or removing a skill
  in Claude or Antigravity means updating that client's manifest too. Codex
  and Cursor load every folder in `skills/` on their own.
- **A skill's folder name is its name.** `name:` in its `SKILL.md`
  frontmatter must match the folder.
- **Skills stay the same for every client.** Make the copies match before you
  reach for `skill-drift.json`, and add an entry only when a client can't take
  the change and the user agrees. Recorded today: Antigravity's
  `canva-social-media-campaign` keeps its narrative video steps in
  `references/narrative-video.md`, because Antigravity reads only the first
  24,000 bytes of a `SKILL.md` body.
- **Every difference between copies needs a reason.** A copy may be worded for
  its client (its tools, commands and UI, or a step it does another way)
  without a record. A copy that gives users different features needs a
  `skill-drift.json` entry, or the change is drift.
- **Keep `[skill:<name>]` tags.** Skills that require this `user_intent`
  prefix must keep it on every Canva tool call, including repeat and repair
  calls. Don't put the user's raw prompt in `user_intent`.
- **Shared reference files stay identical.** `references/publish-links.md` is
  in four skills in every package. Change all of them together: the checks
  compare one file across clients, not across skills.
- **Keep symlinks intact.** `.cursor/skills` and
  `plugins/canva-cursor/.cursor/skills` link to Cursor's `skills/` folder.
  Don't replace them with copies.
- **Drafts go in `plugins/canva/inactive-skills/`.** No client loads them.

## Other changes

### Bring a copy back in line

Copy another client's version over it, for example
`node scripts/sync-skills.ts --write --from cursor`, or edit it by hand. Delete
its `different` entry: the checks fail while an entry names a copy that
matches again. Bump that client.

### Ship a skill to some clients only

1. Put the folder in the `skills/` of each client that should have it. Add it
   to Claude's and Antigravity's manifests if they get it.
2. For each client that leaves it out, add a `missing` entry:

   ```json
   { "client": "antigravity", "skill": "canva-agent-guide", "reason": "<why Antigravity leaves it out>" }
   ```

3. Check that no skill those clients ship mentions the skill. The references
   test fails on a hand-off to a skill the client doesn't ship.

To take a skill away from one client later, delete its folder and its manifest
entry, add the `missing` entry, and bump that client.

### Add a new skill

1. Draft it in `plugins/canva/inactive-skills/<name>/`.
2. Suggest which clients should get it, as above. Copy it into the `skills/`
   of each one, written for that client, and list it in Claude's and
   Antigravity's manifests if they get it. Adding it to Claude is a Claude
   release.
3. Record `missing` for the clients that leave it out, bump the rest, and add
   it to the README.

### Rename a skill

Rename the folder and its `name:` in every client's copy. Update the
manifests that list it, its entries in `skill-drift.json`, and every skill
that mentions it. Bump every client that ships it.

## Before you finish

There's no `bin/verify`. Run these from the repository root before handing off
a change:

```bash
npx tsc && node --test test/check-packages.test.ts test/sync-skills.test.ts test/compare-skills.test.ts test/skill-references.test.ts test/marketplaces.test.ts
node scripts/sync-skills.ts
node scripts/check-packages.ts --base origin/main
```

- `sync-skills.ts` passes when every copy matches or is recorded. CI also
  runs `compare-skills.ts`, which reviews the copies that differ, for every
  skill the PR touches, and passes copies that offer the same features however
  they're worded.
- `check-packages.ts` prints what the change releases to each client. It
  fails when a changed client has no new version; in CI that step is
  [optional], so it's reported but doesn't fail the check.
- `skill-references.test.ts` checks every manifest and marketplace path, every
  skill a skill hands off to, and every file a skill links to.
- `marketplaces.test.ts` checks each marketplace file against its client's
  rules, and that all four agree with each other and with their manifests.

| The check says | Do this |
| --- | --- |
| `skills/<file> has N versions` | Copy the change to the other clients with `--write --from <client>`, or record the copy that's meant to differ |
| `<Client> doesn't ship <skill>` | Copy it in, or add a `missing` entry |
| `... matches now. Remove the entry.` / `... ships it now. Remove the entry.` | Delete that `skill-drift.json` entry |
| `<package> changed but its version is still X` | Bump that client's `version`, or undo the change |
| `hands off to <skill>, which <Client> doesn't ship` | Ship that skill to the client, or reword the hand-off |
| `links to <path>, which isn't in its package` | Copy the file into that client's skill, or drop the link |
| `has drifted in <clients>` | Make the copies offer the same features, or record why one differs |

Run the validator for each client whose package you changed; CI runs all
three. Claude and Antigravity list skills by name, so a skill can be in one and
not the other. To see which manifests list a skill:

```bash
grep -l 'skills/canva-<name>"' plugins/canva/.claude-plugin/plugin.json plugins/canva-antigravity/plugin.json
```

Then run the validators that apply:

```bash
claude plugin validate --strict plugins/canva
claude plugin validate --strict .
agy plugin validate plugins/canva-antigravity
```

If a validator isn't installed, say which one you skipped. Load a package to
try a skill end to end, for example `claude --plugin-dir ./plugins/canva`.

Check every tracked JSON file parses. The checks above parse the manifests,
MCP configs, marketplace files and `skill-drift.json`, but not the rest, such
as `package.json`:

```bash
for f in $(git ls-files '*.json'); do jq empty "$f" || echo "INVALID $f"; done
```

Check that Claude's and Antigravity's manifests list every skill in their
packages, and that each folder matches its `name` in every package. The tests
cover both: `skill-references.test.ts` checks names, and `check-packages.ts`
fails on a skill missing from a manifest that lists skills. This prints the
same in one place:

```bash
python3 -I - <<'EOF'
import glob, json, os, re
for pkg, manifest in [("plugins/canva", ".claude-plugin/plugin.json"), ("plugins/canva-antigravity", "plugin.json")]:
    dirs = set(os.listdir(f"{pkg}/skills"))
    listed = {os.path.basename(p) for p in json.load(open(f"{pkg}/{manifest}"))["skills"]}
    print(f"{pkg}/{manifest}", "missing:", sorted(dirs - listed), "extra:", sorted(listed - dirs))
for path in sorted(glob.glob("plugins/*/skills/*/SKILL.md")):
    folder = os.path.basename(os.path.dirname(path))
    name = re.search(r"^name:\s*(\S+)", open(path, encoding="utf-8").read(), re.M).group(1)
    if name != folder:
        print("name mismatch:", path, "!=", name)
EOF
```

These checks cover structure only. Whether a skill works needs a real run
against the Canva MCP server with a signed-in Canva account; say so when you
haven't done that run.

## Releasing

Each client releases on its own, when its `version` goes up. Cut a Claude
release only when a maintainer asks for one.

1. Pick a version higher than the client's current one. A patch bump is
   enough.
2. Set it in the client's manifest and, for Claude, Cursor and Antigravity, in
   the `metadata.version` of its marketplace catalog (`.claude-plugin/`,
   `.cursor-plugin/`, `.antigravity-plugin/`). Codex's catalog has no version.
3. Run the checks under [Before you finish](#before-you-finish), then check
   that each client's manifest and catalog print the same version:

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
