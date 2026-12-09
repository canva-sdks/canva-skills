// Tests for check-packages.ts. Each test builds a small repo with the same
// layout as this one, commits it as the base, changes it, and runs the check.
//
//   node --test test/check-packages.test.ts

import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRepo as makeFixture, mcp, skill } from './test-repo.ts';
import type { Repo } from './test-repo.ts';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '../scripts/check-packages.ts');
const makeRepo = () => makeFixture(script);

const bump = (repo: Repo, path: string, version: string) => repo.json(path, m => (m.version = version));
const CODEX = 'plugins/canva-codex/.codex-plugin/plugin.json';

test('a clean repo passes, alone and against its own base', () => {
  const repo = makeRepo();
  assert.equal(repo.check().code, 0);
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  for (const id of ['claude', 'codex', 'cursor', 'antigravity']) assert.match(r.row(id)!, /unchanged/);
  assert.match(r.row('antigravity')!, /\b1\b\s+unchanged/, 'antigravity ships only the skill it lists');
});

test('this repository passes', () => {
  const r = spawnSync(process.execPath, [script], { cwd: join(here, '..'), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('editing one client without a bump passes, and shows that client waiting for a release', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex has no export tool.'));
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /changed, waits for a release/);
  for (const id of ['claude', 'cursor', 'antigravity']) assert.match(r.row(id)!, /unchanged/);
});

test('editing one client and bumping it releases that client only', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex has no export tool.'));
  bump(repo, CODEX, '1.2.0');
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /release 1\.1\.0 -> 1\.2\.0$/);
  for (const id of ['claude', 'cursor', 'antigravity']) assert.match(r.row(id)!, /unchanged/);
});

test('a change to any shipped file counts, not just skills', () => {
  for (const [path, content] of [
    ['plugins/canva-cursor/.mcp.json', mcp.replace('mcp.canva.com', 'example.com')],
    ['plugins/canva-cursor/skills/canva-a/references/notes.md', 'new reference'],
  ]) {
    const repo = makeRepo();
    repo.write(path, content);
    const r = repo.check('--base', 'HEAD');
    assert.equal(r.code, 0, path);
    assert.match(r.row('cursor')!, /changed, waits for a release/, path);
  }
});

test('a file the manifest points to counts; one the client never loads does not', () => {
  const repo = makeRepo();
  repo.json('plugins/canva-antigravity/plugin.json', m => (m.logo = 'assets/logo.svg'));
  repo.write('plugins/canva-antigravity/assets/logo.svg', '<svg/>');
  repo.write('plugins/canva-codex/README.md', 'Codex notes.\n');
  repo.write('plugins/canva-codex/inactive-skills/canva-draft/SKILL.md', 'draft\n');
  repo.commit('more files');
  repo.write('plugins/canva-antigravity/assets/logo.svg', '<svg width="1"/>');
  repo.write('plugins/canva-codex/README.md', 'Other notes.\n');
  repo.git('rm', '-rq', 'plugins/canva-codex/inactive-skills');
  const r = repo.check('--base', 'HEAD');
  assert.match(r.row('antigravity')!, /changed, waits for a release/);
  assert.match(r.row('codex')!, /unchanged/, r.out);
});

test('a manifest edit other than the version counts as a change', () => {
  const repo = makeRepo();
  repo.json(CODEX, m => (m.description = 'New words'));
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /changed, waits for a release/);
});

test('a skill folder added to a client that ships every folder counts as a change', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-c/SKILL.md', skill('canva-c'));
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /changed, waits for a release/);
  bump(repo, CODEX, '1.2.0');
  const ok = repo.check('--base', 'HEAD');
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.row('codex')!, /\b3\s+release/);
});

test('a bump with no other change passes and says so', () => {
  const repo = makeRepo();
  bump(repo, CODEX, '1.1.1');
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /release 1\.1\.0 -> 1\.1\.1 \(nothing else changed\)/);
});

test('a version may not go down', () => {
  const repo = makeRepo();
  bump(repo, CODEX, '1.0.9');
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 1);
  assert.match(r.out, /codex: version went down from 1\.1\.0 to 1\.0\.9/);
});

test('versions compare as numbers, not text', () => {
  const repo = makeRepo();
  bump(repo, CODEX, '1.9.0');
  repo.commit('1.9.0');
  bump(repo, CODEX, '1.10.0');
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /release 1\.9\.0 -> 1\.10\.0/);
});

test('versions must look like 1.2.3', () => {
  for (const version of ['1.2', 'v1.2.3', '1.2.3-beta', undefined]) {
    const repo = makeRepo();
    repo.json(CODEX, m => (m.version = version));
    const r = repo.check();
    assert.equal(r.code, 1, String(version));
    assert.match(r.out, /codex: .* needs a "version" like 1\.2\.3/);
  }
});

test('two clients may not share a package', () => {
  const repo = makeRepo();
  repo.json('.cursor-plugin/marketplace.json', m => (m.plugins[0].source = './plugins/canva-codex'));
  repo.write('plugins/canva-codex/.cursor-plugin/plugin.json', { name: 'canva', version: '1.1.0', skills: './skills/' });
  const r = repo.check();
  assert.equal(r.code, 1);
  assert.match(r.out, /cursor: shares plugins\/canva-codex with codex; each client needs its own package/);
});

test('moving a package without changing it is not a change', () => {
  const repo = makeRepo();
  repo.git('mv', 'plugins/canva-codex', 'plugins/codex');
  repo.json('.agents/plugins/marketplace.json', m => (m.plugins[0].source.path = './plugins/codex'));
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /plugins\/codex\s+1\.1\.0\s+2\s+unchanged/);
});

test('a symlink in a package reads the same from disk and from git', () => {
  const repo = makeRepo();
  const r = repo.check('--base', 'HEAD');
  assert.match(r.row('cursor')!, /unchanged/, r.out);
});

test('a listed skill must exist and be named after its folder', () => {
  const missing = makeRepo();
  missing.json('plugins/canva/.claude-plugin/plugin.json', m => m.skills.push('./skills/canva-gone'));
  assert.match(missing.check().out, /claude: .* lists canva-gone, but plugins\/canva\/skills\/canva-gone\/SKILL\.md is missing/);

  const misnamed = makeRepo();
  misnamed.write('plugins/canva/skills/canva-b/SKILL.md', skill('canva-bee'));
  const r = misnamed.check();
  assert.equal(r.code, 1);
  assert.match(r.out, /claude: .*canva-b\/SKILL\.md has name "canva-bee"; it must match its folder/);
});

test('a client that lists its skills must list every skill folder', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-antigravity/skills/canva-b/SKILL.md', skill('canva-b'));
  const r = repo.check();
  assert.equal(r.code, 1);
  assert.match(r.out, /antigravity: plugins\/canva-antigravity\/skills\/canva-b is not listed .* so it would not ship/);
});

test('a marketplace entry version must match the manifest', () => {
  const repo = makeRepo();
  repo.json('.claude-plugin/marketplace.json', m => (m.plugins[0].version = '1.2.0'));
  const r = repo.check();
  assert.equal(r.code, 1);
  assert.match(r.out, /claude: .* says 1\.2\.0 but .* says 1\.3\.0/);
});

test('broken or missing files are reported, not thrown', () => {
  const badJson = makeRepo();
  badJson.write(CODEX, '{ "version": ');
  assert.match(badJson.check().out, /codex: plugins\/canva-codex\/\.codex-plugin\/plugin\.json in working tree is not valid JSON/);

  const noMarket = makeRepo();
  rmSync(join(noMarket.dir, '.cursor-plugin'), { recursive: true });
  const r = noMarket.check();
  assert.equal(r.code, 1);
  assert.match(r.out, /cursor: \.cursor-plugin\/marketplace\.json is missing/);
  assert.doesNotMatch(r.out, /at file:|Error:/);

  const noEntry = makeRepo();
  noEntry.json('.agents/plugins/marketplace.json', m => (m.plugins[0].name = 'other'));
  assert.match(noEntry.check().out, /codex: .* has no "canva" plugin/);

  const noManifest = makeRepo();
  rmSync(join(noManifest.dir, 'plugins/canva-antigravity/plugin.json'));
  assert.match(noManifest.check().out, /antigravity: plugins\/canva-antigravity\/plugin\.json is missing/);
});

test('a client the base does not have is new', () => {
  const repo = makeRepo();
  rmSync(join(repo.dir, '.antigravity-plugin'), { recursive: true });
  repo.commit('no antigravity yet');
  repo.git('checkout', '-q', 'HEAD~1', '--', '.antigravity-plugin');
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('antigravity')!, /new \(1\.2\.0\)/);
});

test('problems in the base do not fail the branch that fixes them', () => {
  const repo = makeRepo();
  repo.write(CODEX, '{ broken');
  repo.commit('broken');
  repo.write(CODEX, { name: 'canva', version: '1.1.0', skills: './skills/' });
  const r = repo.check('--base', 'HEAD');
  assert.equal(r.code, 0, r.out);
  assert.match(r.row('codex')!, /new \(1\.1\.0\)/);
});

test('--base without a ref is a usage error', () => {
  const r = makeRepo().check('--base');
  assert.equal(r.code, 2);
  assert.match(r.out, /--base needs a git ref/);
});

test('a base ref that does not exist fails rather than passing everything as new', () => {
  const r = makeRepo().check('--base', 'no-such-ref');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /--base no-such-ref is not a commit here/);
});
