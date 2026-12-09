// Tests for compare-skills.ts with a stand-in for Claude, so they need no key.
//
//   node --test test/compare-skills.test.ts

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workingTree } from '../scripts/packages.ts';
import { annotations, compare, MAX_REVIEWS, summarize } from '../scripts/compare-skills.ts';
import type { Difference, Judge } from '../scripts/compare-skills.ts';
import { makeRepo as makeFixture, skill } from './test-repo.ts';
import type { Repo } from './test-repo.ts';

const here = dirname(fileURLToPath(import.meta.url));
const makeRepo = () => {
  const repo = makeFixture(join(here, '../scripts/compare-skills.ts'));
  repo.write('skill-drift.json', { missing: [{ client: 'antigravity', skill: 'canva-b', reason: 'Not for Antigravity.' }], different: [] });
  return repo;
};

// Run compare() against a fixture repo's working tree.
async function compareIn(repo: Repo, judge: Judge) {
  const cwd = process.cwd();
  process.chdir(repo.dir);
  try {
    return await compare({ tree: workingTree(), judge });
  } finally {
    process.chdir(cwd);
  }
}

// A stand-in for Claude: the same verdict for every skill in the request.
const skillsIn = (prompt: string): string[] => [...prompt.matchAll(/<skill name="([^"]+)"/g)].map(m => m[1]);
const verdict = (v: 'same_substance' | 'drift', summary = 'Summary.', differences: Difference[] = []): Judge => async prompt => ({
  skills: skillsIn(prompt).map(skill => ({ skill, verdict: v, summary, differences })),
  usage: { input_tokens: 1200, output_tokens: 80 },
});

test('identical copies need no review', async () => {
  let calls = 0;
  const { errors, results } = await compareIn(makeRepo(), async p => (calls++, verdict('drift')(p)));
  assert.deepEqual(errors, []);
  assert.equal(results.length, 0);
  assert.equal(calls, 0);
});

test('an adaptation Claude calls the same substance passes', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Do the thing with Codex tools.'));
  const { errors, results } = await compareIn(repo, verdict('same_substance', 'Only tool names differ.'));
  assert.deepEqual(errors, []);
  assert.equal(results.length, 1);
});

test('drift Claude finds fails, naming the client out of line, not a base client', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Do the thing. Never ask before saving.'));
  const { errors } = await compareIn(repo, verdict('drift', 'Cursor drops the approval step.', [{ file: 'skills/canva-a/SKILL.md', clients: ['cursor'], kind: 'drift', what: 'No approval.' }]));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^canva-a has drifted in Cursor: Cursor drops the approval step\. Copy the right version with sync-skills\.ts --write --from <client>/);
});

test('every changed skill goes to Claude in one request, each version of a file once', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex wording.'));
  repo.write('plugins/canva-codex/skills/canva-a/references/extra.md', 'Codex only.\n');
  repo.write('plugins/canva-cursor/skills/canva-b/SKILL.md', skill('canva-b', 'Cursor wording.'));
  const prompts: string[] = [];
  const { usage } = await compareIn(repo, async p => (prompts.push(p), verdict('same_substance')(p)));
  assert.equal(prompts.length, 1);
  assert.deepEqual(skillsIn(prompts[0]), ['canva-a', 'canva-b']);
  assert.match(prompts[0], /<file path="skills\/canva-a\/SKILL\.md" clients="claude, cursor, antigravity">[\s\S]*Do the thing\./);
  assert.match(prompts[0], /<file path="skills\/canva-a\/SKILL\.md" clients="codex">[\s\S]*Codex wording\./);
  assert.match(prompts[0], /<file path="skills\/canva-a\/references\/extra\.md" clients="claude, cursor, antigravity">\n\(absent\)/);
  assert.deepEqual(usage, { input_tokens: 1200, output_tokens: 80 });
});

test('only skills changed since the base are checked', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Old drift.'));
  repo.commit('drift already on main');
  repo.write('plugins/canva-cursor/skills/canva-b/SKILL.md', skill('canva-b', 'Changed here.'));
  const prompts: string[] = [];
  const cwd = process.cwd();
  process.chdir(repo.dir);
  try {
    await compare({ tree: workingTree(), judge: async p => (prompts.push(p), verdict('same_substance')(p)), base: 'HEAD' });
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(skillsIn(prompts[0]), ['canva-b']);
});

test('recorded drift is not sent for review', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex only.'));
  repo.json('skill-drift.json', d => d.different.push({ client: 'codex', file: 'canva-a', reason: 'Codex has its own flow.' }));
  let calls = 0;
  const { errors } = await compareIn(repo, async p => (calls++, verdict('drift')(p)));
  assert.deepEqual(errors, []);
  assert.equal(calls, 0);
});

test('a review that fails, fails the check', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex.'));
  const { errors } = await compareIn(repo, async () => { throw new Error('Claude declined to review it'); });
  assert.match(errors[0], /canva-a's copies differ and couldn't be reviewed: Claude declined/);
});

test('a missing skill still needs a record; Claude can\'t excuse it', async () => {
  const repo = makeRepo();
  repo.json('skill-drift.json', d => (d.missing = []));
  const { errors } = await compareIn(repo, verdict('same_substance'));
  assert.match(errors.join('\n'), /Antigravity doesn't ship canva-b/);
});

test('more differing skills than a run reviews fails without calling Claude', async () => {
  const repo = makeRepo();
  for (let i = 0; i <= MAX_REVIEWS; i++) {
    for (const pkg of ['canva', 'canva-codex', 'canva-cursor', 'canva-antigravity']) repo.write(`plugins/${pkg}/skills/canva-s${i}/SKILL.md`, skill(`canva-s${i}`));
    repo.write(`plugins/canva-codex/skills/canva-s${i}/SKILL.md`, skill(`canva-s${i}`, 'Codex.'));
  }
  let calls = 0;
  const { errors } = await compareIn(repo, async p => (calls++, verdict('same_substance')(p)));
  assert.equal(calls, 0);
  assert.match(errors.join('\n'), new RegExp(`${MAX_REVIEWS + 1} skills have copies that differ, more than the ${MAX_REVIEWS} a run reviews`));
});

test('copies too big to review fail without calling Claude', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'x'.repeat(450_000)));
  let calls = 0;
  const { errors } = await compareIn(repo, async p => (calls++, verdict('same_substance')(p)));
  assert.equal(calls, 0);
  assert.match(errors[0], /couldn't be reviewed: the copies are over 400 KB/);
});

test('without a key it falls back to the exact check', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex.'));
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.GITHUB_ACTIONS;
  delete env.GITHUB_STEP_SUMMARY;
  delete env.BASE;
  const r = spawnSync(process.execPath, [join(here, '../scripts/compare-skills.ts')], { cwd: repo.dir, encoding: 'utf8', env });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /No ANTHROPIC_API_KEY, so comparing skills word for word/);
  assert.match(r.stderr, /canva-a has drifted in Codex: skills\/canva-a\/SKILL\.md has 2 versions: Claude, Cursor and Antigravity; Codex\./);
});

test('the summary leads with the result, says how to fix drift, shows tokens, and names no model', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Never ask before saving.'));
  const outcome = await compareIn(repo, verdict('drift', 'Cursor drops the approval step.', [{ file: 'skills/canva-a/SKILL.md', clients: ['cursor'], kind: 'drift', what: 'No approval.' }]));
  const md = summarize(outcome);
  assert.match(md.split('\n')[0], /^## ❌ Skill drift$/);
  assert.match(md, /\*\*1 skill drifted\*\*\./);
  assert.match(md, /\| ❌ \| `canva-a` \| Cursor \| \*\*Drifted\.\*\* Cursor drops the approval step\. \|/);
  assert.match(md, /sync-skills\.ts --write --from <client>/);
  assert.match(md, /1 skill reviewed in one request: 1,200 input tokens, 80 output tokens\./);
  assert.doesNotMatch(md, /claude-|opus|sonnet/i);
  assert.match(summarize({ ...outcome, errors: [], results: [], usage: undefined }), /^## ✅ Skill drift\n\nEvery skill says the same thing for every client\./);
});

test('annotations point at the drifted client\'s file and escape what GitHub would misread', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Never ask.'));
  const [line] = annotations(await compareIn(repo, verdict('drift', 'S.', [{ file: 'skills/canva-a/SKILL.md', clients: ['cursor'], kind: 'drift', what: '100% gone,\nreally' }])));
  assert.equal(line, '::error file=plugins/canva-cursor/skills/canva-a/SKILL.md,line=6,title=canva-a has drifted in Cursor::100%25 gone,%0Areally Copy the right version with sync-skills.ts --write --from <client>, or record why in skill-drift.json.');
});
