#!/usr/bin/env node
// Checks that each client's skills say the same thing as Claude's, using Claude
// to judge copies that differ. A copy may adapt a skill to its client (tool
// names, steps the client can't take, wording); it may not miss or add a fix,
// rule or step the other clients could follow. Differences recorded in
// skill-drift.json are allowed without a review.
//
//   npm install --no-save @anthropic-ai/sdk@1.18.0
//   ANTHROPIC_API_KEY=... node scripts/compare-skills.mjs
//
// Without ANTHROPIC_API_KEY (pull requests from forks, local runs) it falls
// back to sync-skills.mjs's exact check.

import { appendFileSync } from 'node:fs';
import { posix } from 'node:path';
import { workingTree } from './packages.mjs';
import { clientName, DRIFT_FILE, review } from './sync-skills.mjs';

export const MODEL = 'claude-sonnet-5-5';
// Spend caps: past these a run fails without calling Claude.
export const MAX_REVIEWS = 20;
export const MAX_REVIEW_BYTES = 200_000;

const SYSTEM = `You review copies of one agent skill. The same skill ships to several AI clients (Claude, Codex, Cursor, Antigravity), each with its own copy so it can be adapted to that client. You compare one client's copy with the reference copy and decide whether they differ in substance.

Allowed (host adaptation):
- naming the tools, commands, settings or UI that this client has
- leaving out or rewording a step because this client lacks the tool or capability it needs
- wording, formatting, typo fixes, and reordering that keeps the meaning

Not allowed (drift):
- a fix, rule, constraint, approval or safety instruction, workflow step, reference file, example, or user-facing behaviour that one copy has and the other lacks or contradicts, where the other client could follow it too

Judge only the skill text. When you can't tell whether a difference is an adaptation, call it drift.`;

const SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['same_substance', 'drift'] },
    summary: { type: 'string', description: 'One sentence a reviewer can act on.' },
    differences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          file: { type: 'string' },
          kind: { type: 'string', enum: ['host_adaptation', 'drift'] },
          what: { type: 'string', description: 'What differs, in one sentence.' },
        },
        required: ['file', 'kind', 'what'],
        additionalProperties: false,
      },
    },
  },
  required: ['verdict', 'summary', 'differences'],
  additionalProperties: false,
};

const text = buf => (buf === undefined ? undefined : buf.includes(0) ? '(binary file)' : buf.toString('utf8'));

// One review per client and skill: every file that differs, both copies.
export function reviews(unrecorded, packages) {
  const groups = new Map();
  for (const d of unrecorded) {
    const skill = d.file.split('/')[0];
    const key = `${d.client}/${skill}`;
    if (!groups.has(key)) groups.set(key, { client: d.client, skill, reference: d.from, files: [] });
    groups.get(key).files.push(d.file);
  }
  return [...groups.values()].map(g => {
    const copy = packages.find(p => p.client.id === g.client);
    return {
      ...g,
      prompt: [
        `Skill: ${g.skill}. Reference: ${g.reference.client.name}'s copy. Copy under review: ${clientName(g.client)}'s.`,
        'Files that are identical in both copies are not shown.',
        ...g.files.flatMap(file => [
          `<file path="${posix.join('skills', file)}" copy="reference">\n${text(g.reference.files.get(file)) ?? '(absent)'}\n</file>`,
          `<file path="${posix.join('skills', file)}" copy="${g.client}">\n${text(copy.files.get(file)) ?? '(absent)'}\n</file>`,
        ]),
      ].join('\n\n'),
    };
  });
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
  return response.parsed_output;
}

export async function compare({ tree = workingTree(), judge = claudeJudge } = {}) {
  const { errors, unrecorded, packages } = review(tree);
  const pending = reviews(unrecorded, packages);
  if (pending.length > MAX_REVIEWS) {
    errors.push(`${pending.length} skill copies differ from Claude's, more than the ${MAX_REVIEWS} a run reviews. Copy shared changes with sync-skills.mjs --write, record intended drift in ${DRIFT_FILE}, or split the change.`);
    return { errors, results: [], packages };
  }
  const results = await Promise.all(
    pending.map(async r => {
      if (Buffer.byteLength(r.prompt) > MAX_REVIEW_BYTES) return { ...r, failed: `the copies are over ${MAX_REVIEW_BYTES / 1000} KB, too big to review` };
      try {
        return { ...r, verdict: await judge(r.prompt) };
      } catch (e) {
        return { ...r, failed: e.message };
      }
    }),
  );
  for (const r of results) {
    const where = `${clientName(r.client)}'s ${r.skill}`;
    if (r.failed) errors.push(`${where} differs from ${r.reference.client.name}'s and couldn't be reviewed: ${r.failed}`);
    else if (r.verdict.verdict !== 'same_substance') {
      errors.push(`${where} has drifted from ${r.reference.client.name}'s: ${r.verdict.summary} Copy the change with sync-skills.mjs --write, or record why in ${DRIFT_FILE}.`);
    }
  }
  return { errors, results, packages };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const cell = text => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

// The changed file a finding is about, as a repository path for annotations.
function pathOf(r, packages, file) {
  const dir = packages.find(p => p.client.id === r.client)?.dir;
  const inSkills = file?.replace(/^skills\//, '');
  return `${dir}/skills/${r.files.includes(inSkills) ? inSkills : r.files[0]}`;
}

const FIX = [
  '**To fix it**, either:',
  '',
  "- make every client match Claude's copy: `node scripts/sync-skills.mjs --write` (or `--from <client>` to copy another client's version), or",
  `- if the difference is meant to be there, add it to \`${DRIFT_FILE}\` with a reason.`,
].join('\n');

export function summarize({ errors, results, packages, exact = false }) {
  const drifted = results.filter(r => !r.failed && r.verdict.verdict !== 'same_substance');
  const adapted = results.filter(r => !r.failed && r.verdict.verdict === 'same_substance');
  const failed = results.filter(r => r.failed);
  const other = errors.filter(e => !results.some(r => e.startsWith(`${clientName(r.client)}'s ${r.skill} `)));
  const ok = !errors.length;

  const counts = [
    drifted.length && `**${plural(drifted.length, 'copy drifted', 'copies drifted')}**`,
    failed.length && `**${plural(failed.length, "copy couldn't be reviewed", "copies couldn't be reviewed")}**`,
    other.length && `**${plural(other.length, 'other problem', 'other problems')}**`,
    adapted.length && `${plural(adapted.length, 'copy adapted', 'copies adapted')} to its client`,
  ].filter(Boolean);
  const lines = [
    `## ${ok ? '✅' : '❌'} Skill drift`,
    '',
    ok
      ? `Every client's skills say the same thing${adapted.length ? `; ${counts.join(', ')}` : ''}.`
      : `${counts.join(', ')}.`,
    '',
  ];
  if (results.length) {
    lines.push('| | Client | Skill | Finding |', '|---|---|---|---|');
    for (const r of [...drifted, ...failed, ...adapted]) {
      const [icon, label, why] = r.failed
        ? ['⚠️', "Couldn't review", r.failed]
        : r.verdict.verdict === 'same_substance'
          ? ['✅', 'Adapted', r.verdict.summary]
          : ['❌', 'Drifted', r.verdict.summary];
      lines.push(`| ${icon} | ${clientName(r.client)} | \`${r.skill}\` | **${label}.** ${cell(why)} |`);
    }
    lines.push('');
  }
  if (other.length) lines.push(...other.map(e => `- ❌ ${e}`), '');
  if (!ok) lines.push(FIX, '');
  const detailed = results.filter(r => !r.failed && r.verdict.differences.length);
  if (detailed.length) {
    lines.push('<details><summary>What differs, file by file</summary>', '');
    for (const r of detailed) {
      lines.push(`**${clientName(r.client)} · \`${r.skill}\`** (compared with ${r.reference.client.name}'s copy)`, '');
      for (const d of r.verdict.differences) {
        lines.push(`- ${d.kind === 'drift' ? '❌' : '✅'} \`${pathOf(r, packages, d.file)}\`: ${d.what}`);
      }
      lines.push('');
    }
    lines.push('</details>', '');
  }
  lines.push(
    exact
      ? `<sub>Compared word for word: this run has no API key (as on pull requests from forks), so any difference fails. Differences recorded in \`${DRIFT_FILE}\` are allowed.</sub>`
      : `<sub>Copies that match the reference word for word aren't reviewed. The rest are reviewed by AI: adapting a skill to its client passes; a missing or added rule, step or fix fails. Differences recorded in \`${DRIFT_FILE}\` are allowed.</sub>`,
  );
  return lines.join('\n') + '\n';
}

const escape = (text, property = false) => {
  const out = String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return property ? out.replace(/:/g, '%3A').replace(/,/g, '%2C') : out;
};
const annotation = (level, title, message, file) =>
  `::${level} ${file ? `file=${escape(file, true)},` : ''}title=${escape(title, true)}::${escape(message)}`;

// GitHub shows these on the check and next to the file in the diff.
export function annotations({ errors, results, packages }) {
  const out = [];
  for (const r of results) {
    const who = `${clientName(r.client)}'s ${r.skill}`;
    if (r.failed) {
      out.push(annotation('error', `Couldn't review ${who}`, r.failed, pathOf(r, packages)));
    } else if (r.verdict.verdict === 'same_substance') {
      out.push(annotation('notice', `${who} is adapted to ${clientName(r.client)}`, r.verdict.summary, pathOf(r, packages, r.verdict.differences[0]?.file)));
    } else {
      const drift = r.verdict.differences.filter(d => d.kind === 'drift');
      for (const d of drift.length ? drift : [{ what: r.verdict.summary }]) {
        out.push(annotation('error', `${who} has drifted`, `${d.what} Copy the change with sync-skills.mjs --write, or record why in ${DRIFT_FILE}.`, pathOf(r, packages, d.file)));
      }
    }
  }
  for (const e of errors.filter(e => !results.some(r => e.startsWith(`${clientName(r.client)}'s ${r.skill} `)))) {
    out.push(annotation('error', 'Skill drift', e));
  }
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
    console.log(`✓ ${clientName(r.client)}'s ${r.skill} is adapted to its client: ${r.verdict.summary}`);
  }
  if (!outcome.errors.length) console.log(`Every client's skills say the same thing, apart from what ${DRIFT_FILE} records.`);
  process.exit(outcome.errors.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('No ANTHROPIC_API_KEY, so comparing skills word for word instead.');
    const { errors, unrecorded, packages } = review();
    const exact = reviews(unrecorded, packages).map(r => ({
      ...r,
      verdict: {
        verdict: 'drift',
        summary: `Differs from ${r.reference.client.name}'s copy.`,
        differences: r.files.map(f => ({ file: `skills/${f}`, kind: 'drift', what: `Differs from ${r.reference.client.name}'s copy.` })),
      },
    }));
    publish({ errors: [...errors, ...exact.map(r => `${clientName(r.client)}'s ${r.skill} differs from ${r.reference.client.name}'s.`)], results: exact, packages, exact: true });
  }
  try {
    await import('@anthropic-ai/sdk');
  } catch {
    console.error('Install the SDK first: npm install --no-save @anthropic-ai/sdk@1.18.0');
    process.exit(2);
  }
  publish(await compare());
}
