// Every skill a client's package lists or mentions, and every file a skill
// links to, must be inside that client's package: an install only has its own
// folder.
//
//   node --test test/skill-references.test.ts

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTS, loadClient, workingTree } from '../scripts/packages.ts';
import { makeRepo, skill } from './test-repo.ts';
import type { Client, Tree, Loaded } from '../scripts/packages.ts';
import type { Repo } from './test-repo.ts';

const here = dirname(fileURLToPath(import.meta.url));
const LINK = /(?:\]\(|`)((?:\.{1,2}\/)*(?:references|scripts|assets|templates|examples)\/[^)`\s#<>]+)/g;
const isPath = (v: unknown): v is string => typeof v === 'string' && !/\s|:\/\//.test(v) && (v.startsWith('.') || v.includes('/'));
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const exists = (tree: Tree, path: string) => tree.read(path) !== undefined || tree.list(path).length > 0;

// Every path a marketplace entry or manifest gives must exist, and a manifest's
// paths must stay inside its package.
function manifestPaths(tree: Tree, client: Client, pkg: Loaded): string[] {
  const problems: string[] = [];
  for (const path of strings(pkg.entry).filter(isPath)) {
    if (!exists(tree, posix.normalize(path))) problems.push(`${client.marketplace} points to ${path}, which doesn't exist`);
  }
  for (const path of strings(pkg.manifest).filter(isPath)) {
    const full = posix.normalize(posix.join(pkg.dir, path)).replace(/\/$/, '');
    if (!`${full}/`.startsWith(`${pkg.dir}/`)) problems.push(`${pkg.manifestPath} points to ${path}, outside ${pkg.dir}`);
    else if (!exists(tree, full)) problems.push(`${pkg.manifestPath} points to ${path}, which isn't in ${pkg.dir}`);
  }
  const listed = Array.isArray(pkg.manifest.skills) ? pkg.manifest.skills : [pkg.manifest.skills ?? './skills/'];
  for (const path of listed.filter(p => typeof p === 'string')) {
    const full = posix.normalize(posix.join(pkg.dir, path)).replace(/\/$/, '');
    const ok = Array.isArray(pkg.manifest.skills) ? posix.dirname(full) === `${pkg.dir}/skills` : full === `${pkg.dir}/skills`;
    if (!ok) problems.push(`${pkg.manifestPath} lists skills at ${path}; skills live in ${pkg.dir}/skills/`);
  }
  for (const name of pkg.skillDirs.filter(s => !pkg.skills.includes(s))) {
    problems.push(`${pkg.dir}/skills/${name} isn't in ${pkg.manifestPath}, so ${client.name} never loads it`);
  }
  for (const name of pkg.skillDirs) {
    const text = tree.read(`${pkg.dir}/skills/${name}/SKILL.md`)?.toString();
    const declared = text?.match(/^name:\s*["']?([^"'\n]+?)["']?\s*$/m)?.[1];
    if (text === undefined) problems.push(`${pkg.dir}/skills/${name} has no SKILL.md`);
    else if (declared !== name) problems.push(`${pkg.dir}/skills/${name}/SKILL.md is named ${declared ?? 'nothing'}, not ${name}`);
  }
  return problems;
}

export function unreachable(tree: Tree): string[] {
  const problems: string[] = [];
  const packages = CLIENTS.map(client => ({ client, pkg: loadClient(tree, client, m => problems.push(`${client.name}: ${m}`)) })).filter((p): p is { client: Client; pkg: Loaded } => !!p.pkg);
  const known = new Set(packages.flatMap(p => p.pkg.skillDirs));
  for (const { client, pkg } of packages) {
    problems.push(...manifestPaths(tree, client, pkg));
    const files = tree.list(`${pkg.dir}/skills`);
    const has = (path: string) => files.some(f => f === path || f.startsWith(`${path}/`));
    for (const name of pkg.skills.filter(s => !pkg.skillDirs.includes(s))) {
      problems.push(`${client.name}'s manifest lists ${name}, which isn't in ${pkg.dir}/skills/`);
    }
    for (const file of files.filter(f => f.endsWith('.md') && pkg.skills.includes(f.split('/')[0]))) {
      const text = tree.read(`${pkg.dir}/skills/${file}`)!.toString();
      const own = file.split('/')[0];
      for (const name of new Set(text.match(/\bcanva-[a-z0-9-]+\b/g) ?? [])) {
        if (name !== own && known.has(name) && !pkg.skills.includes(name)) {
          problems.push(`${client.name}'s ${file} hands off to ${name}, which ${client.name} doesn't ship`);
        }
      }
      for (const [, link] of text.matchAll(LINK)) {
        const fromFile = posix.normalize(posix.join(posix.dirname(file), link));
        const fromSkill = posix.normalize(posix.join(own, link));
        if (!has(fromFile) && !has(fromSkill)) problems.push(`${client.name}'s ${file} links to ${link}, which isn't in its package`);
      }
    }
  }
  return problems;
}

function inRepo<T>(dir: string, fn: () => T): T {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    return fn();
  } finally {
    process.chdir(cwd);
  }
}

test('every skill and file this repository references is in the package that needs it', () => {
  assert.deepEqual(inRepo(join(here, '..'), () => unreachable(workingTree())), []);
});

// Registries outside this repository install from this path, so it can't move.
test('plugins/canva keeps the manifest that outside registries install from', () => {
  const dir = join(here, '../plugins/canva');
  const manifest = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'));
  for (const path of [manifest.logo, ...manifest.skills.map((s: string) => `${s}/SKILL.md`)]) {
    assert.ok(existsSync(join(dir, path)), `plugins/canva/plugin.json points to ${path}, which isn't there`);
  }
  const mcp = JSON.parse(readFileSync(join(dir, 'mcp_config.json'), 'utf8'));
  assert.ok(mcp.mcpServers.canva.serverUrl, 'plugins/canva/mcp_config.json names the Canva MCP server');
});

test('a skill that hands off to a skill its client doesn\'t ship fails', () => {
  const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
  repo.write('plugins/canva-antigravity/skills/canva-a/SKILL.md', skill('canva-a', 'Then hand off to canva-b.'));
  assert.match(inRepo(repo.dir, () => unreachable(workingTree())).join('\n'), /Antigravity's canva-a\/SKILL\.md hands off to canva-b, which Antigravity doesn't ship/);
});

test('a link to a file missing from the package fails, wherever the file is linked from', () => {
  const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'See [formats](references/formats.md).'));
  repo.write('plugins/canva-cursor/skills/canva-a/references/formats.md', 'Formats.\n');
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'See [formats](references/formats.md).'));
  const problems = inRepo(repo.dir, () => unreachable(workingTree()));
  assert.match(problems.join('\n'), /Codex's canva-a\/SKILL\.md links to references\/formats\.md, which isn't in its package/);
  assert.doesNotMatch(problems.join('\n'), /Cursor/);
});

test('a manifest that lists a skill the package doesn\'t have fails', () => {
  const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
  repo.json('plugins/canva/.claude-plugin/plugin.json', m => m.skills.push('./skills/canva-gone'));
  assert.match(inRepo(repo.dir, () => unreachable(workingTree())).join('\n'), /canva-gone/);
});

test('every path in every client\'s manifest and marketplace entry is checked', () => {
  const cases: [(r: Repo) => void, RegExp][] = [
    [r => r.json('plugins/canva-cursor/.cursor-plugin/plugin.json', m => { m.skills = './skill/'; }), /plugin\.json lists skills at \.\/skill\//],
    [r => r.json('plugins/canva-codex/.codex-plugin/plugin.json', m => { m.mcpServers = './mcp.json'; }), /canva-codex\/\.codex-plugin\/plugin\.json points to \.\/mcp\.json, which isn't in/],
    [r => r.json('plugins/canva-antigravity/plugin.json', m => { m.logo = 'assets/logo.svg'; }), /points to assets\/logo\.svg/],
    [r => r.json('plugins/canva-antigravity/plugin.json', m => { m.skills = ['../canva/skills/canva-a']; }), /outside plugins\/canva-antigravity/],
    [r => r.json('plugins/canva/.claude-plugin/plugin.json', m => { m.skills = ['./skills/canva-a']; }), /canva-b isn't in plugins\/canva\/\.claude-plugin\/plugin\.json, so Claude never loads it/],
    [r => r.write('plugins/canva-codex/skills/canva-b/SKILL.md', skill('canva-c')), /canva-b\/SKILL\.md is named canva-c, not canva-b/],
    [r => r.write('plugins/canva-cursor/skills/canva-z/notes.md', 'x\n'), /canva-cursor\/skills\/canva-z has no SKILL\.md/],
    [r => r.json('.agents/plugins/marketplace.json', m => { m.plugins[0].logo = './assets/missing.svg'; }), /\.agents\/plugins\/marketplace\.json points to \.\/assets\/missing\.svg/],
  ];
  for (const [change, expected] of cases) {
    const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
    assert.deepEqual(inRepo(repo.dir, () => unreachable(workingTree())), []);
    change(repo);
    assert.match(inRepo(repo.dir, () => unreachable(workingTree())).join('\n'), expected);
  }
});
