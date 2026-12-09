// Every skill a client's package lists or mentions, and every file a skill
// links to, must be inside that client's package: an install only has its own
// folder.
//
//   node --test scripts/skill-references.test.mjs

import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTS, loadClient, workingTree } from './packages.mjs';
import { makeRepo, skill } from './test-repo.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const LINK = /(?:\]\(|`)((?:\.{1,2}\/)*(?:references|scripts|assets|templates|examples)\/[^)`\s#<>]+)/g;

export function unreachable(tree) {
  const problems = [];
  const packages = CLIENTS.map(client => ({ client, pkg: loadClient(tree, client, m => problems.push(`${client.name}: ${m}`)) })).filter(p => p.pkg);
  const known = new Set(packages.flatMap(p => p.pkg.skillDirs));
  for (const { client, pkg } of packages) {
    const files = tree.list(`${pkg.dir}/skills`);
    const has = path => files.some(f => f === path || f.startsWith(`${path}/`));
    for (const name of pkg.skills.filter(s => !pkg.skillDirs.includes(s))) {
      problems.push(`${client.name}'s manifest lists ${name}, which isn't in ${pkg.dir}/skills/`);
    }
    for (const file of files.filter(f => f.endsWith('.md') && pkg.skills.includes(f.split('/')[0]))) {
      const text = tree.read(`${pkg.dir}/skills/${file}`).toString();
      const own = file.split('/')[0];
      for (const name of new Set(text.match(/\bcanva-[a-z0-9-]+\b/g) ?? [])) {
        if (name !== own && known.has(name) && !pkg.skills.includes(name)) {
          problems.push(`${client.name}'s ${file} hands off to ${name}, which ${client.name} doesn't ship`);
        }
      }
      for (const [, link] of text.matchAll(LINK)) {
        const fromFile = posix.normalize(posix.join(posix.dirname(file), link));
        const fromSkill = posix.normalize(posix.join(own, link));
        if (!has(fromFile) && !has(fromSkill)) problems.push(`${client.name}'s ${file} links to ${link}, which isn't in its package`);
      }
    }
  }
  return problems;
}

function inRepo(dir, fn) {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    return fn();
  } finally {
    process.chdir(cwd);
  }
}

test('every skill and file this repository references is in the package that needs it', () => {
  assert.deepEqual(inRepo(join(here, '..'), () => unreachable(workingTree())), []);
});

test('a skill that hands off to a skill its client doesn\'t ship fails', () => {
  const repo = makeRepo(join(here, 'sync-skills.mjs'));
  repo.write('plugins/canva-antigravity/skills/canva-a/SKILL.md', skill('canva-a', 'Then hand off to canva-b.'));
  assert.match(inRepo(repo.dir, () => unreachable(workingTree())).join('\n'), /Antigravity's canva-a\/SKILL\.md hands off to canva-b, which Antigravity doesn't ship/);
});

test('a link to a file missing from the package fails, wherever the file is linked from', () => {
  const repo = makeRepo(join(here, 'sync-skills.mjs'));
  repo.write('plugins/canva-codex/skills/canva-a/SKILL.md', skill('canva-a', 'See [formats](references/formats.md).'));
  repo.write('plugins/canva-cursor/skills/canva-a/references/formats.md', 'Formats.\n');
  repo.write('plugins/canva-cursor/skills/canva-a/SKILL.md', skill('canva-a', 'See [formats](references/formats.md).'));
  const problems = inRepo(repo.dir, () => unreachable(workingTree()));
  assert.match(problems.join('\n'), /Codex's canva-a\/SKILL\.md links to references\/formats\.md, which isn't in its package/);
  assert.doesNotMatch(problems.join('\n'), /Cursor/);
});

test('a manifest that lists a skill the package doesn\'t have fails', () => {
  const repo = makeRepo(join(here, 'sync-skills.mjs'));
  repo.json('plugins/canva/.claude-plugin/plugin.json', m => m.skills.push('./skills/canva-gone'));
  assert.match(inRepo(repo.dir, () => unreachable(workingTree())).join('\n'), /canva-gone/);
});
