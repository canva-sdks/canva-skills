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

## Invariants

- **One source of skills.** Edit skills only under `plugins/canva/skills/`.
  Do not copy a skill into a host folder or fork a host-specific variant; that
  was tried and removed. Keep skill wording host-neutral.
- **Two manifests list skills by name.** Adding, renaming or removing an active
  skill means updating `plugins/canva/.claude-plugin/plugin.json` and the
  Antigravity manifest `plugins/canva/plugin.json`. Codex and Cursor discover
  `./skills/` on their own.
- **Keep symlinks intact.** `.cursor/skills` and `plugins/canva/.cursor/skills`
  are symlinks to the skills folder. Do not replace them with copies.
- **Versions change only in a release pull request.** Feature pull requests
  leave every `version` alone. See [Releasing](#releasing).
- **Keep `[skill:<name>]` tags.** Skills that require this `user_intent`
  prefix must keep it on every Canva tool call, including repeat and repair
  calls. Do not put the user's raw prompt in `user_intent`.
- **Shared reference files stay identical.** `references/publish-links.md`
  exists in four skills. Change all copies together.

## Verification

There is no `bin/verify` or test runner. Run these from the repository root
before handing off a change.

Check every tracked JSON file parses:

```bash
for f in $(git ls-files '*.json'); do jq empty "$f" || echo "INVALID $f"; done
```

Run the validator for each host whose manifest lists the skill you changed.
Claude and Antigravity list skills by name, so a skill can be in one and not
the other. Codex and Cursor load every folder under `plugins/canva/skills/`
and have no validator here. To see which manifests list a skill:

```bash
grep -l 'skills/canva-<name>"' plugins/canva/.claude-plugin/plugin.json plugins/canva/plugin.json
```

If `plugins/canva/.claude-plugin/plugin.json` lists it, or you changed a
Claude manifest, run both:

```bash
claude plugin validate ./plugins/canva
```

```bash
claude plugin validate .
```

If `plugins/canva/plugin.json` lists it, or you changed an Antigravity
manifest, run the Antigravity CLI:

```bash
agy plugin validate --strict ./plugins/canva
```

If a validator is not installed, say which one you skipped.

Check that every active skill is in both manifests that list skills, and that
each folder matches its `name`:

```bash
python3 -I - <<'EOF'
import json, os, re
root = "plugins/canva/skills"
dirs = set(os.listdir(root))
for manifest in ["plugins/canva/.claude-plugin/plugin.json", "plugins/canva/plugin.json"]:
    listed = {os.path.basename(p) for p in json.load(open(manifest))["skills"]}
    print(manifest, "missing:", sorted(dirs - listed), "extra:", sorted(listed - dirs))
for d in sorted(dirs):
    name = re.search(r"^name:\s*(\S+)", open(f"{root}/{d}/SKILL.md", encoding="utf-8").read(), re.M).group(1)
    if name != d:
        print("name mismatch:", d, "!=", name)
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
   file the command below lists: the four `plugin.json` manifests under
   `plugins/canva/` and the `metadata.version` of the Claude, Cursor and
   Antigravity marketplace catalogs.
3. Run the checks under [Verification](#verification), then check that every
   manifest prints the same version:

```bash
for f in .claude-plugin/marketplace.json .cursor-plugin/marketplace.json .antigravity-plugin/marketplace.json plugins/canva/.claude-plugin/plugin.json plugins/canva/.codex-plugin/plugin.json plugins/canva/.cursor-plugin/plugin.json plugins/canva/plugin.json; do printf '%s %s\n' "$(jq -r '.version // .metadata.version' "$f")" "$f"; done
```

## Git and pull requests

- Branch from `main`; changes land through pull requests on
  `canva-sdks/canva-skills`.
- Keep each PR to one skill or one concern. Commit subjects are plain
  imperative sentences describing the outcome, for example
  "Tag every campaign skill Canva call and keep prompts out of user_intent".
- When a PR changes what a skill does, update its README entry in the same PR.
