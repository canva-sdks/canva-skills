// What shipped skills may say: no paths from Canva's internal repository, only
// the MCP server URL their own package configures, and `[skill:<name>]` tags
// that name the skill they sit in.
//
//   node --test test/skill-content.test.ts

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTS, loadClient, readJson, workingTree } from '../scripts/packages.ts';
import { makeRepo, skill } from './test-repo.ts';
import type { Client, Loaded, Tree } from '../scripts/packages.ts';

const here = dirname(fileURLToPath(import.meta.url));

// Top-level folders of Canva's monorepo, and its `<service>_server/` style ones.
const INTERNAL = /`(?:(?:ecosystem|web|infrastructure|tools|proto|protos|backend|services|developer_platform|phoenix)\/|[a-z0-9_]+_(?:server|client|frontend|worker)\/)[^`]*`/g;
const MCP_URL = /https:\/\/[a-z0-9.-]*canva\.com\/[^\s)`'"<>]*\bmcp\b[^\s)`'"<>]*/g;
const TAG = /\[skill:([a-z0-9-]+)\]/g;

type Pkg = { client: Client; pkg: Loaded };

function packages(tree: Tree): Pkg[] {
  return CLIENTS.map(client => ({ client, pkg: loadClient(tree, client) })).filter((p): p is Pkg => !!p.pkg);
}

function textFiles(tree: Tree, dir: string): [string, string][] {
  return tree.list(dir).filter(f => /\.(md|json|txt|ya?ml)$/.test(f)).map(f => [f, tree.read(`${dir}/${f}`)!.toString()]);
}

export function internalPaths(tree: Tree): string[] {
  return textFiles(tree, 'plugins').flatMap(([file, text]) =>
    [...new Set(text.match(INTERNAL) ?? [])].map(path => `plugins/${file} names ${path}, a path in Canva's internal repository`));
}

// Files skill-drift.json lets differ for a client, such as Claude's copies
// that wait for its next release.
function drifted(tree: Tree, client: Client): (file: string) => boolean {
  const entries = (readJson(tree, 'skill-drift.json', () => {})?.different ?? []).filter((d: { client: string }) => d.client === client.id);
  return file => entries.some((d: { file: string }) => file === d.file || file.startsWith(`${d.file}/`));
}

export function mcpUrls(tree: Tree): string[] {
  const problems: string[] = [];
  for (const { client, pkg } of packages(tree)) {
    const config = textFiles(tree, pkg.dir).filter(([f]) => f.endsWith('.json') && !f.startsWith('skills/'));
    const configured = new Set(config.flatMap(([, text]) => text.match(MCP_URL) ?? []));
    const waits = drifted(tree, client);
    for (const [file, text] of textFiles(tree, `${pkg.dir}/skills`)) {
      if (waits(file)) continue;
      for (const url of new Set(text.match(MCP_URL) ?? [])) {
        if (!configured.has(url)) problems.push(`${client.name}'s ${file} names ${url}, but its package configures ${[...configured].join(', ') || 'no Canva MCP server'}`);
      }
    }
  }
  return problems;
}

// Canva counts a skill's calls by its `[skill:<name>]` prefix in `user_intent`.
export function tags(tree: Tree): string[] {
  const problems: string[] = [];
  const tagged = new Map<string, string[]>();
  const all = packages(tree);
  for (const { client, pkg } of all) {
    for (const name of pkg.skills) {
      const files = textFiles(tree, `${pkg.dir}/skills/${name}`).filter(([f]) => f.endsWith('.md'));
      const named = new Set(files.flatMap(([, text]) => [...text.matchAll(TAG)].map(m => m[1])));
      for (const other of [...named].filter(n => n !== name)) problems.push(`${client.name}'s ${name} tags its calls [skill:${other}]`);
      if (named.has(name)) tagged.set(name, [...(tagged.get(name) ?? []), client.name]);
    }
  }
  for (const { client, pkg } of all) {
    for (const name of pkg.skills) {
      const has = tagged.get(name)?.includes(client.name);
      // Codex's package is ChatGPT's listing, whose every skill is counted.
      if (!has && client.id === 'codex') problems.push(`Codex's ${name} has no [skill:${name}] tag; every skill in ChatGPT's listing needs one`);
      else if (!has && tagged.has(name)) problems.push(`${client.name}'s ${name} has no [skill:${name}] tag, though ${tagged.get(name)!.join(', ')}'s copy does`);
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

const check = (dir: string) => inRepo(dir, () => [...internalPaths(workingTree()), ...mcpUrls(workingTree()), ...tags(workingTree())]);
const fixture = () => {
  const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
  for (const pkg of ['canva', 'canva-codex', 'canva-cursor', 'canva-antigravity']) {
    repo.write(`plugins/${pkg}/skills/canva-a/SKILL.md`, skill('canva-a', 'Prefix every `user_intent` with `[skill:canva-a]`.'));
    if (pkg !== 'canva-antigravity') repo.write(`plugins/${pkg}/skills/canva-b/SKILL.md`, skill('canva-b', 'Prefix every `user_intent` with `[skill:canva-b]`.'));
  }
  return repo;
};

test('every shipped skill passes the content checks', () => {
  assert.deepEqual(check(join(here, '..')), []);
});

test('the fixture passes the content checks', () => {
  assert.deepEqual(check(fixture().dir), []);
});

test('a skill that names a path in Canva\'s internal repository fails', () => {
  const repo = fixture();
  repo.write('plugins/canva-cursor/skills/canva-b/SKILL.md', skill('canva-b', 'Check the manifests in `ecosystem/agent_connector_server/toolgen/tools/` first.'));
  assert.match(check(repo.dir).join('\n'), /canva-cursor\/skills\/canva-b\/SKILL\.md names `ecosystem\/agent_connector_server\/toolgen\/tools\/`/);
});

test('a skill that names a different MCP server from its package\'s config fails', () => {
  const repo = fixture();
  repo.write('plugins/canva-antigravity/skills/canva-a/SKILL.md', skill('canva-a', 'Find the server (`https://api.canva.com/connect/v1/mcp`). `[skill:canva-a]`'));
  assert.match(check(repo.dir).join('\n'), /Antigravity's canva-a\/SKILL\.md names https:\/\/api\.canva\.com\/connect\/v1\/mcp, but its package configures https:\/\/mcp\.canva\.com\/mcp/);
});

test('an old MCP URL in a copy skill-drift.json holds back passes', () => {
  const repo = fixture();
  repo.write('plugins/canva/skills/canva-a/SKILL.md', skill('canva-a', 'Find the server (`https://api.canva.com/connect/v1/mcp`). `[skill:canva-a]`'));
  repo.write('skill-drift.json', { missing: [], different: [{ client: 'claude', file: 'canva-a/SKILL.md', reason: 'Waits for a Claude release.' }] });
  assert.deepEqual(check(repo.dir), []);
});

test('a skill in Codex\'s package without its tag fails', () => {
  const repo = fixture();
  repo.write('plugins/canva-codex/skills/canva-b/SKILL.md', skill('canva-b'));
  assert.match(check(repo.dir).join('\n'), /Codex's canva-b has no \[skill:canva-b\] tag/);
});

test('a copy that drops a tag its other copies keep fails', () => {
  const repo = fixture();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a'));
  assert.match(check(repo.dir).join('\n'), /Cursor's canva-a has no \[skill:canva-a\] tag, though Claude, Codex, Antigravity's copy does/);
});

test('a tag copied from another skill fails', () => {
  const repo = fixture();
  repo.write('plugins/canva-codex/skills/canva-b/SKILL.md', skill('canva-b', 'Prefix every `user_intent` with `[skill:canva-a]`.'));
  assert.match(check(repo.dir).join('\n'), /Codex's canva-b tags its calls \[skill:canva-a\]/);
});
