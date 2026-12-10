// Tests for sync-skills.ts, on the same small repo as check-packages.test.ts.
//
//   node --test test/sync-skills.test.ts

import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRepo as makeFixture, skill } from './test-repo.ts';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '../scripts/sync-skills.ts');
const makeRepo = () => {
  const repo = makeFixture(script);
  repo.write('skill-drift.json', { missing: [{ client: 'antigravity', skill: 'canva-b', reason: 'Not for Antigravity.' }], different: [] });
  return repo;
};
const CLIENT_DIRS = ['canva', 'canva-codex', 'canva-cursor', 'canva-antigravity'];

test('matching skills pass', () => {
  const r = makeRepo().run();
  assert.equal(r.code, 0, r.out);
});

test('a skill edited for one client only fails, naming the file', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex only.'));
  const r = repo.run();
  assert.equal(r.code, 1);
  assert.match(r.out, /skills\/canva-a\/SKILL\.md has 2 versions: Claude, Cursor and Antigravity; Codex\./);
});

test('a new file in one client only fails, with no client as the base', () => {
  const repo = makeRepo();
  repo.write('plugins/canva/skills/canva-a/references/extra.md', 'More.\n');
  const r = repo.run();
  assert.equal(r.code, 1);
  assert.match(r.out, /skills\/canva-a\/references\/extra\.md has 2 versions: Codex, Cursor and Antigravity \(no file\); Claude\./);
});

test('a skill one client lacks fails unless recorded', () => {
  const repo = makeRepo();
  rmSync(join(repo.dir, 'plugins/canva-cursor/skills/canva-b'), { recursive: true });
  const r = repo.run();
  assert.equal(r.code, 1);
  assert.match(r.out, /Cursor doesn't ship canva-b/);
});

test('recorded drift passes, for a file or a whole skill', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex only.'));
  repo.write('plugins/canva-cursor/skills/canva-b/SKILL.md', skill('canva-b', 'Cursor only.'));
  repo.json('skill-drift.json', d => d.different.push(
    { client: 'codex', file: 'canva-a/SKILL.md', reason: 'Codex words this differently.' },
    { client: 'cursor', file: 'canva-b', reason: 'Cursor has its own version.' },
  ));
  const r = repo.run();
  assert.equal(r.code, 0, r.out);
});

test('a record without a reason fails', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex only.'));
  repo.json('skill-drift.json', d => d.different.push({ client: 'codex', file: 'canva-a/SKILL.md' }));
  const r = repo.run();
  assert.equal(r.code, 1);
  assert.match(r.out, /codex canva-a\/SKILL\.md needs a reason/);
});

test('a record that no longer matches any drift fails, so the file stays true', () => {
  const repo = makeRepo();
  repo.json('skill-drift.json', d => d.different.push({ client: 'codex', file: 'canva-a/SKILL.md', reason: 'Old.' }));
  repo.write('plugins/canva-antigravity/skills/canva-b/SKILL.md', skill('canva-b'));
  const r = repo.run();
  assert.equal(r.code, 1);
  assert.match(r.out, /says Codex's skills\/canva-a\/SKILL\.md differs, but it matches now/);
  assert.match(r.out, /says Antigravity leaves out canva-b, but it ships it now/);
});

test('--write --from claude copies Claude\'s change to every client, keeping recorded drift', () => {
  const repo = makeRepo();
  repo.write('plugins/canva/skills/canva-a/SKILL.md', skill('canva-a', 'New wording.'));
  repo.write('plugins/canva/skills/canva-a/references/extra.md', 'More.\n');
  repo.write('plugins/canva-cursor/skills/canva-a/old.md', 'Gone.\n');
  repo.write('plugins/canva-codex/skills/canva-b/SKILL.md', skill('canva-b', 'Codex only.'));
  repo.json('skill-drift.json', d => d.different.push({ client: 'codex', file: 'canva-b/SKILL.md', reason: 'Codex words this differently.' }));
  const r = repo.run(['--write', '--from', 'claude']);
  assert.equal(r.code, 0, r.out);
  for (const dir of CLIENT_DIRS) {
    assert.match(repo.read(`plugins/${dir}/skills/canva-a/SKILL.md`), /New wording/);
    assert.equal(repo.read(`plugins/${dir}/skills/canva-a/references/extra.md`), 'More.\n');
  }
  assert.ok(!existsSync(join(repo.dir, 'plugins/canva-cursor/skills/canva-a/old.md')), 'removes files Claude no longer has');
  assert.ok(!existsSync(join(repo.dir, 'plugins/canva-antigravity/skills/canva-b')), 'leaves out recorded missing skills');
  assert.match(repo.read('plugins/canva-codex/skills/canva-b/SKILL.md'), /Codex only/, 'keeps recorded drift');
});

test('--write --from copies another client\'s change everywhere but Claude', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Fixed in Codex first.'));
  const r = repo.run(['--write', '--from', 'codex']);
  assert.equal(r.code, 1, 'Claude\'s copy now differs until it is recorded');
  assert.match(r.out, /Left Claude's package alone/);
  for (const dir of CLIENT_DIRS.filter(d => d !== 'canva')) assert.match(repo.read(`plugins/${dir}/skills/canva-a/SKILL.md`), /Fixed in Codex first/);
  assert.doesNotMatch(repo.read('plugins/canva/skills/canva-a/SKILL.md'), /Fixed in Codex first/);
});

test('--write --claude copies to Claude as well', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Fixed in Codex first.'));
  const r = repo.run(['--write', '--from', 'codex', '--claude']);
  assert.equal(r.code, 0, r.out);
  for (const dir of CLIENT_DIRS) assert.match(repo.read(`plugins/${dir}/skills/canva-a/SKILL.md`), /Fixed in Codex first/);
});

test('--write without --from exits 2: no client is the default', () => {
  const r = makeRepo().run(['--write']);
  assert.equal(r.code, 2);
  assert.match(r.out, /Say which client's copy is right/);
});

test('--from an unknown client exits 2', () => {
  const r = makeRepo().run(['--write', '--from', 'nope']);
  assert.equal(r.code, 2);
  assert.match(r.out, /unknown client "nope"/);
});
