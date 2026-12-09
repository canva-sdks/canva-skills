#!/usr/bin/env node
// Checks each client's plugin package, and that a client's version goes up
// whenever what it ships changes.
//
//   node scripts/check-packages.ts                 # check the working tree
//   node scripts/check-packages.ts --base main     # also compare with main
//
// No dependencies, so it runs anywhere Node 18+ and git do.

import { execFileSync } from 'node:child_process';
import { CLIENTS, compareVersions, gitRef, loadClient, workingTree } from './packages.ts';

const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const baseRef = baseIdx >= 0 ? args[baseIdx + 1] : undefined;
if (baseIdx >= 0 && !baseRef) {
  console.error('--base needs a git ref, such as origin/main');
  process.exit(2);
}

const errors: string[] = [];
const fail = (client: string, message: string) => errors.push(`${client}: ${message}`);

const head = workingTree();
// A missing base would make every client look new and pass.
if (baseRef) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${baseRef}^{commit}`], { stdio: 'ignore' });
  } catch {
    console.error(`--base ${baseRef} is not a commit here. Fetch it first, for example: git fetch origin main`);
    process.exit(2);
  }
}
const base = baseRef ? gitRef(baseRef) : undefined;
const rows: string[][] = [];
const packages = new Map<string, string>();

for (const client of CLIENTS) {
  const now = loadClient(head, client, message => fail(client.id, message));
  if (!now) continue;

  // Each client gets a package of its own, so a change can reach one client only.
  if (packages.has(now.dir)) {
    fail(client.id, `shares ${now.dir} with ${packages.get(now.dir)}; each client needs its own package`);
  } else {
    packages.set(now.dir, client.id);
  }

  const version = now.manifest.version;
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
    fail(client.id, `${now.manifestPath} needs a "version" like 1.2.3 (found ${JSON.stringify(version)})`);
  }
  if (now.entry.version !== undefined && now.entry.version !== version) {
    fail(client.id, `${client.marketplace} says ${now.entry.version} but ${now.manifestPath} says ${version}`);
  }

  for (const skill of now.skills) {
    const skillMd = head.read(`${now.dir}/skills/${skill}/SKILL.md`);
    if (!skillMd) {
      fail(client.id, `${now.manifestPath} lists ${skill}, but ${now.dir}/skills/${skill}/SKILL.md is missing`);
      continue;
    }
    const name = /^---\n[\s\S]*?^name:\s*(.+?)\s*$/m.exec(skillMd.toString())?.[1];
    if (name !== skill) {
      fail(client.id, `${now.dir}/skills/${skill}/SKILL.md has name ${JSON.stringify(name)}; it must match its folder`);
    }
  }
  if (Array.isArray(now.manifest.skills)) {
    for (const extra of now.skillDirs.filter(s => !now.skills.includes(s))) {
      fail(client.id, `${now.dir}/skills/${extra} is not listed in ${now.manifestPath}, so it would not ship`);
    }
  }

  let change = 'not compared';
  if (base) {
    const before = loadClient(base, client);
    if (!before) {
      change = `new (${version})`;
    } else {
      const changed = before.hash !== now.hash;
      const order = compareVersions(version, before.manifest.version);
      if (order < 0) {
        fail(client.id, `version went down from ${before.manifest.version} to ${version}`);
      } else if (changed && order === 0) {
        fail(
          client.id,
          `${now.dir} changed but its version is still ${version}. Bump "version" in ${now.manifestPath} ` +
            `so ${client.id} users get the change, or undo the change.`,
        );
      }
      change =
        order > 0
          ? `release ${before.manifest.version} -> ${version}${changed ? '' : ' (nothing else changed)'}`
          : changed
            ? 'changed, version NOT bumped'
            : 'unchanged';
    }
  }
  rows.push([client.id, now.dir, String(version ?? 'none'), String(now.skills.length), change]);
}

const header = ['client', 'package', 'version', 'skills', base ? `vs ${base.label}` : 'change'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i])).join('  ');
console.log(line(header));
for (const r of rows) console.log(line(r));

if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nAll client packages check out.');
