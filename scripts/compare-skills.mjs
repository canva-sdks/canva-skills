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
import { check, clientName, DRIFT_FILE, review } from './sync-skills.mjs';

export const MODEL = 'claude-opus-5-5';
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
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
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
    return { errors, results: [] };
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
  return { errors, results };
}

function report(results) {
  const lines = results.map(r => {
    if (r.failed) return `- **${clientName(r.client)} ${r.skill}**: not reviewed (${r.failed})`;
    const ok = r.verdict.verdict === 'same_substance';
    return [
      `- **${clientName(r.client)} ${r.skill}**: ${ok ? 'adapted, same substance' : 'drifted'}. ${r.verdict.summary}`,
      ...r.verdict.differences.map(d => `  - \`${d.file}\` (${d.kind.replace('_', ' ')}): ${d.what}`),
    ].join('\n');
  });
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('No ANTHROPIC_API_KEY, so comparing skills byte for byte instead.');
    const errors = check();
    if (errors.length) {
      console.error(`Skills drift between clients:\n  ${errors.join('\n  ')}`);
      process.exit(1);
    }
    console.log(`Skills match across clients, apart from what ${DRIFT_FILE} records.`);
    process.exit(0);
  }
  try {
    await import('@anthropic-ai/sdk');
  } catch {
    console.error('Install the SDK first: npm install --no-save @anthropic-ai/sdk@1.18.0');
    process.exit(2);
  }
  const { errors, results } = await compare();
  if (results.length) {
    const summary = `### Skills that differ between clients, reviewed by ${MODEL}\n\n${report(results)}\n`;
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  if (errors.length) {
    console.error(`Skills drift between clients:\n  ${errors.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`Every client's skills say the same thing as Claude's${results.length ? `; ${results.length} adapted cop${results.length === 1 ? 'y' : 'ies'} reviewed` : ''}, apart from what ${DRIFT_FILE} records.`);
}
