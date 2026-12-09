#!/usr/bin/env node
// Checks that each skill says the same thing in every client's package, using
// Claude to judge copies that differ. No client is the reference: a skill's
// copies are compared with each other. A copy may adapt the skill to its
// client (tool names, steps the client can't take, wording); it may not miss
// or add a fix, rule or step the other clients could follow. Differences
// recorded in skill-drift.json are allowed without a review.
//
//   npm install --no-save @anthropic-ai/sdk@1.18.0
//   ANTHROPIC_API_KEY=... node scripts/compare-skills.mjs
//
// Without ANTHROPIC_API_KEY (pull requests from forks, local runs) any
// difference fails, as in sync-skills.mjs.

import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { CLIENTS, workingTree } from './packages.mjs';
import { clientName, describe, DRIFT_FILE, listNames, review } from './sync-skills.mjs';

export const MODEL = 'claude-sonnet-5-5';
// Spend caps: past these a run fails without calling Claude. All the skills go in one request.
export const MAX_REVIEWS = 20;
export const MAX_REVIEW_BYTES = 400_000;

const SYSTEM = `You review the copies of agent skills, each skill on its own. Each skill ships to several AI clients (Claude, Codex, Cursor, Antigravity), each with its own copy so it can be adapted to that client. No copy is the reference. For each skill you decide whether every copy says the same thing in substance.

Allowed (host adaptation):
- naming the tools, commands, settings or UI that a client has
- leaving out or rewording a step because a client lacks the tool or capability it needs
- wording, formatting, typo fixes, and reordering that keeps the meaning

Not allowed (drift):
- a fix, rule, constraint, approval or safety instruction, workflow step, reference file, example, or user-facing behaviour that some copies have and others lack or contradict, where those other clients could follow it too

For each difference, name the clients whose copy is out of line with the rest. Judge only the skill text. When you can't tell whether a difference is an adaptation, call it drift.`;

const ID = { type: 'string', enum: CLIENTS.map(c => c.id) };
const SKILL = {
  type: 'object',
  properties: {
    skill: { type: 'string' },
    verdict: { type: 'string', enum: ['same_substance', 'drift'] },
    summary: { type: 'string', description: 'One sentence a reviewer can act on.' },
    differences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          file: { type: 'string' },
          clients: { type: 'array', items: ID, description: 'The clients whose copy differs from the rest.' },
          kind: { type: 'string', enum: ['host_adaptation', 'drift'] },
          what: { type: 'string', description: 'What differs, in one sentence.' },
        },
        required: ['file', 'clients', 'kind', 'what'],
        additionalProperties: false,
      },
    },
  },
  required: ['skill', 'verdict', 'summary', 'differences'],
  additionalProperties: false,
};
const SCHEMA = {
  type: 'object',
  properties: { skills: { type: 'array', items: SKILL } },
  required: ['skills'],
  additionalProperties: false,
};

const text = buf => (buf === undefined ? '(absent)' : buf.includes(0) ? '(binary file)' : buf.toString('utf8'));

// One review per skill: every file whose copies differ, each version once.
// Files that are the same in every copy are left out.
export function reviews(differing) {
  return differing.map(d => ({
    ...d,
    prompt: [
      `<skill name="${d.skill}" clients="${d.clients.join(', ')}">`,
      ...d.files.flatMap(f => f.copies.map(c => `<file path="skills/${f.file}" clients="${c.clients.join(', ')}">\n${text(c.content)}\n</file>`)),
      '</skill>',
    ].join('\n'),
  }));
}

// The skills a change touches in any client's package, or undefined to check every skill.
export function changedSkills(base, packages) {
  if (!base || /^0+$/.test(base)) return undefined;
  const r = spawnSync('git', ['diff', '--name-only', base], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git diff ${base} failed: ${r.stderr}`);
  const skills = new Set();
  for (const path of r.stdout.split('\n')) {
    const p = packages.find(p => path.startsWith(`${p.dir}/skills/`));
    if (p) skills.add(path.slice(p.dir.length + '/skills/'.length).split('/')[0]);
  }
  return skills;
}

export async function claudeJudge(prompt, options = {}) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const { betaJSONSchemaOutputFormat } = await import('@anthropic-ai/sdk/helpers/beta/json-schema');
  // A key that isn't scoped to a workspace has to name one.
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID;
  const client = new Anthropic({ ...(workspace && { defaultHeaders: { 'anthropic-workspace-id': workspace } }), ...options });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: 'high', format: betaJSONSchemaOutputFormat(SCHEMA) },
    messages: [{ role: 'user', content: prompt }],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to review it');
  if (!response.parsed_output) throw new Error(`no verdict (stop reason ${response.stop_reason})`);
  return { ...response.parsed_output, usage: response.usage };
}

export async function compare({ tree = workingTree(), judge = claudeJudge, base } = {}) {
  const { errors, differing, packages } = review(tree);
  const changed = changedSkills(base, packages);
  const pending = reviews(differing.filter(d => !changed || changed.has(d.skill)));
  if (pending.length > MAX_REVIEWS) {
    errors.push(`${pending.length} skills have copies that differ, more than the ${MAX_REVIEWS} a run reviews. Copy shared changes with sync-skills.mjs --write --from <client>, record intended drift in ${DRIFT_FILE}, or split the change.`);
    return { errors, results: [], packages };
  }
  let verdicts = [];
  let usage;
  let failed = 'Claude gave no verdict for it';
  const prompt = pending.map(r => r.prompt).join('\n\n');
  if (Buffer.byteLength(prompt) > MAX_REVIEW_BYTES) failed = `the copies are over ${MAX_REVIEW_BYTES / 1000} KB, too big to review`;
  else if (pending.length) {
    try {
      ({ skills: verdicts, usage } = await judge(prompt));
    } catch (e) {
      failed = e.message;
    }
  }
  const results = pending.map(r => {
    const verdict = verdicts.find(v => v.skill === r.skill);
    return verdict ? { ...r, verdict } : { ...r, failed };
  });
  for (const r of results) {
    if (r.failed) errors.push(`${r.skill}'s copies differ and couldn't be reviewed: ${r.failed}`);
    else if (r.verdict.verdict !== 'same_substance') {
      errors.push(`${r.skill} has drifted in ${listNames(drifted(r))}: ${r.verdict.summary} Copy the right version with sync-skills.mjs --write --from <client>, or record why in ${DRIFT_FILE}.`);
    }
  }
  return { errors, results, packages, usage };
}

// The clients a review found out of line, or every client whose copy differs.
function drifted(r, kind = 'drift') {
  const named = r.verdict?.differences.filter(d => d.kind === kind).flatMap(d => d.clients) ?? [];
  const minority = r.files.flatMap(f => f.copies.slice(1).flatMap(c => c.clients));
  const ids = named.length ? named : minority;
  return CLIENTS.map(c => c.id).filter(id => ids.includes(id));
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const cell = text => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

// The changed file a finding is about, as a repository path for annotations.
function pathOf(r, packages, client, file) {
  const dir = packages.find(p => p.client.id === client)?.dir;
  const inSkills = file?.replace(/^skills\//, '');
  return `${dir}/skills/${r.files.some(f => f.file === inSkills) ? inSkills : r.files[0].file}`;
}

const FIX = [
  '**To fix it**, either:',
  '',
  "- copy the right version to every client: `node scripts/sync-skills.mjs --write --from <client>`, naming the client whose copy is right, or",
  `- if the difference is meant to be there, add it to \`${DRIFT_FILE}\` with a reason.`,
].join('\n');

const isOwn = (e, results) => results.some(r => e.startsWith(`${r.skill} has drifted`) || e.startsWith(`${r.skill}'s copies differ`));

export function summarize({ errors, results, packages, usage, exact = false }) {
  const drift = results.filter(r => !r.failed && r.verdict.verdict !== 'same_substance');
  const adapted = results.filter(r => !r.failed && r.verdict.verdict === 'same_substance');
  const failed = results.filter(r => r.failed);
  const other = errors.filter(e => !isOwn(e, results));
  const ok = !errors.length;

  const counts = [
    drift.length && `**${plural(drift.length, 'skill drifted', 'skills drifted')}**`,
    failed.length && `**${plural(failed.length, "skill couldn't be reviewed", "skills couldn't be reviewed")}**`,
    other.length && `**${plural(other.length, 'other problem', 'other problems')}**`,
    adapted.length && `${plural(adapted.length, 'skill adapted', 'skills adapted')} to its clients`,
  ].filter(Boolean);
  const lines = [
    `## ${ok ? '✅' : '❌'} Skill drift`,
    '',
    ok ? `Every skill says the same thing for every client${adapted.length ? `; ${counts.join(', ')}` : ''}.` : `${counts.join(', ')}.`,
    '',
  ];
  if (results.length) {
    lines.push('| | Skill | Clients | Finding |', '|---|---|---|---|');
    for (const r of [...drift, ...failed, ...adapted]) {
      const [icon, label, why, who] = r.failed
        ? ['⚠️', "Couldn't review", r.failed, drifted(r)]
        : r.verdict.verdict === 'same_substance'
          ? ['✅', 'Adapted', r.verdict.summary, drifted(r, 'host_adaptation')]
          : ['❌', 'Drifted', r.verdict.summary, drifted(r)];
      lines.push(`| ${icon} | \`${r.skill}\` | ${listNames(who)} | **${label}.** ${cell(why)} |`);
    }
    lines.push('');
  }
  if (other.length) lines.push(...other.map(e => `- ❌ ${e}`), '');
  if (!ok) lines.push(FIX, '');
  if (results.length) {
    lines.push('<details><summary>What differs, file by file</summary>', '');
    for (const r of results) {
      lines.push(`**\`${r.skill}\`**`, '');
      for (const f of r.files) lines.push(`- \`skills/${f.file}\`: ${describe(f.copies)}`);
      for (const d of r.verdict?.differences ?? []) {
        lines.push(`- ${d.kind === 'drift' ? '❌' : '✅'} ${listNames(d.clients)}: ${d.what}`);
      }
      lines.push('');
    }
    lines.push('</details>', '');
  }
  if (usage) lines.push(`<sub>${plural(results.length, 'skill', 'skills')} reviewed in one request: ${usage.input_tokens.toLocaleString('en')} input tokens, ${usage.output_tokens.toLocaleString('en')} output tokens.</sub>`, '');
  lines.push(
    exact
      ? `<sub>Compared word for word: this run has no API key (as on pull requests from forks), so any difference fails. Differences recorded in \`${DRIFT_FILE}\` are allowed.</sub>`
      : `<sub>Only skills this change touches are checked, every client's copy of each, compared with each other; no client is the reference. Skills whose copies match word for word aren't reviewed. The rest are reviewed by AI: adapting a skill to a client passes; a rule, step or fix that some copies have and others don't fails. Differences recorded in \`${DRIFT_FILE}\` are allowed.</sub>`,
  );
  return lines.join('\n') + '\n';
}

const escape = (text, property = false) => {
  const out = String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return property ? out.replace(/:/g, '%3A').replace(/,/g, '%2C') : out;
};
const annotation = (level, title, message, file, line) =>
  `::${level} ${file ? `file=${escape(file, true)},${line ? `line=${line},` : ''}` : ''}title=${escape(title, true)}::${escape(message)}`;

// The first line where a client's copy of a file differs from the most common version.
function lineOf(r, client, path) {
  const f = r.files.find(f => path.endsWith(`/skills/${f.file}`));
  const own = f?.copies.find(c => c.clients.includes(client))?.content;
  const other = f?.copies.find(c => !c.clients.includes(client))?.content;
  if (!own || !other) return 1;
  const [a, b] = [own.toString().split('\n'), other.toString().split('\n')];
  const i = a.findIndex((l, n) => l !== b[n]);
  return i < 0 ? 1 : i + 1;
}

// GitHub shows these on the check and next to the file in the diff.
export function annotations({ errors, results, packages }) {
  const out = [];
  for (const r of results) {
    if (r.failed) {
      out.push(annotation('error', `Couldn't review ${r.skill}`, r.failed, pathOf(r, packages, drifted(r)[0])));
      continue;
    }
    const ok = r.verdict.verdict === 'same_substance';
    const found = r.verdict.differences.filter(d => d.kind === (ok ? 'host_adaptation' : 'drift'));
    for (const d of found.length ? found : [{ clients: drifted(r), what: r.verdict.summary }]) {
      for (const client of d.clients) {
        const file = pathOf(r, packages, client, d.file);
        out.push(
          ok
            ? annotation('notice', `${r.skill} is adapted to ${clientName(client)}`, d.what, file, lineOf(r, client, file))
            : annotation('error', `${r.skill} has drifted in ${clientName(client)}`, `${d.what} Copy the right version with sync-skills.mjs --write --from <client>, or record why in ${DRIFT_FILE}.`, file, lineOf(r, client, file)),
        );
      }
    }
  }
  for (const e of errors.filter(e => !isOwn(e, results))) out.push(annotation('error', 'Skill drift', e));
  return out;
}

function publish(outcome) {
  const summary = summarize(outcome);
  if (process.env.GITHUB_ACTIONS) {
    for (const line of annotations(outcome)) console.log(line);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  for (const e of outcome.errors) console.error(`✗ ${e}`);
  for (const r of outcome.results.filter(r => !r.failed && r.verdict.verdict === 'same_substance')) {
    console.log(`✓ ${r.skill} is adapted to ${listNames(drifted(r, 'host_adaptation'))}: ${r.verdict.summary}`);
  }
  if (outcome.usage) console.log(`Tokens: ${outcome.usage.input_tokens} input, ${outcome.usage.output_tokens} output.`);
  if (!outcome.errors.length) console.log(`Every skill says the same thing for every client, apart from what ${DRIFT_FILE} records.`);
  process.exit(outcome.errors.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('No ANTHROPIC_API_KEY, so comparing skills word for word instead.');
    const { errors, differing, packages } = review();
    const changed = changedSkills(process.env.BASE, packages);
    const exact = reviews(differing.filter(d => !changed || changed.has(d.skill))).map(r => ({
      ...r,
      verdict: { verdict: 'drift', summary: r.files.map(f => `skills/${f.file} has ${describe(f.copies)}.`).join(' '), differences: [] },
    }));
    publish({ errors: [...errors, ...exact.map(r => `${r.skill} has drifted in ${listNames(drifted(r))}: ${r.verdict.summary}`)], results: exact, packages, exact: true });
  }
  try {
    await import('@anthropic-ai/sdk');
  } catch {
    console.error('Install the SDK first: npm install --no-save @anthropic-ai/sdk@1.18.0');
    process.exit(2);
  }
  publish(await compare({ base: process.env.BASE }));
}
