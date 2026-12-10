// What each client ships, read from the working tree or from a git ref.
// Shared by check-packages.ts and the tests.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join, posix } from 'node:path';

export interface Client {
  id: string;
  name: string;
  marketplace: string;
  manifest: string;
  loads: string[];
}

// Files read either from the working tree or from a git ref.
export interface Tree {
  label: string;
  read(path: string): Buffer | undefined;
  list(dir: string): string[];
}

// Parsed JSON from the repo; its shape is checked by the tests, not the compiler.
export type Json = Record<string, any>;

export type Report = (problem: string) => void;

export interface Loaded {
  dir: string;
  manifestPath: string;
  manifest: Json;
  entry: Json;
  skills: string[];
  skillDirs: string[];
  ships: (file: string) => boolean;
  hash: string;
}

// One entry per client. `manifest` is relative to the package folder, which
// each client's marketplace file names. `loads` is what the client reads by
// convention besides its manifest, the paths the manifest gives and its skills:
// only those count as a change that needs a version bump.
export const CLIENTS: Client[] = [
  { id: 'claude', name: 'Claude', marketplace: '.claude-plugin/marketplace.json', manifest: '.claude-plugin/plugin.json', loads: ['.mcp.json'] },
  // ChatGPT's upload of Codex's package also reads the portable root files.
  { id: 'codex', name: 'Codex', marketplace: '.agents/plugins/marketplace.json', manifest: '.codex-plugin/plugin.json', loads: ['.mcp.json', 'plugin.json', 'mcp.json', 'assets/logo.png'] },
  { id: 'cursor', name: 'Cursor', marketplace: '.cursor-plugin/marketplace.json', manifest: '.cursor-plugin/plugin.json', loads: ['.mcp.json', '.cursor/mcp.json', '.cursor/skills'] },
  { id: 'antigravity', name: 'Antigravity', marketplace: '.antigravity-plugin/marketplace.json', manifest: 'plugin.json', loads: ['mcp_config.json', 'mcp.json'] },
];
export const PLUGIN_NAME = 'canva';

// Read files either from the working tree or from a git ref.
export function workingTree(): Tree {
  return {
    label: 'working tree',
    // A symlink reads as its target path, which is how git stores it.
    read: (path: string) => {
      if (!existsSync(path) && !isLink(path)) return undefined;
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) return Buffer.from(readlinkSync(path));
      return stat.isFile() ? readFileSync(path) : undefined;
    },
    list: (dir: string) => {
      if (!existsSync(dir)) return [];
      const out: string[] = [];
      const walk = (rel: string) => {
        for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
          const child = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory() && !entry.isSymbolicLink()) walk(child);
          else out.push(child);
        }
      };
      walk('');
      return out;
    },
  };
}

function isLink(path: string) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

export function gitRef(ref: string): Tree {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'buffer', stdio: ['ignore', 'pipe', 'ignore'] });
  return {
    label: ref,
    read: (path: string) => {
      try {
        return git('show', `${ref}:${path}`);
      } catch {
        return undefined;
      }
    },
    list: (dir: string) => {
      try {
        const prefix = dir.endsWith('/') ? dir : `${dir}/`;
        return git('ls-tree', '-r', '--name-only', ref, '--', prefix)
          .toString()
          .split('\n')
          .filter(Boolean)
          .map(p => p.slice(prefix.length));
      } catch {
        return [];
      }
    },
  };
}

export function readJson(tree: Tree, path: string, report: Report): Json | undefined {
  const raw = tree.read(path);
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(raw.toString());
  } catch (e) {
    report(`${path} in ${tree.label} is not valid JSON (${(e as Error).message})`);
    return undefined;
  }
}

const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

// The files a manifest points to, other than its skills.
export const manifestPaths = (manifest: Json): string[] => Object.entries(manifest).filter(([k]) => k !== 'skills').flatMap(([, v]) => strings(v))
  .filter(v => !/\s|:\/\//.test(v) && (v.startsWith('.') || v.includes('/')))
  .map(v => posix.normalize(v).replace(/\/$/, ''));

function packageDir(entry: Json): string | undefined {
  const source = typeof entry.source === 'string' ? entry.source : entry.source?.path;
  return source ? posix.normalize(source).replace(/^\.\//, '').replace(/\/$/, '') : undefined;
}

// What one client ships, as found in `tree`. Problems are only reported for
// the tree being checked, never for the base it is compared with.
export function loadClient(tree: Tree, client: Client, report: Report = () => {}): Loaded | undefined {
  const market = readJson(tree, client.marketplace, report);
  if (!market) {
    if (tree.read(client.marketplace) === undefined) report(`${client.marketplace} is missing`);
    return undefined;
  }
  const entry: Json | undefined = (market.plugins ?? []).find((p: Json) => p.name === PLUGIN_NAME);
  const dir = entry && packageDir(entry);
  if (!entry || !dir) {
    report(`${client.marketplace} has no "${PLUGIN_NAME}" plugin with a source folder`);
    return undefined;
  }
  const manifestPath = `${dir}/${client.manifest}`;
  const manifest = readJson(tree, manifestPath, report);
  if (!manifest) {
    if (tree.read(manifestPath) === undefined) report(`${manifestPath} is missing`);
    return undefined;
  }

  const skillDirs = [...new Set(tree.list(`${dir}/skills`).map(p => p.split('/')[0]))].sort();
  let skills: string[] = skillDirs;
  if (Array.isArray(manifest.skills)) {
    skills = manifest.skills.map((s: string) => posix.basename(posix.normalize(s))).sort();
  }

  // Hash what the client loads by its path inside the package, so moving a
  // package or dropping files the client never reads isn't a change. The
  // manifest is hashed without its version, which is what a release changes.
  const loads = [...client.loads, ...manifestPaths(manifest), ...skills.map(s => `skills/${s}`)];
  const ships = (file: string) => file === client.manifest || loads.some(p => file === p || file.startsWith(`${p}/`));
  const hash = createHash('sha256');
  for (const file of tree.list(dir).filter(ships).sort()) {
    let content: Buffer | string = tree.read(`${dir}/${file}`) ?? '';
    if (file === client.manifest) {
      const { version: _, ...rest } = manifest;
      content = JSON.stringify(rest);
    }
    hash.update(`${file}\0`);
    hash.update(content);
    hash.update('\0');
  }

  return { dir, manifestPath, manifest, entry, skills, skillDirs, ships, hash: hash.digest('hex') };
}

export function compareVersions(a: unknown, b: unknown): number {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}
