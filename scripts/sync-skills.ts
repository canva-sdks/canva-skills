#!/usr/bin/env node
// Keeps each skill the same in every client's package, except where
// skill-drift.json records that a client is meant to differ. No client is the
// reference: a skill's copies are compared with each other.
//
//   node scripts/sync-skills.ts                       # check
//   node scripts/sync-skills.ts --write --from cursor # copy Cursor's skills to the other clients, not Claude
//   node scripts/sync-skills.ts --write --from cursor --claude # Claude too: a Claude release
//
// It fails on any difference skill-drift.json doesn't record, and on any
// record that no longer matches a difference, so the file only ever lists real
// drift.

import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIENTS, loadClient, workingTree } from './packages.ts';
import type { Client, Tree } from './packages.ts';

export interface Package {
  client: Client;
  dir: string;
  skills: Set<string>;
  // Path under skills/ to content; undefined for a file the tree can't read.
  files: Map<string, Buffer | undefined>;
}
export interface Copy {
  clients: string[];
  content: Buffer | undefined;
}
export interface Differing {
  skill: string;
  clients: string[];
  files: { file: string; copies: Copy[] }[];
}
interface DriftRecord {
  missing: { client: string; skill: string; reason?: string }[];
  different: { client: string; file: string; reason?: string }[];
}

export const DRIFT_FILE = 'skill-drift.json';

export const clientName = (id: string): string => CLIENTS.find(c => c.id === id)?.name ?? id;
export const listNames = (ids: string[]): string => {
  const names = ids.map(clientName);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};

export function findDrift(tree: Tree = workingTree()) {
  const errors: string[] = [];
  const packages: Package[] = [];
  for (const client of CLIENTS) {
    const pkg = loadClient(tree, client, message => errors.push(`${client.id}: ${message}`));
    if (!pkg) continue;
    const files = new Map<string, Buffer | undefined>();
    for (const file of tree.list(`${pkg.dir}/skills`)) files.set(file, tree.read(`${pkg.dir}/skills/${file}`));
    packages.push({ client, dir: pkg.dir, skills: new Set(pkg.skillDirs), files });
  }
  const skills = [...new Set(packages.flatMap(p => [...p.skills]))].sort();
  const missing: { client: string; skill: string; holders: string[] }[] = [];
  for (const skill of skills) {
    const holders = packages.filter(p => p.skills.has(skill)).map(p => p.client.id);
    for (const p of packages.filter(p => !p.skills.has(skill))) missing.push({ client: p.client.id, skill, holders });
  }
  return { errors, packages, skills, missing };
}

// The versions of one file across the given packages, clients that share a version grouped.
export function versions(packages: Package[], file: string): Copy[] {
  const groups = new Map<string, Copy>();
  for (const p of packages) {
    const content = p.files.get(file);
    const key = content === undefined ? '' : `=${content.toString('base64')}`;
    if (!groups.has(key)) groups.set(key, { clients: [], content });
    groups.get(key)!.clients.push(p.client.id);
  }
  return [...groups.values()].sort((x, y) => y.clients.length - x.clients.length);
}

export const describe = (copies: Copy[]): string =>
  `${copies.length} versions: ${copies.map(c => `${listNames(c.clients)}${c.content === undefined ? ' (no file)' : ''}`).join('; ')}`;

export function readRecord(tree: Tree = workingTree()): DriftRecord {
  const raw = tree.read(DRIFT_FILE);
  if (raw === undefined) return { missing: [], different: [] };
  const record = JSON.parse(raw.toString());
  return { missing: record.missing ?? [], different: record.different ?? [] };
}

const covers = (d: { file: string }, file: string) => d.file === file || d.file === file.split('/')[0];

// Everything wrong apart from skills whose copies differ, which are returned
// separately so compare-skills.ts can judge them instead of failing on them.
export function review(tree: Tree = workingTree()): { errors: string[]; differing: Differing[]; packages: Package[] } {
  const { errors, packages, skills, missing } = findDrift(tree);
  let record: DriftRecord;
  try {
    record = readRecord(tree);
  } catch (e) {
    return { errors: [`${DRIFT_FILE} is not valid JSON: ${(e as Error).message}`], differing: [], packages };
  }
  const ids = new Set(CLIENTS.map(c => c.id));
  for (const [i, r] of [...record.missing, ...record.different].entries()) {
    if (!ids.has(r.client)) errors.push(`${DRIFT_FILE} entry ${i + 1} names an unknown client "${r.client}"`);
    if (!r.reason?.trim()) errors.push(`${DRIFT_FILE}: ${r.client} ${'skill' in r ? r.skill : r.file} needs a reason`);
  }

  for (const m of missing.filter(m => !record.missing.some(r => r.client === m.client && r.skill === m.skill))) {
    errors.push(`${clientName(m.client)} doesn't ship ${m.skill}, which ${listNames(m.holders)} ${m.holders.length === 1 ? 'ships' : 'ship'}. Copy it with --write --from <client>, or record why in ${DRIFT_FILE}.`);
  }
  for (const m of record.missing.filter(m => !missing.some(x => x.client === m.client && x.skill === m.skill))) {
    errors.push(`${DRIFT_FILE} says ${clientName(m.client)} leaves out ${m.skill}, but it ships it now. Remove the entry.`);
  }

  const recorded = (client: string, file: string) => record.different.some(d => d.client === client && covers(d, file));
  const differing: Differing[] = [];
  for (const skill of skills) {
    const holders = packages.filter(p => p.skills.has(skill));
    const files = [...new Set(holders.flatMap(p => [...p.files.keys()].filter(f => f.startsWith(`${skill}/`))))].sort();
    const differ: Differing['files'] = [];
    for (const file of files) {
      const copies = versions(holders.filter(p => !recorded(p.client.id, file)), file);
      if (copies.length > 1) differ.push({ file, copies });
    }
    if (differ.length) differing.push({ skill, clients: holders.map(p => p.client.id), files: differ });
  }
  for (const d of record.different) {
    const skill = d.file.split('/')[0];
    const holders = packages.filter(p => p.skills.has(skill));
    if (!holders.some(p => p.client.id === d.client)) continue;
    const files = [...new Set(holders.flatMap(p => [...p.files.keys()].filter(f => covers(d, f))))];
    if (files.every(f => versions(holders.filter(p => p.client.id === d.client || !recorded(p.client.id, f)), f).length === 1)) {
      errors.push(`${DRIFT_FILE} says ${clientName(d.client)}'s skills/${d.file} differs, but it matches now. Remove the entry.`);
    }
  }
  return { errors, differing, packages };
}

export function check(tree: Tree = workingTree()): string[] {
  const { errors, differing } = review(tree);
  return [
    ...errors,
    ...differing.flatMap(d =>
      d.files.map(f => `skills/${f.file} has ${describe(f.copies)}. Copy the right one to every client with --write --from <client>, or record why in ${DRIFT_FILE}.`),
    ),
  ];
}

// Copies `from`'s skills into every other client, except where the record
// says that client is meant to differ. Claude is left alone unless `claude` is
// set, since changing what it loads releases it. Returns the files it changed.
export function write(fromId: string, root = '.', { claude = false } = {}): string[] {
  const tree = workingTree();
  const { packages } = findDrift(tree);
  const record = readRecord(tree);
  const source = packages.find(p => p.client.id === fromId);
  if (!source) throw new Error(`unknown client "${fromId}"; use one of ${CLIENTS.map(c => c.id).join(', ')}`);
  const keep = (client: string, file: string) =>
    record.different.some(d => d.client === client && (d.file === file || d.file === file.split('/')[0]));
  const changed: string[] = [];
  for (const p of packages.filter(p => p !== source && (claude || p.client.id !== 'claude'))) {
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
        if (content && p.files.get(file)?.equals(content)) continue;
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

function isLink(path: string) {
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
      if (fromIdx < 0) throw new Error(`Say which client's copy is right: --write --from <${CLIENTS.map(c => c.id).join('|')}>`);
      const changed = write(args[fromIdx + 1], '.', { claude: args.includes('--claude') });
      console.log(changed.length ? `Copied:\n  ${changed.join('\n  ')}` : 'Nothing to copy.');
      if (!args.includes('--claude') && args[fromIdx + 1] !== 'claude') console.log(`Left Claude's package alone. Record its copy as different in ${DRIFT_FILE}, or add --claude for a Claude release.`);
      if (changed.length) console.log('List any new skill in the manifests that list skills. Versions change in the release PR.');
    } catch (e) {
      console.error((e as Error).message);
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
