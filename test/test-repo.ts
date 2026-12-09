// A small repo with the same layout as this one, for the script tests.

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';
import type { Json } from '../scripts/packages.ts';

const dirs: string[] = [];
after(() => dirs.forEach(dir => rmSync(dir, { recursive: true, force: true })));

export function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

export const skill = (name: string, body = 'Do the thing.'): string => `---\nname: ${name}\ndescription: Test skill.\n---\n\n${body}\n`;
export const mcp = JSON.stringify({ mcpServers: { canva: { type: 'http', url: 'https://mcp.canva.com/mcp' } } });

export interface Repo {
  dir: string;
  write(path: string, content: string | Json): void;
  read(path: string): string;
  json(path: string, change: (value: Json) => void): void;
  git(...args: string[]): string;
  commit(message?: string): void;
  run(args?: string[], env?: NodeJS.ProcessEnv): { code: number | null; out: string; row: (id: string) => string | undefined };
  check(...args: string[]): ReturnType<Repo['run']>;
}

// `script` is what repo.run() runs, with the repo as its working directory.
export function makeRepo(script: string): Repo {
  const dir = tempDir('canva-skills-');
  const repo: Repo = {
    dir,
    write(path, content) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
    },
    read: path => readFileSync(join(dir, path), 'utf8'),
    json(path, change) {
      const value = JSON.parse(repo.read(path));
      change(value);
      repo.write(path, value);
    },
    git: (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' }).toString(),
    commit(message = 'base') {
      repo.git('add', '-A');
      repo.git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--no-gpg-sign', '-m', message);
    },
    run(args = [], env = {}) {
      const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } });
      return { code: r.status, out: r.stdout + r.stderr, row: id => r.stdout.split('\n').find(l => l.startsWith(`${id} `)) };
    },
    check: (...args) => repo.run(args),
  };

  const market = (source: string | Json) => ({ name: 'canva-skills', plugins: [{ name: 'canva', source }] });
  repo.write('.claude-plugin/marketplace.json', market('./plugins/canva'));
  repo.write('.agents/plugins/marketplace.json', market({ source: 'local', path: './plugins/canva-codex' }));
  repo.write('.cursor-plugin/marketplace.json', market('./plugins/canva-cursor'));
  repo.write('.antigravity-plugin/marketplace.json', market('./plugins/canva-antigravity'));

  repo.write('plugins/canva/.claude-plugin/plugin.json', {
    name: 'canva',
    version: '1.3.0',
    skills: ['./skills/canva-a', './skills/canva-b'],
  });
  repo.write('plugins/canva-codex/.codex-plugin/plugin.json', { name: 'canva', version: '1.1.0', skills: './skills/' });
  repo.write('plugins/canva-cursor/.cursor-plugin/plugin.json', { name: 'canva', version: '1.1.0', skills: './skills/' });
  repo.write('plugins/canva-antigravity/plugin.json', { name: 'canva', version: '1.2.0', skills: ['./skills/canva-a'] });

  for (const pkg of ['canva', 'canva-codex', 'canva-cursor', 'canva-antigravity']) {
    repo.write(`plugins/${pkg}/.mcp.json`, mcp);
    repo.write(`plugins/${pkg}/skills/canva-a/SKILL.md`, skill('canva-a'));
    if (pkg !== 'canva-antigravity') repo.write(`plugins/${pkg}/skills/canva-b/SKILL.md`, skill('canva-b'));
  }
  mkdirSync(join(dir, 'plugins/canva-cursor/.cursor'), { recursive: true });
  symlinkSync('../skills', join(dir, 'plugins/canva-cursor/.cursor/skills'));

  repo.git('init', '-q', '-b', 'main');
  repo.commit();
  return repo;
}
