#!/usr/bin/env node
// Keeps the skills in each client's package the same, except where
// skill-drift.json records that a client is meant to differ.
//
//   node scripts/sync-skills.mjs                      # check
//   node scripts/sync-skills.mjs --write              # copy Claude's skills to the other clients
//   node scripts/sync-skills.mjs --write --from codex # copy Codex's skills to the other clients
//
// The check compares every client with Claude's copy (or, for a skill Claude
// doesn't ship, with the first client that does). It fails on any difference
// skill-drift.json doesn't record, and on any record that no longer matches a
// difference, so the file only ever lists real drift.

import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIENTS, loadClient, workingTree } from './packages.mjs';

export const DRIFT_FILE = 'skill-drift.json';

export function findDrift(tree = workingTree()) {
  const errors = [];
  const packages = [];
  for (const client of CLIENTS) {
    const pkg = loadClient(tree, client, message => errors.push(`${client.id}: ${message}`));
    if (!pkg) continue;
    const files = new Map();
    for (const file of tree.list(`${pkg.dir}/skills`)) files.set(file, tree.read(`${pkg.dir}/skills/${file}`));
    packages.push({ client, dir: pkg.dir, skills: new Set(pkg.skillDirs), files });
  }

  const skills = [...new Set(packages.flatMap(p => [...p.skills]))].sort();
  const missing = [];
  const different = [];
  for (const skill of skills) {
    const holders = packages.filter(p => p.skills.has(skill));
    const reference = holders[0];
    for (const p of packages) {
      if (!p.skills.has(skill)) missing.push({ client: p.client.id, skill, from: reference });
    }
    const inSkill = p => [...p.files.keys()].filter(f => f.startsWith(`${skill}/`));
    for (const p of holders.slice(1)) {
      for (const file of [...new Set([...inSkill(reference), ...inSkill(p)])].sort()) {
        const want = reference.files.get(file);
        const got = p.files.get(file);
        if (want && got && want.equals(got)) continue;
        const how = !got ? 'is missing' : !want ? `is not in ${reference.client.name}'s copy` : `differs from ${reference.client.name}'s`;
        different.push({ client: p.client.id, file, how, from: reference });
      }
    }
  }
  return { errors, packages, missing, different };
}

export function readRecord(tree = workingTree()) {
  const raw = tree.read(DRIFT_FILE);
  if (raw === undefined) return { missing: [], different: [] };
  const record = JSON.parse(raw.toString());
  return { missing: record.missing ?? [], different: record.different ?? [] };
}

// Everything wrong apart from unrecorded file differences, which are returned
// separately so compare-skills.mjs can judge them instead of failing on them.
export function review(tree = workingTree()) {
  const { errors, missing, different, packages } = findDrift(tree);
  let record;
  try {
    record = readRecord(tree);
  } catch (e) {
    return { errors: [`${DRIFT_FILE} is not valid JSON: ${e.message}`], unrecorded: [], packages };
  }
  const ids = new Set(CLIENTS.map(c => c.id));
  for (const [i, r] of [...record.missing, ...record.different].entries()) {
    if (!ids.has(r.client)) errors.push(`${DRIFT_FILE} entry ${i + 1} names an unknown client "${r.client}"`);
    if (!r.reason?.trim()) errors.push(`${DRIFT_FILE}: ${r.client} ${r.skill ?? r.file} needs a reason`);
  }

  const recordedMissing = r => record.missing.some(m => m.client === r.client && m.skill === r.skill);
  const recordedDifferent = r => record.different.some(d => d.client === r.client && (d.file === r.file || d.file === r.file.split('/')[0]));
  const name = id => CLIENTS.find(c => c.id === id)?.name ?? id;

  for (const m of missing.filter(m => !recordedMissing(m))) {
    errors.push(`${name(m.client)} doesn't ship ${m.skill}, which ${m.from.client.name} does. Copy it with --write, or record why in ${DRIFT_FILE}.`);
  }
  for (const m of record.missing.filter(m => !missing.some(x => x.client === m.client && x.skill === m.skill))) {
    errors.push(`${DRIFT_FILE} says ${name(m.client)} leaves out ${m.skill}, but it ships it now. Remove the entry.`);
  }
  for (const d of record.different.filter(d => !different.some(x => x.client === d.client && (x.file === d.file || x.file.split('/')[0] === d.file)))) {
    errors.push(`${DRIFT_FILE} says ${name(d.client)}'s skills/${d.file} differs, but it matches now. Remove the entry.`);
  }
  return { errors, unrecorded: different.filter(d => !recordedDifferent(d)), packages };
}

export const clientName = id => CLIENTS.find(c => c.id === id)?.name ?? id;

export function check(tree = workingTree()) {
  const { errors, unrecorded } = review(tree);
  return [
    ...errors,
    ...unrecorded.map(d => `${clientName(d.client)}'s skills/${d.file} ${d.how}. Copy the change to every client with --write, or record why in ${DRIFT_FILE}.`),
  ];
}

// Copies `from`'s skills into every other client, except where the record
// says that client is meant to differ. Returns the files it changed.
export function write(fromId = 'claude', root = '.') {
  const tree = workingTree();
  const { packages } = findDrift(tree);
  const record = readRecord(tree);
  const source = packages.find(p => p.client.id === fromId);
  if (!source) throw new Error(`unknown client "${fromId}"; use one of ${CLIENTS.map(c => c.id).join(', ')}`);
  const keep = (client, file) =>
    record.different.some(d => d.client === client && (d.file === file || d.file === file.split('/')[0]));
  const changed = [];
  for (const p of packages.filter(p => p !== source)) {
    for (const skill of source.skills) {
      if (record.missing.some(m => m.client === p.client.id && m.skill === skill)) continue;
      const wanted = [...source.files.keys()].filter(f => f.startsWith(`${skill}/`));
      const present = [...p.files.keys()].filter(f => f.startsWith(`${skill}/`));
      for (const file of present.filter(f => !wanted.includes(f) && !keep(p.client.id, f))) {
        rmSync(join(root, p.dir, 'skills', file));
        changed.push(`${p.dir}/skills/${file} (removed)`);
      }
      for (const file of wanted.filter(f => !keep(p.client.id, f))) {
        const content = source.files.get(file);
        if (p.files.get(file)?.equals(content)) continue;
        const from = join(root, source.dir, 'skills', file);
        const to = join(root, p.dir, 'skills', file);
        mkdirSync(dirname(to), { recursive: true });
        if (existsSync(to) || isLink(to)) rmSync(to);
        if (isLink(from)) symlinkSync(readlinkSync(from), to);
        else writeFileSync(to, readFileSync(from));
        changed.push(`${p.dir}/skills/${file}`);
      }
    }
  }
  return changed;
}

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf('--from');
  if (args.includes('--write')) {
    try {
      const changed = write(fromIdx >= 0 ? args[fromIdx + 1] : 'claude');
      console.log(changed.length ? `Copied:\n  ${changed.join('\n  ')}` : 'Nothing to copy.');
      if (changed.length) console.log('Bump the version of each client that changed, and list any new skill in manifests that list skills.');
    } catch (e) {
      console.error(e.message);
      process.exit(2);
    }
  }
  const errors = check();
  if (errors.length) {
    console.error(`Skills drift between clients:\n  ${errors.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`Skills match across clients, apart from what ${DRIFT_FILE} records.`);
}
