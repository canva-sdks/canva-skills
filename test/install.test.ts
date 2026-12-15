// Installs the plugin with the real Claude Code and Codex CLIs, from a copy of
// this repo's HEAD served as a git repo over HTTP, the way users add it from
// GitHub, in throwaway homes. Skipped when a CLI is missing, unless
// REQUIRE_CLIS is set (as in CI).
//
//   node --test test/install.test.ts

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { tempDir } from './test-repo.ts';
import { CLIENTS, compareVersions, gitRef, loadClient } from '../scripts/packages.ts';

type Cli = 'claude' | 'codex';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const missing = ['claude', 'codex'].filter(cli => spawnSync(cli, ['--version']).status !== 0);
if (missing.length && process.env.REQUIRE_CLIS) throw new Error(`REQUIRE_CLIS is set but ${missing.join(' and ')} is missing`);
const skip = missing.length ? `needs the ${missing.join(' and ')} CLI` : false;

const PACKAGES: Record<Cli, string> = { claude: 'plugins/canva', codex: 'plugins/canva-codex' };
const MANIFESTS: Record<Cli, string> = { claude: 'plugins/canva/.claude-plugin/plugin.json', codex: 'plugins/canva-codex/.codex-plugin/plugin.json' };

// Bare repos under `served` are reachable at http://127.0.0.1:<port>/<name>.git.
const served = tempDir('served-');
let server: ChildProcessByStdio<null, Readable, null> | undefined;
let port: string | undefined;
before(async () => {
  if (skip) return;
  server = spawn(process.execPath, [join(here, 'git-http-server.ts'), served], { stdio: ['ignore', 'pipe', 'inherit'] });
  port = await new Promise<string>(resolve => server!.stdout.once('data', (d: Buffer) => resolve(String(d).trim())));
});
after(() => server?.kill());

let repos = 0;

// A repo the clients install from, standing in for this one after a merge.
function world(start = 'HEAD') {
  const dir = tempDir('install-');
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  const name = `canva-skills-${++repos}.git`;
  const origin = join(served, name);
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(origin, 'config', 'http.receivepack', 'false');
  git(root, 'push', '-q', origin, `${start}:refs/heads/main`);
  git(dir, 'clone', '-q', origin, 'work');
  const work = join(dir, 'work');
  const url = `http://127.0.0.1:${port}/${name}`;
  for (const home of ['claude-home', 'codex-home']) mkdirSync(join(dir, home));
  const env = {
    ...process.env,
    CLAUDE_CONFIG_DIR: join(dir, 'claude-home'),
    CODEX_HOME: join(dir, 'codex-home'),
    GIT_TERMINAL_PROMPT: '0',
  };
  const cli = (name: string, ...args: string[]) => {
    const r = spawnSync(name, args, { cwd: work, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${name} ${args.join(' ')}\n${r.stdout}${r.stderr}`);
    return r.stdout + r.stderr;
  };
  const cacheRoot: Record<Cli, string> = { claude: join(env.CLAUDE_CONFIG_DIR, 'plugins/cache/canva-skills/canva'), codex: join(env.CODEX_HOME, 'plugins/cache/canva-skills/canva') };

  const w = {
    dir,
    work,
    cli,
    installFrom(marketplace = url) {
      cli('claude', 'plugin', 'marketplace', 'add', marketplace);
      cli('claude', 'plugin', 'install', 'canva@canva-skills');
      cli('codex', 'plugin', 'marketplace', 'add', marketplace);
      cli('codex', 'plugin', 'add', 'canva@canva-skills');
    },
    update() {
      cli('claude', 'plugin', 'marketplace', 'update', 'canva-skills');
      cli('claude', 'plugin', 'update', 'canva@canva-skills');
      cli('codex', 'plugin', 'marketplace', 'upgrade', 'canva-skills');
    },
    // The newest version each client has cached, and its files.
    installed(client: Cli) {
      const version = readdirSync(cacheRoot[client])
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .at(-1)!;
      const path = join(cacheRoot[client], version);
      return {
        version,
        path,
        read: (file: string) => readFileSync(join(path, file), 'utf8'),
        isLink: (file: string) => lstatSync(join(path, file)).isSymbolicLink(),
        files: () => listFiles(path),
      };
    },
    edit(path: string, append: string) {
      writeFileSync(join(work, path), readFileSync(join(work, path), 'utf8') + append);
    },
    bump(client: Cli, version: string) {
      const paths = [MANIFESTS[client]];
      if (client === 'claude') paths.push('.claude-plugin/marketplace.json');
      for (const path of paths) {
        const json = JSON.parse(readFileSync(join(work, path), 'utf8'));
        if (json.version) json.version = version;
        for (const p of json.plugins ?? []) if (p.version) p.version = version;
        writeFileSync(join(work, path), `${JSON.stringify(json, null, 2)}\n`);
      }
    },
    check: () => spawnSync(process.execPath, [join(work, 'scripts/check-packages.ts'), '--base', 'origin/main'], { cwd: work, encoding: 'utf8' }),
    // Merge to main: what the clients see after the next update.
    merge(message: string) {
      git(work, 'add', '-A');
      git(work, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--no-gpg-sign', '-m', message);
      git(work, 'push', '-q', 'origin', 'main');
    },
    // Move the served main to `ref`, as merging a PR would.
    moveMainTo(ref: string) {
      git(root, 'push', '-q', '--force', origin, `${ref}:refs/heads/main`);
      git(work, 'pull', '-q', '--ff-only');
    },
    packageFiles: (dir: string) => git(work, 'ls-tree', '-r', '--name-only', `HEAD:${dir}`).split('\n').sort(),
  };
  return w;
}

function listFiles(dir: string, rel = ''): string[] {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap(e => {
    const child = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, child) : [child];
  }).sort();
}

const FLYER = 'skills/canva-instagram-post/SKILL.md';
type World = ReturnType<typeof world>;
type Installed = ReturnType<World['installed']>;
const version = (w: World, client: Cli) => JSON.parse(readFileSync(join(w.work, MANIFESTS[client]), 'utf8')).version;
const nextMinor = (v: string) => v.replace(/^(\d+)\.(\d+)\.\d+$/, (_: string, a: string, b: string) => `${a}.${Number(b) + 1}.0`);

test('each client installs exactly its own package', { skip }, () => {
  const w = world();
  w.installFrom();
  for (const [client, dir] of Object.entries(PACKAGES) as [Cli, string][]) {
    const got = w.installed(client);
    assert.equal(got.version, version(w, client), `${client} installed the version its manifest says`);
    assert.deepEqual(got.files(), w.packageFiles(dir), `${client} got the files in ${dir}, and nothing else`);
    for (const file of got.files().filter(f => f.endsWith('.md'))) {
      assert.equal(got.read(file), readFileSync(join(w.work, dir, file), 'utf8'), `${client} ${file}`);
    }
  }
});

test('a Codex version bump reaches Codex only', { skip }, () => {
  const w = world();
  w.installFrom();
  const before = { claude: w.installed('claude').version, codex: w.installed('codex').version };

  w.edit(`${PACKAGES.codex}/${FLYER}`, '\nCodex only: share the edit link.\n');
  assert.equal(w.check().status, 0, 'an unbumped change passes; it waits for a release');
  w.bump('codex', nextMinor(before.codex));
  assert.equal(w.check().status, 0, w.check().stdout);
  w.merge('Codex only: share the edit link');
  w.update();

  const codex = w.installed('codex');
  const claude = w.installed('claude');
  assert.equal(codex.version, nextMinor(before.codex));
  assert.match(codex.read(FLYER), /Codex only: share the edit link/);
  assert.equal(claude.version, before.claude);
  assert.doesNotMatch(claude.read(FLYER), /Codex only/);
});

test('a Claude version bump reaches Claude only', { skip }, () => {
  const w = world();
  w.installFrom();
  const before = { claude: w.installed('claude').version, codex: w.installed('codex').version };

  w.edit(`${PACKAGES.claude}/${FLYER}`, '\nClaude only: open the design in the app panel.\n');
  w.bump('claude', nextMinor(before.claude));
  assert.equal(w.check().status, 0, w.check().stdout);
  w.merge('Claude only: app panel');
  w.update();

  assert.equal(w.installed('claude').version, nextMinor(before.claude));
  assert.match(w.installed('claude').read(FLYER), /Claude only/);
  assert.equal(w.installed('codex').version, before.codex);
  assert.doesNotMatch(w.installed('codex').read(FLYER), /Claude only/);
});

// Until a release PR bumps the version, Claude users keep the old files and
// Codex users get the change under the same version.
test('without a bump, Claude users never get a change and Codex users get it unannounced', { skip }, () => {
  const w = world();
  w.installFrom();
  const before = { claude: w.installed('claude').version, codex: w.installed('codex').version };
  w.edit(`${PACKAGES.claude}/${FLYER}`, '\nUnbumped Claude change.\n');
  w.edit(`${PACKAGES.codex}/${FLYER}`, '\nUnbumped Codex change.\n');
  w.merge('Change both without a bump');
  w.update();
  assert.equal(w.installed('claude').version, before.claude);
  assert.doesNotMatch(w.installed('claude').read(FLYER), /Unbumped/);
  assert.equal(w.installed('codex').version, before.codex);
  assert.match(w.installed('codex').read(FLYER), /Unbumped Codex change/);
});

const BASE = process.env.COMPAT_BASE ?? 'origin/main';

// What a client should hold once main is at HEAD: its package's version and files.
function assertHasHead(w: World, client: Cli, got: Installed, kept = false) {
  assert.equal(got.version, version(w, client), `${client} is on this branch's version`);
  let head = w.packageFiles(PACKAGES[client]);
  let files = got.files();
  // A client that keeps its version keeps its cache, so only the files it loads must match.
  if (kept) {
    const { ships } = loadClient(gitRef('HEAD'), CLIENTS.find(c => c.id === client)!)!;
    [head, files] = [head.filter(ships), files.filter(ships)];
  }
  assert.deepEqual(files, head, `${client} has exactly this branch's package`);
  for (const file of files.filter(f => !got.isLink(f))) {
    assert.equal(got.read(file), readFileSync(join(w.work, PACKAGES[client], file), 'utf8'), `${client} ${file}`);
  }
}

const snapshot = (got: Installed) => Object.fromEntries(got.files().filter(f => !got.isLink(f)).map(f => [f, got.read(f)]));

// Bumps are check-packages.ts's job; this only checks an update lands where HEAD says.
test(`users who installed from ${BASE} update to this branch's packages`, { skip }, () => {
  const w = world(BASE);
  w.installFrom();
  const before = { claude: w.installed('claude').version, codex: w.installed('codex').version };
  const claudeHad = snapshot(w.installed('claude'));
  w.moveMainTo('HEAD');
  w.update();
  for (const client of ['claude', 'codex'] as const) {
    const got = w.installed(client);
    // Against its own manifest on the base: Codex on main reports Antigravity's root plugin.json.
    const floor = loadClient(gitRef(BASE), CLIENTS.find(c => c.id === client)!)!.manifest.version;
    assert.ok(compareVersions(got.version, floor) >= 0, `${client} ${floor} -> ${got.version} never goes down`);
    const kept = got.version === before[client];
    if (client === 'claude' && kept) {
      // Claude reads a change only under a new version, so until a release it holds what it had.
      assert.equal(got.version, version(w, client), `${client} is on this branch's version`);
      assert.deepEqual(snapshot(got), claudeHad, 'Claude keeps its files until a release bumps its version');
    } else {
      assertHasHead(w, client, got, kept);
    }
  }
});

// One-off: the commit that made the per-client split, and main just before it.
const split = () => {
  const git = (...a: string[]) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
  const to = git('log', '--diff-filter=A', '--format=%H', 'HEAD', '--', 'plugins/canva-codex/.codex-plugin/plugin.json').stdout.trim().split('\n').at(-1);
  const from = to && git('rev-parse', '--verify', '--quiet', `${to}^`).stdout.trim();
  return from ? { from, to } : undefined;
};

test('the per-client split: Claude is untouched, Codex moves up with the same skills', { skip: skip || (!split() && 'needs the split commits') }, () => {
  const { from, to } = split()!;
  const w = world(from);
  w.installFrom();
  const before = { claude: w.installed('claude'), codex: w.installed('codex') };
  // Codex replaces its cache folder on upgrade, so read the old files now.
  const was = { claude: snapshot(before.claude), codex: snapshot(before.codex) };
  const skillFiles = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).filter(([f]) => f.startsWith('skills/')));

  w.moveMainTo(to);
  w.update();

  const claude = w.installed('claude');
  assert.equal(claude.version, '1.3.0', 'Claude stays on 1.3.0');
  assert.equal(claude.version, before.claude.version);
  assert.deepEqual(snapshot(claude), was.claude, 'Claude has the same files as before the split');
  assertHasHead(w, 'claude', claude);

  const codex = w.installed('codex');
  assert.ok(compareVersions(codex.version, before.codex.version) > 0, `Codex ${before.codex.version} -> ${codex.version} goes up`);
  assert.deepEqual(skillFiles(snapshot(codex)), skillFiles(was.codex), 'Codex has the same skill files, word for word');
  assertHasHead(w, 'codex', codex);
});
