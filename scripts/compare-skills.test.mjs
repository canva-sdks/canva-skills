// Tests for compare-skills.mjs with a stand-in for Claude, so they need no key.
//
//   node --test scripts/compare-skills.test.mjs

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workingTree } from './packages.mjs';
import { annotations, compare, MAX_REVIEWS, summarize } from './compare-skills.mjs';
import { makeRepo as makeFixture, skill } from './test-repo.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const makeRepo = () => {
  const repo = makeFixture(join(here, 'compare-skills.mjs'));
  repo.write('skill-drift.json', { missing: [{ client: 'antigravity', skill: 'canva-b', reason: 'Not for Antigravity.' }], different: [] });
  return repo;
};

// Run compare() against a fixture repo's working tree.
async function compareIn(repo, judge) {
  const cwd = process.cwd();
  process.chdir(repo.dir);
  try {
    return await compare({ tree: workingTree(), judge });
  } finally {
    process.chdir(cwd);
  }
}

const verdict = (v, summary = 'Summary.') => async () => ({ verdict: v, summary, differences: [] });

test('identical copies need no review', async () => {
  let calls = 0;
  const { errors, results } = await compareIn(makeRepo(), async () => (calls++, verdict('drift')()));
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

test('drift Claude finds fails, with its summary', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Do the thing. Never ask before saving.'));
  const { errors } = await compareIn(repo, verdict('drift', 'Cursor drops the approval step.'));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Cursor's canva-a has drifted from Claude's: Cursor drops the approval step\./);
});

test('the prompt holds both copies of each differing file, and one review per client and skill', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex wording.'));
  repo.write('plugins/canva-codex/skills/canva-a/references/extra.md', 'Codex only.\n');
  const prompts = [];
  await compareIn(repo, async p => (prompts.push(p), verdict('same_substance')()));
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /<file path="skills\/canva-a\/SKILL\.md" copy="reference">[\s\S]*Do the thing\./);
  assert.match(prompts[0], /<file path="skills\/canva-a\/SKILL\.md" copy="codex">[\s\S]*Codex wording\./);
  assert.match(prompts[0], /<file path="skills\/canva-a\/references\/extra\.md" copy="reference">\n\(absent\)/);
});

test('recorded drift is not sent for review', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex only.'));
  repo.json('skill-drift.json', d => d.different.push({ client: 'codex', file: 'canva-a', reason: 'Codex has its own flow.' }));
  let calls = 0;
  const { errors } = await compareIn(repo, async () => (calls++, verdict('drift')()));
  assert.deepEqual(errors, []);
  assert.equal(calls, 0);
});

test('a review that fails, fails the check', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex.'));
  const { errors } = await compareIn(repo, async () => { throw new Error('Claude declined to review it'); });
  assert.match(errors[0], /Codex's canva-a differs from Claude's and couldn't be reviewed: Claude declined/);
});

test('a missing skill still needs a record; Claude can\'t excuse it', async () => {
  const repo = makeRepo();
  repo.json('skill-drift.json', d => (d.missing = []));
  const { errors } = await compareIn(repo, verdict('same_substance'));
  assert.match(errors.join('\n'), /Antigravity doesn't ship canva-b/);
});

test('more differing copies than a run reviews fails without calling Claude', async () => {
  const repo = makeRepo();
  for (let i = 0; i <= MAX_REVIEWS; i++) {
    for (const pkg of ['canva', 'canva-codex', 'canva-cursor', 'canva-antigravity']) repo.write(`plugins/${pkg}/skills/canva-s${i}/SKILL.md`, skill(`canva-s${i}`));
    repo.write(`plugins/canva-codex/skills/canva-s${i}/SKILL.md`, skill(`canva-s${i}`, 'Codex.'));
  }
  let calls = 0;
  const { errors } = await compareIn(repo, async () => (calls++, verdict('same_substance')()));
  assert.equal(calls, 0);
  assert.match(errors.join('\n'), new RegExp(`${MAX_REVIEWS + 1} skill copies differ from Claude's, more than the ${MAX_REVIEWS} a run reviews`));
});

test('a copy too big to review fails without calling Claude', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'x'.repeat(250_000)));
  let calls = 0;
  const { errors } = await compareIn(repo, async () => (calls++, verdict('same_substance')()));
  assert.equal(calls, 0);
  assert.match(errors[0], /couldn't be reviewed: the copies are over 200 KB/);
});

test('without a key it falls back to the exact check', () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex.'));
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.GITHUB_ACTIONS;
  delete env.GITHUB_STEP_SUMMARY;
  const r = spawnSync(process.execPath, [join(here, 'compare-skills.mjs')], { cwd: repo.dir, encoding: 'utf8', env });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /No ANTHROPIC_API_KEY, so comparing skills word for word/);
  assert.match(r.stderr, /Codex's canva-a differs from Claude's\./);
});

test('the summary leads with the result, says how to fix drift, and names no model', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'Codex tools.'));
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Never ask before saving.'));
  const judge = async prompt => (prompt.includes('Cursor') ? verdict('drift', 'Cursor drops the approval step.') : verdict('same_substance', 'Only tool names.'))();
  const outcome = await compareIn(repo, judge);
  const md = summarize(outcome);
  assert.match(md.split('\n')[0], /^## ❌ Skill drift$/);
  assert.match(md, /\*\*1 copy drifted\*\*, 1 copy adapted to its client\./);
  assert.match(md, /\| ❌ \| Cursor \| `canva-a` \| \*\*Drifted\.\*\* Cursor drops the approval step\. \|/);
  assert.match(md, /sync-skills\.mjs --write/);
  assert.doesNotMatch(md, /claude-|opus|sonnet/i);
  assert.match(summarize({ ...outcome, errors: [], results: outcome.results.slice(0, 0) }), /^## ✅ Skill drift\n\nEvery client's skills say the same thing\./);
});

test('annotations point at the drifted file and escape what GitHub would misread', async () => {
  const repo = makeRepo();
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'Never ask.'));
  const judge = async () => ({ verdict: 'drift', summary: 'S.', differences: [{ file: 'skills/canva-a/SKILL.md', kind: 'drift', what: '100% gone,\nreally' }] });
  const [line] = annotations(await compareIn(repo, judge));
  assert.equal(line, "::error file=plugins/canva-cursor/skills/canva-a/SKILL.md,title=Cursor's canva-a has drifted::100%25 gone,%0Areally Copy the change with sync-skills.mjs --write, or record why in skill-drift.json.");
});
