#!/usr/bin/env node
// Dry-runs merging this change on GitHub. A throwaway branch starts at what main
// publishes now; every client installs from it; the branch then moves to this
// change, as a merge moves main, and every client updates. Then the branch is
// deleted.
//
// Claude Code and Codex run the README's commands with their real CLIs. Cursor
// and Antigravity have no CLI that installs plugins, so for them it clones the
// branch from GitHub and follows their marketplace file to the package, as their
// marketplaces do. For the ChatGPT and Codex directory it zips Codex's package,
// as a hand upload would, and checks the zip against OpenAI's rules; the zip is
// deleted with everything else.
//
//   node scripts/publish-dry-run.ts --repo owner/name [--client claude,codex,chatgpt,cursor,antigravity]
//                                    [--base origin/main] [--head HEAD] [--id name]
//
// Needs push access to the repo, and the claude or codex CLI for those clients.
// In CI, GH_TOKEN lets the CLIs and git clone a private repo.

import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareVersions, manifestPaths } from './packages.ts';
import type { Json } from './packages.ts';

type Files = Record<string, string | null>;
type Located = () => { dir: string; version?: string };
interface Target {
  name: string;
  how?: string;
  marketplace: string;
  manifest: string;
  mcp: string;
  install?: () => void;
  update?: () => void;
  locate: Located;
  rules?: (got: Installed) => string[];
  // Checked only against its own rules: not installed from main, so nothing to update from.
  uploadOnly?: boolean;
}
interface Installed {
  dir: string;
  read: (f: string) => string;
  files: Files;
  manifest: Json;
  version: string;
  mcp: Json;
  skills: string[];
}

const args = process.argv.slice(2);
const option = <T extends string | undefined>(name: string, fallback: T): string | T => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const repo = option('--repo', process.env.GITHUB_REPOSITORY);
if (!repo) {
  console.error('Usage: publish-dry-run.ts --repo owner/name [--base origin/main] [--head HEAD] [--id name] [--remote origin]');
  process.exit(2);
}
const remote = option('--remote', 'origin');
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const base = git('rev-parse', `${option('--base', 'origin/main')}^{commit}`);
const head = git('rev-parse', `${option('--head', 'HEAD')}^{commit}`);
const only = option('--client', '').split(',').filter(Boolean);
const branch = `publish-dry-run/${option('--id', String(Date.now()))}${only.length ? `-${only.join('-')}` : ''}`;

const home = mkdtempSync(join(tmpdir(), 'publish-dry-run-'));
const env = { ...process.env, CLAUDE_CONFIG_DIR: join(home, 'claude'), CODEX_HOME: join(home, 'codex'), GIT_TERMINAL_PROMPT: '0' };
mkdirSync(env.CLAUDE_CONFIG_DIR!);
mkdirSync(env.CODEX_HOME!);
if (process.env.GH_TOKEN) {
  const to = `https://x-access-token:${process.env.GH_TOKEN}@github.com/`;
  const from = ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/'];
  Object.assign(env, { GIT_CONFIG_COUNT: String(from.length) });
  from.forEach((f, i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: `url.${to}.insteadOf`, [`GIT_CONFIG_VALUE_${i}`]: f }));
}
const run = (...a: string[]) => {
  const r = spawnSync(a[0], a.slice(1), { env, encoding: 'utf8', cwd: home });
  if (r.status !== 0) throw new Error(`${a.join(' ')} failed:\n${r.stdout}${r.stderr}`);
};

// The newest version in a CLI's plugin cache is the package it installed, and the version it reports.
const fromCache = (cache: string): Located => () => {
  const version = readdirSync(cache).sort(compareVersions).at(-1)!;
  return { dir: join(cache, version), version };
};

// Clone the branch from GitHub and follow `marketplace` to the package.
let clones = 0;
const fromMarketplace = (marketplace: string): Located => () => {
  const dir = join(home, `clone-${++clones}`);
  run('git', 'clone', '-q', '--depth', '1', '--branch', branch, `https://github.com/${repo}.git`, dir);
  const entry = JSON.parse(readFileSync(join(dir, marketplace), 'utf8')).plugins.find((p: Json) => p.name === 'canva');
  if (!entry) throw new Error(`${marketplace} on ${branch} has no "canva" plugin`);
  return { dir: join(dir, typeof entry.source === 'string' ? entry.source : entry.source.path) };
};

// Zip the package as the upload to OpenAI's portal is zipped, then unpack it as the portal would.
const asUploadZip = (locate: Located): Located => () => {
  const { dir } = locate();
  const zip = join(home, `upload-${clones}.zip`);
  const out = join(home, `unzipped-${clones}`);
  run(join(import.meta.dirname, 'chatgpt-zip.sh'), dir, join(dir, '../../chatgpt-upload'), join(dir, '../../LICENSE'), zip);
  run('unzip', '-q', zip, '-d', out);
  return { dir: out };
};

const CLIENTS: Record<string, Target> = {
  claude: {
    name: 'Claude Code',
    marketplace: '.claude-plugin/marketplace.json',
    manifest: '.claude-plugin/plugin.json',
    mcp: '.mcp.json',
    install: () => {
      run('claude', 'plugin', 'marketplace', 'add', `${repo}#${branch}`);
      run('claude', 'plugin', 'install', 'canva@canva-skills');
    },
    update: () => {
      run('claude', 'plugin', 'marketplace', 'update', 'canva-skills');
      run('claude', 'plugin', 'update', 'canva@canva-skills');
    },
    locate: fromCache(join(env.CLAUDE_CONFIG_DIR, 'plugins/cache/canva-skills/canva')),
  },
  codex: {
    name: 'Codex',
    marketplace: '.agents/plugins/marketplace.json',
    manifest: '.codex-plugin/plugin.json',
    mcp: '.mcp.json',
    install: () => {
      run('codex', 'plugin', 'marketplace', 'add', `${repo}@${branch}`);
      run('codex', 'plugin', 'add', 'canva@canva-skills');
    },
    update: () => run('codex', 'plugin', 'marketplace', 'upgrade', 'canva-skills'),
    locate: fromCache(join(env.CODEX_HOME, 'plugins/cache/canva-skills/canva')),
  },
  chatgpt: {
    name: 'ChatGPT and Codex directory',
    how: 'upload zip, checked',
    uploadOnly: true,
    marketplace: '.agents/plugins/marketplace.json',
    manifest: 'plugin.json',
    mcp: 'mcp.json',
    locate: asUploadZip(fromMarketplace('.agents/plugins/marketplace.json')),
    // From developers.openai.com/plugins/deploy/submission and the research doc.
    rules: got => {
      const problems: string[] = [];
      const links = Object.keys(got.files).filter(f => got.files[f] === null);
      if (links.length) problems.push(`its upload zip has symlinks, which OpenAI doesn't document support for: ${links.join(', ')}`);
      if (Object.keys(got.files).some(f => /^hooks(\/|\.json$)/.test(f))) problems.push('its upload zip has lifecycle hooks, which OpenAI requires removed');
      const count = Object.keys(got.mcp.mcpServers ?? {}).length;
      if (count > 1) problems.push(`its upload connects ${count} MCP servers; OpenAI allows one`);
      for (const f of Object.keys(got.files).filter(f => /\.(png|jpe?g|gif|svg|webp)$/i.test(f))) {
        if (statSync(join(got.dir, f)).size > 5 * 1024 * 1024) problems.push(`${f} is over OpenAI's 5 MiB image limit`);
      }
      return problems;
    },
  },
  cursor: {
    name: 'Cursor',
    marketplace: '.cursor-plugin/marketplace.json',
    manifest: '.cursor-plugin/plugin.json',
    mcp: '.mcp.json',
    locate: fromMarketplace('.cursor-plugin/marketplace.json'),
  },
  antigravity: {
    name: 'Antigravity',
    marketplace: '.antigravity-plugin/marketplace.json',
    manifest: 'plugin.json',
    mcp: 'mcp_config.json',
    locate: fromMarketplace('.antigravity-plugin/marketplace.json'),
  },
};

function listFiles(dir: string, rel = ''): string[] {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap(e => {
    const child = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, child) : [child];
  });
}

// What a client has: its package's manifest, MCP config, and a git blob id per file.
function installed(client: Target): Installed {
  const { dir, version } = client.locate();
  const read = (f: string) => readFileSync(join(dir, f), 'utf8');
  // A symlink stays one entry, as git stores it; its target isn't compared.
  const files = Object.fromEntries(
    listFiles(dir)
      .filter(f => !f.startsWith('.git/'))
      .sort()
      .map(f => [f, lstatSync(join(dir, f)).isSymbolicLink() ? null : git('hash-object', '--no-filters', join(dir, f))]),
  );
  const manifest = JSON.parse(read(client.manifest));
  const mcp = existsSync(join(dir, client.mcp)) ? JSON.parse(read(client.mcp)) : {};
  return { dir, read, files, manifest, version: version ?? manifest.version, mcp, skills: registered(manifest, files) };
}

// What a client should have once main is at `sha`: the package its marketplace names there.
function published(client: Target, sha: string) {
  const market = JSON.parse(git('show', `${sha}:${client.marketplace}`));
  const entry = market.plugins.find((p: Json) => p.name === 'canva');
  const dir = (typeof entry.source === 'string' ? entry.source : entry.source.path).replace(/^\.\//, '').replace(/\/$/, '');
  const version = JSON.parse(git('show', `${sha}:${dir}/${client.manifest}`)).version;
  const files: Files = {};
  for (const line of git('ls-tree', '-r', '--full-tree', `${sha}:${dir}`).split('\n')) {
    const [meta, path] = line.split('\t');
    const [mode, , oid] = meta!.split(' ');
    files[path!] = mode === '120000' ? null : oid!;
  }
  return { dir, version, files };
}

// Each client spells the server differently (url, serverUrl), so compare names and URLs.
const servers = (config: Json) =>
  JSON.stringify(Object.fromEntries(Object.entries(config.mcpServers ?? {}).map(([n, s]) => [n, JSON.stringify(s).match(/https?:\/\/[^"]+/g) ?? []])));

// The skill folders a client loads: the manifest's list, or every folder under skills/.
const registered = (manifest: Json, files: Files): string[] =>
  Array.isArray(manifest.skills)
    ? manifest.skills.map((s: string) => s.replace(/^\.\//, '').replace(/\/$/, ''))
    : [...new Set(Object.keys(files).filter(f => f.startsWith('skills/')).map(f => `skills/${f.split('/')[1]}`))];

// What the client reads of an install. Files it never reads may come and go under one version.
const loaded = (files: Files, manifest: Json, client: Target): Files => {
  const keep = [client.manifest, client.mcp, ...registered(manifest, files), ...manifestPaths(manifest)];
  const { version: _, ...rest } = manifest;
  return Object.fromEntries(Object.entries(files).filter(([f]) => keep.some(p => f === p || f.startsWith(`${p}/`)))
    .map(([f, oid]) => [f, f === client.manifest ? JSON.stringify(rest) : oid]));
};
const differing = (a: Files, b: Files) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(f => a[f] !== b[f]).slice(0, 5).join(', ');

// What a client would refuse or break on, read from what it installed.
function invalid(got: Installed) {
  const problems: string[] = [];
  if (got.manifest.name !== 'canva') problems.push(`its manifest is named ${JSON.stringify(got.manifest.name)}, not "canva"`);
  if (!/^\d+\.\d+\.\d+$/.test(got.manifest.version ?? '')) problems.push(`its manifest has no version like 1.2.3 (${JSON.stringify(got.manifest.version)})`);
  if (!got.skills.length) problems.push('ships no skills');
  for (const skill of got.skills) {
    const md = got.files[`${skill}/SKILL.md`] !== undefined && got.read(`${skill}/SKILL.md`);
    const name = md && /^---\n[\s\S]*?^name:\s*(.+?)\s*$/m.exec(md)?.[1];
    if (!md) problems.push(`${skill}/SKILL.md is missing`);
    else if (`skills/${name}` !== skill) problems.push(`${skill}/SKILL.md is named ${JSON.stringify(name)}`);
  }
  // ChatGPT's upload connects to Canva's OpenAI endpoint.
  if (!['https://mcp.canva.com/mcp', 'https://openai.canva.com/mcp'].some(url => servers(got.mcp).includes(url))) problems.push('its MCP config has no Canva server');
  return problems;
}

const sameContent = (got: Files, want: Files) => {
  const a = Object.keys(got).sort();
  const b = Object.keys(want).sort();
  return a.length === b.length && a.every((f, i) => f === b[i] && (want[f] === null || got[f] === null || got[f] === want[f]));
};

const unknown = only.filter(id => !CLIENTS[id]);
if (unknown.length) {
  console.error(`Unknown --client ${unknown.join(', ')}; use ${Object.keys(CLIENTS).join(', ')}`);
  process.exit(2);
}
const chosen = Object.entries(CLIENTS).filter(([id]) => !only.length || only.includes(id));
const rows: string[][] = [];
const errors: string[] = [];
const notes: string[] = [];
console.log(`Dry run: main moves ${base.slice(0, 7)} -> ${head.slice(0, 7)} on ${repo}, via branch ${branch}\n`);
git('push', '-q', remote, `${base}:refs/heads/${branch}`);
try {
  const before: Record<string, Installed> = {};
  for (const [id, client] of chosen) {
    if (client.uploadOnly) continue;
    client.install?.();
    before[id] = installed(client);
  }

  git('push', '-q', '--force', remote, `${head}:refs/heads/${branch}`);

  for (const [id, client] of chosen) {
    if (client.uploadOnly) {
      const now = installed(client);
      const problems = [...invalid(now), ...(client.rules?.(now) ?? [])];
      rows.push([client.name, client.how!, '-', now.version, `${now.skills.length} skills`, problems.length ? 'FAIL' : 'ok']);
      for (const p of problems) errors.push(`${client.name} ${p}`);
      continue;
    }
    client.update?.();
    const was = before[id];
    const now = installed(client);
    const want = published(client, head);
    const [nowLoads, wasLoads] = [loaded(now.files, now.manifest, client), loaded(was.files, was.manifest, client)];
    const wantLoads = loaded(want.files, JSON.parse(git('show', `${head}:${want.dir}/${client.manifest}`)), client);
    const changed = !sameContent(nowLoads, wasLoads);
    const order = compareVersions(now.version, was.version);
    const problems = [...invalid(now), ...(client.rules?.(now) ?? [])];
    if (now.version !== want.version) problems.push(`has ${now.version}, but main would publish ${want.version}`);
    // Versions change only in a release PR, so a change under the same version waits for one.
    const waits = order === 0 && !sameContent(wasLoads, wantLoads);
    // An install that keeps its version isn't refreshed, so it may still hold files the client never reads.
    if (!waits && !sameContent(order === 0 ? nowLoads : now.files, order === 0 ? wantLoads : want.files)) problems.push(`its files differ from ${want.dir} after the merge: ${differing(order === 0 ? nowLoads : now.files, order === 0 ? wantLoads : want.files)}`);
    // Against the client's own manifest on main: Codex there reports Antigravity's root plugin.json.
    const floor = published(client, base).version;
    if (compareVersions(now.version, floor) < 0) problems.push(`goes down from ${floor}`);
    if (!waits && changed && order === 0) problems.push(`loads different files under the same version ${now.version}: ${differing(nowLoads, wasLoads)}`);
    if (waits) notes.push(`${client.name} keeps ${now.version}; this change waits for a release: ${differing(wantLoads, wasLoads)}`);
    if (servers(now.mcp) !== servers(was.mcp)) problems.push(`its MCP servers change from ${servers(was.mcp)} to ${servers(now.mcp)}`);
    const [skillsBefore, skillsAfter] = [new Set(was.skills.map(s => s.slice(7))), new Set(now.skills.map(s => s.slice(7)))];
    const lost = [...skillsBefore].filter(s => !skillsAfter.has(s));
    const gained = [...skillsAfter].filter(s => !skillsBefore.has(s));
    const editedSkills = [...skillsAfter].filter(s => skillsBefore.has(s) && was.files[`skills/${s}/SKILL.md`] !== now.files[`skills/${s}/SKILL.md`]);
    const skills = [
      `${skillsAfter.size} skills`,
      ...(gained.length ? [`+${gained.join(', +')}`] : []),
      ...(lost.length ? [`-${lost.join(', -')}`] : []),
      `${editedSkills.length} edited`,
    ].join(', ');
    rows.push([client.name, client.how ?? (client.install ? 'real CLI' : 'git clone + marketplace'), was.version, now.version, skills, problems.length ? 'FAIL' : waits ? 'ok, waits for a release' : 'ok']);
    for (const p of problems) errors.push(`${client.name} ${p}`);
  }
} finally {
  spawnSync('git', ['push', '-q', remote, '--delete', branch], { stdio: 'ignore' });
  rmSync(home, { recursive: true, force: true });
}

const header = ['client', 'installed with', 'published now', 'after merge', 'what users get', 'result'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
const table = [header, ...rows].map(r => r.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
console.log(table);
if (notes.length) console.log(`\n${notes.join('\n')}`);
if (errors.length) console.log(`\n${errors.join('\n')}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const items = rows.map(([name, how, from, to, skills, result]) =>
    `- ${result.startsWith('ok') ? '✅' : '❌'} **${name}** (${how}): ${from === '-' ? `builds ${to}` : from === to ? `stays on ${to}` : `${from} → ${to}`}, ${skills}`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, [...items, ...errors.map(e => `  - ❌ ${e}`)].join('\n') + '\n');
}
process.exit(errors.length ? 1 : 0);
