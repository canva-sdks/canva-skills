// Every client's marketplace file follows that client's documented rules, points
// at its own package, and agrees with the other clients' files and its manifest.
//
//   node --test test/marketplaces.test.ts

import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTS, PLUGIN_NAME, loadClient, readJson, workingTree } from '../scripts/packages.ts';
import { makeRepo, skill } from './test-repo.ts';
import type { Tree, Json } from '../scripts/packages.ts';

const here = dirname(fileURLToPath(import.meta.url));
const KEBAB = /^[a-z0-9]+(?:[-.][a-z0-9]+)*$/;
// developers.openai.com/codex/plugins/build.md
const INSTALLATION = ['AVAILABLE', 'INSTALLED_BY_DEFAULT', 'NOT_AVAILABLE'];
// docs.grok.com/build/agents-window/reference/plugins (Cursor)
const MAX_BYTES = 10 * 1024 * 1024;

export function marketplaceProblems(tree: Tree): string[] {
  const problems: string[] = [];
  const names = new Map<string, string>();
  for (const client of CLIENTS) {
    const file = client.marketplace;
    const say = (m: string) => problems.push(`${file}: ${m}`);
    const market = readJson(tree, file, say);
    if (!market) {
      if (tree.read(file) === undefined) say('is missing');
      continue;
    }
    if (tree.read(file)!.length > MAX_BYTES) say('is over 10 MB');
    if (!KEBAB.test(market.name ?? '')) say(`"name" must be kebab-case, not ${JSON.stringify(market.name)}`);
    names.set(client.name, market.name);

    if (client.id === 'codex') {
      if (!market.interface?.displayName) say('needs "interface.displayName", the title Codex shows');
    } else if (!market.owner?.name) {
      say('needs "owner.name"');
    }

    const plugins = Array.isArray(market.plugins) ? market.plugins : [];
    if (!Array.isArray(market.plugins)) say('needs a "plugins" array');
    const seen = new Set();
    for (const p of plugins) {
      if (!KEBAB.test(p.name ?? '')) say(`plugin name must be kebab-case, not ${JSON.stringify(p.name)}`);
      if (seen.has(p.name)) say(`lists plugin "${p.name}" twice`);
      seen.add(p.name);
    }
    const entry = plugins.find(p => p.name === PLUGIN_NAME);
    if (!entry) {
      say(`has no "${PLUGIN_NAME}" plugin`);
      continue;
    }

    const path = client.id === 'codex' ? entry.source?.path : entry.source;
    if (client.id === 'codex') {
      if (entry.source?.source !== 'local') say('"canva" needs "source": {"source": "local", "path": ...}');
      if (!INSTALLATION.includes(entry.policy?.installation)) say(`"policy.installation" must be one of ${INSTALLATION.join(', ')}`);
      if (!entry.policy?.authentication) say('"canva" needs "policy.authentication"');
      if (!entry.category) say('"canva" needs a "category"');
    }
    if (typeof path !== 'string') {
      say('"canva" has no source path');
      continue;
    }
    const normal = posix.normalize(path);
    if (!path.startsWith('./') || normal.startsWith('..') || posix.isAbsolute(normal)) {
      say(`source ${path} must start with ./ and stay inside the repo`);
      continue;
    }
    if (!normal.startsWith('plugins/')) say(`source ${path} must be a package in plugins/`);

    const pkg = loadClient(tree, client, say);
    if (!pkg) continue;
    if (pkg.manifest.name !== entry.name) say(`plugin "${entry.name}" doesn't match ${pkg.manifestPath}'s name "${pkg.manifest.name}"`);
    if (entry.description && pkg.manifest.description && entry.description !== pkg.manifest.description) {
      say(`the "canva" description differs from ${pkg.manifestPath}'s`);
    }
  }
  if (new Set(names.values()).size > 1) {
    problems.push(`marketplace names differ, but install commands use one name: ${[...names].map(([c, n]) => `${c} ${n}`).join(', ')}`);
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

const check = (dir: string) => inRepo(dir, () => marketplaceProblems(workingTree()));

// The fixture repo, with marketplace files shaped like the real ones.
function validRepo() {
  const repo = makeRepo(join(here, '../scripts/sync-skills.ts'));
  const description = 'Canva skills.';
  for (const c of CLIENTS) {
    repo.json(c.marketplace, m => {
      if (c.id === 'codex') {
        m.interface = { displayName: 'Canva Skills' };
        Object.assign(m.plugins[0], { policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity' });
      } else {
        m.owner = { name: 'Canva' };
      }
      m.plugins[0].description = description;
    });
  }
  for (const m of ['plugins/canva/.claude-plugin/plugin.json', 'plugins/canva-codex/.codex-plugin/plugin.json', 'plugins/canva-cursor/.cursor-plugin/plugin.json', 'plugins/canva-antigravity/plugin.json']) {
    repo.json(m, j => (j.description = description));
  }
  return repo;
}

test("every client's marketplace file in this repository passes", () => {
  assert.deepEqual(check(join(here, '..')), []);
});

test('each marketplace rule fails when it is broken', () => {
  const cases: [string, (m: Json) => unknown, RegExp][] = [
    ['.cursor-plugin/marketplace.json', m => (m.name = 'Canva Skills'), /"name" must be kebab-case/],
    ['.antigravity-plugin/marketplace.json', m => (m.name = 'canva-other'), /marketplace names differ/],
    ['.claude-plugin/marketplace.json', m => delete m.owner, /\.claude-plugin\/marketplace\.json: needs "owner\.name"/],
    ['.agents/plugins/marketplace.json', m => delete m.interface, /needs "interface\.displayName"/],
    ['.agents/plugins/marketplace.json', m => delete m.plugins[0].category, /needs a "category"/],
    ['.agents/plugins/marketplace.json', m => (m.plugins[0].policy.installation = 'YES'), /"policy\.installation" must be one of/],
    ['.agents/plugins/marketplace.json', m => delete m.plugins[0].policy.authentication, /needs "policy\.authentication"/],
    ['.agents/plugins/marketplace.json', m => (m.plugins[0].source = './plugins/canva-codex'), /needs "source": \{"source": "local"/],
    ['.cursor-plugin/marketplace.json', m => (m.plugins[0].source = 'plugins/canva-cursor'), /must start with \.\/ and stay inside the repo/],
    ['.cursor-plugin/marketplace.json', m => (m.plugins[0].source = './../elsewhere'), /must start with \.\/ and stay inside the repo/],
    ['.claude-plugin/marketplace.json', m => m.plugins.push({ ...m.plugins[0] }), /lists plugin "canva" twice/],
    ['.antigravity-plugin/marketplace.json', m => (m.plugins[0].name = 'canva-ag'), /has no "canva" plugin/],
    ['.cursor-plugin/marketplace.json', m => (m.plugins[0].description = 'Other words.'), /description differs from plugins\/canva-cursor\/\.cursor-plugin\/plugin\.json/],
  ];
  for (const [file, change, expected] of cases) {
    const repo = validRepo();
    assert.deepEqual(check(repo.dir), [], 'the fixture passes before the change');
    repo.json(file, change);
    assert.match(check(repo.dir).join('\n'), expected, String(change));
  }
});

test("a marketplace plugin named differently from its package's manifest fails", () => {
  const repo = validRepo();
  repo.json('plugins/canva-antigravity/plugin.json', m => (m.name = 'canva-ag'));
  repo.write('plugins/canva-antigravity/skills/canva-a/SKILL.md', skill('canva-a'));
  assert.match(check(repo.dir).join('\n'), /plugin "canva" doesn't match plugins\/canva-antigravity\/plugin\.json's name "canva-ag"/);
});

test('a missing or broken marketplace file fails', () => {
  const missing = validRepo();
  missing.git('rm', '-qf', '.antigravity-plugin/marketplace.json');
  assert.match(check(missing.dir).join('\n'), /\.antigravity-plugin\/marketplace\.json: is missing/);
  const broken = validRepo();
  broken.write('.cursor-plugin/marketplace.json', '{ not json');
  assert.match(check(broken.dir).join('\n'), /\.cursor-plugin\/marketplace\.json: .*not valid JSON/);
});
