// Checks that a branch doesn't break any way a client installs from this repo
// today. For each route it resolves what the client receives on the base
// branch (main) and on HEAD. The route itself (paths, marketplace and plugin
// names, policy) must never change. What it delivers (skills, MCP config,
// manifest) may change only along with a higher version.
//
//   node --test test/compat.test.ts                  # base: origin/main
//   COMPAT_BASE=upstream/main node --test test/compat.test.ts

import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { compareVersions } from '../scripts/packages.ts';
import type { Json } from '../scripts/packages.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const BASE = process.env.COMPAT_BASE ?? 'origin/main';
try {
  git('rev-parse', '--verify', '--quiet', `${BASE}^{commit}`);
} catch {
  throw new Error(`${BASE} is not a commit here. Fetch it, or set COMPAT_BASE to the branch this merges into.`);
}

// Every blob at a ref: path -> { mode, oid }. Equal oids mean equal content.
function snapshot(ref: string) {
  const files = new Map<string, { mode: string; oid: string }>();
  for (const line of git('ls-tree', '-r', '--full-tree', ref).split('\n').filter(Boolean)) {
    const [meta, path] = line.split('\t') as [string, string];
    const [mode, , oid] = meta.split(' ') as [string, string, string];
    files.set(path, { mode, oid });
  }
  const read = (path: string) => git('cat-file', '-p', files.get(path)!.oid);
  // Follow symlinks, as a client reading the checkout would.
  const resolve = (path: string): string => {
    const parts = posix.normalize(path).split('/');
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join('/');
      if (files.get(prefix)?.mode === '120000') {
        const target = posix.join(posix.dirname(prefix), read(prefix).trim());
        return resolve([target, ...parts.slice(i)].join('/'));
      }
    }
    return posix.normalize(path);
  };
  const json = (path: string): Json => JSON.parse(read(resolve(path)));
  const has = (path: string) => files.has(resolve(path));
  const under = (dir: string) => {
    const d = resolve(dir).replace(/\/$/, '');
    return [...files.keys()].filter(p => p.startsWith(`${d}/`)).map(p => p.slice(d.length + 1));
  };
  return { ref, files, read, resolve, json, has, under };
}

const sourceDir = (entry: Json) =>
  posix.normalize(typeof entry.source === 'string' ? entry.source : entry.source.path).replace(/\/$/, '');

// What one plugin folder gives a client: its skills (every file in each, by
// content), its MCP config, and its manifest.
type Snap = ReturnType<typeof snapshot>;

function pluginAt(snap: Snap, dir: string, manifestPath: string, { skillsDir }: { skillsDir?: string } = {}) {
  const manifest = snap.json(`${dir}/${manifestPath}`);
  let skillDirs: string[];
  if (skillsDir) {
    skillDirs = [...new Set(snap.under(skillsDir).map(p => p.split('/')[0]))].map(s => `${skillsDir}/${s}`);
  } else if (Array.isArray(manifest.skills)) {
    skillDirs = manifest.skills.map((s: string) => posix.join(dir, s));
  } else {
    const base = posix.join(dir, typeof manifest.skills === 'string' ? manifest.skills : 'skills');
    skillDirs = [...new Set(snap.under(base).map(p => p.split('/')[0]))].map(s => posix.join(base, s));
  }
  const skills: Record<string, Record<string, string>> = {};
  for (const skillDir of skillDirs) {
    const files: Record<string, string> = {};
    for (const file of snap.under(skillDir).sort()) files[file] = snap.files.get(snap.resolve(`${skillDir}/${file}`))!.oid;
    skills[posix.basename(skillDir)] = files;
  }
  return { manifest, skills };
}

function mcp(snap: Snap, path: string): Json | undefined {
  return snap.has(path) ? JSON.parse(snap.read(snap.resolve(path))) : undefined;
}

// Each client spells the server differently (url, serverUrl, an npx arg), so compare names and URLs.
function servers(config: Json | undefined) {
  return Object.fromEntries(
    Object.entries(config?.mcpServers ?? {}).map(([name, s]) => [name, JSON.stringify(s).match(/https?:\/\/[^"]+/g) ?? []]),
  );
}

// Each way a client installs from this repo today, as the README describes.
const ROUTES: Record<string, (snap: Snap) => Json> = {
  'Claude marketplace (/plugin marketplace add)': snap => {
    const market = snap.json('.claude-plugin/marketplace.json');
    const entry = market.plugins.find((p: Json) => p.name === 'canva');
    const dir = sourceDir(entry);
    return { client: 'claude', dir, market: market.name, entry: entry.name, ...pluginAt(snap, dir, '.claude-plugin/plugin.json'), mcp: mcp(snap, `${dir}/.mcp.json`) };
  },
  // The Claude directory is registered against this path, so it must not move.
  'Claude directory (plugins/canva)': snap => ({
    client: 'claude',
    dir: 'plugins/canva',
    ...pluginAt(snap, 'plugins/canva', '.claude-plugin/plugin.json'),
    mcp: mcp(snap, 'plugins/canva/.mcp.json'),
  }),
  'Codex marketplace (codex plugin marketplace add)': snap => {
    const market = snap.json('.agents/plugins/marketplace.json');
    const entry = market.plugins.find((p: Json) => p.name === 'canva');
    const dir = sourceDir(entry);
    return { client: 'codex', dir, market: market.name, entry: entry.name, policy: entry.policy, ...pluginAt(snap, dir, '.codex-plugin/plugin.json'), mcp: mcp(snap, `${dir}/.mcp.json`) };
  },
  'Cursor Marketplace': snap => {
    const market = snap.json('.cursor-plugin/marketplace.json');
    const entry = market.plugins.find((p: Json) => p.name === 'canva');
    const dir = sourceDir(entry);
    return { client: 'cursor', dir, market: market.name, entry: entry.name, ...pluginAt(snap, dir, '.cursor-plugin/plugin.json'), mcp: mcp(snap, `${dir}/.mcp.json`) };
  },
  'Cursor, opening the plugin folder (.cursor/)': snap => {
    const dir = sourceDir(snap.json('.cursor-plugin/marketplace.json').plugins.find((p: Json) => p.name === 'canva'));
    const { skills, manifest } = pluginAt(snap, dir, '.cursor-plugin/plugin.json', { skillsDir: `${dir}/.cursor/skills` });
    return { skills, mcp: mcp(snap, `${dir}/.cursor/mcp.json`), follows: manifest.version };
  },
  'Cursor, opening this repo (.cursor/)': snap => {
    const dir = sourceDir(snap.json('.cursor-plugin/marketplace.json').plugins.find((p: Json) => p.name === 'canva'));
    const { skills, manifest } = pluginAt(snap, dir, '.cursor-plugin/plugin.json', { skillsDir: '.cursor/skills' });
    return { skills, mcp: mcp(snap, '.cursor/mcp.json'), follows: manifest.version };
  },
  'Antigravity marketplace': snap => {
    const market = snap.json('.antigravity-plugin/marketplace.json');
    const entry = market.plugins.find((p: Json) => p.name === 'canva');
    const dir = sourceDir(entry);
    return {
      client: 'antigravity',
      dir,
      market: market.name,
      entry: entry.name,
      ...pluginAt(snap, dir, 'plugin.json'),
      mcp: mcp(snap, `${dir}/mcp_config.json`),
      logoFound: (() => {
        const logo = snap.json(`${dir}/plugin.json`).logo;
        return !logo || snap.has(`${dir}/${logo}`);
      })(),
    };
  },
};

// When a package holds several manifests, a client may report the version from
// one it wasn't named for: on main today Codex shows the root plugin.json's
// version, not .codex-plugin/plugin.json's. So a route's version on the base is
// the highest in any manifest that client reads.
const READS: Record<string, string[]> = {
  claude: ['.claude-plugin/plugin.json'],
  codex: ['.codex-plugin/plugin.json', 'plugin.json'],
  cursor: ['.cursor-plugin/plugin.json', 'plugin.json'],
  antigravity: ['.antigravity-plugin/plugin.json', 'plugin.json'],
};
function highestVersion(snap: Snap, dir: string, client: string) {
  return READS[client]!
    .filter(m => snap.has(`${dir}/${m}`))
    .map(m => snap.json(`${dir}/${m}`).version)
    .filter(v => /^\d+\.\d+\.\d+$/.test(v ?? ''))
    .sort(compareVersions)
    .at(-1);
}

const base = snapshot(BASE);
const head = snapshot('HEAD');
const withoutVersion = ({ version: _, ...rest }: Json) => rest;

for (const [route, resolve] of Object.entries(ROUTES)) {
  test(`${route}: still works, and changes only with a new version`, t => {
    const before = resolve(base);
    const after = resolve(head);

    for (const key of ['market', 'entry', 'policy', 'logoFound']) {
      assert.deepEqual(after[key], before[key], `the same ${key}, so existing installs keep resolving`);
    }
    assert.ok(Object.keys(after.skills).length > 0, 'it still delivers skills');
    assert.deepEqual(servers(after.mcp), servers(before.mcp), 'the same MCP servers at the same URLs, whatever the version');

    const delivered = (r: Json) => ({ skills: r.skills, mcp: r.mcp, manifest: r.manifest && withoutVersion(r.manifest) });
    const changed = !isDeepStrictEqual(delivered(after), delivered(before));
    t.diagnostic(changed ? 'delivers something different from the base' : 'delivers exactly what the base does');
    if (!before.manifest) {
      // Cursor's project folders have no version of their own; they change with the Cursor package's.
      if (changed) assert.ok(compareVersions(after.follows, before.follows) > 0, `this changes what the route delivers but Cursor stays ${after.follows}`);
      return;
    }
    const seen = highestVersion(base, before.dir, before.client);
    assert.ok(
      compareVersions(after.manifest.version, seen) >= 0,
      `version ${after.manifest.version} is below ${seen}, which some clients show for this package today`,
    );
    const order = compareVersions(after.manifest.version, before.manifest.version);
    if (changed && order === 0) {
      assert.deepEqual(delivered(after), delivered(before), `this changes what the route delivers but keeps version ${after.manifest.version}`);
    }
  });
}

test('every path the READMEs point at still exists', () => {
  const readmes = [...head.files.keys()].filter(p => /(^|\/)README\.md$/.test(p) && !p.includes('/skills/'));
  const missing = [];
  for (const readme of readmes) {
    for (const line of head.read(readme).split('\n')) {
      const paths = [...line.matchAll(/`((?:\.?[\w.-]+\/)+[\w.-]*|[\w.-]+\.(?:json|md))`/g)].map(m => m[1]);
      // A path can be relative to the repo, the README or a folder above it, or a folder named on the same line (as in a table row).
      const above = readme.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));
      const dirs = ['', ...above, ...paths.filter(p => p.endsWith('/'))];
      for (const path of paths) {
        if (!/^(\.|plugins\/|scripts\/|docs\/|inactive-skills\/)/.test(path)) continue;
        const exists = dirs.some(d => {
          const p = posix.join(d, path).replace(/\/$/, '');
          return head.has(p) || head.under(p).length > 0;
        });
        if (!exists) missing.push(`${readme}: ${path}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
