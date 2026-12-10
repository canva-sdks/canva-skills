// The ChatGPT upload zip keeps the layout of the 17.0.3 upload, which OpenAI's
// portal accepted on 20 Nov 2026: only its own files at the root, the same
// manifest fields in the same order, and the same MCP config.
//
//   node --test test/chatgpt-zip.test.ts

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// From the 17.0.3 zip.
const ROOT_FILES = ['LICENSE', 'mcp.json', 'plugin.json', 'assets/logo.png'];
const MANIFEST_KEYS = [
  '$schema', 'name', 'description', 'repository', 'keywords', 'version', 'author', 'author/name', 'homepage', 'license',
  'extensions', 'extensions/com.openai', 'extensions/com.openai/interface',
  ...['displayName', 'shortDescription', 'longDescription', 'developerName', 'category', 'capabilities', 'websiteURL',
    'supportURL', 'privacyPolicyURL', 'termsOfServiceURL', 'defaultPrompt', 'logo', 'composerIcon']
    .map(k => `extensions/com.openai/interface/${k}`),
  'extensions/com.openai/review', 'extensions/com.openai/review/prompts',
  'extensions/com.openai/publication', 'extensions/com.openai/publication/release_notes',
];
// Fields this upload doesn't change from 17.0.3. The version, and the copy written
// for the four skills (descriptions, keywords, prompts, release notes), may differ.
const SAME = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
  name: 'canva',
  repository: 'https://github.com/canva-sdks/canva-skills',
  author: { name: 'Canva Pty Ltd.' },
  homepage: 'https://www.canva.com',
  license: 'Apache-2.0',
};
const SAME_INTERFACE = {
  displayName: 'Canva',
  shortDescription: 'Create, review, edit designs',
  developerName: 'Canva Pty Ltd.',
  category: 'Creativity',
  capabilities: [],
  websiteURL: 'https://www.canva.com',
  supportURL: 'https://www.canva.com/help/contact-us/',
  privacyPolicyURL: 'https://www.canva.com/policies/privacy-policy/',
  termsOfServiceURL: 'https://www.canva.com/policies/terms-of-use/',
  logo: './assets/logo.png',
  composerIcon: './assets/logo.png',
};
const SAME_REVIEW = {
  prompts: [
    'Create an editable Instagram post announcing our Saturday farmers market.',
    'Turn this Instagram announcement into a story and a three-slide carousel.',
  ],
};
const MCP = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
  mcpServers: { canva: { type: 'streamable-http', url: 'https://openai.canva.com/mcp' } },
};

const dir = mkdtempSync(join(tmpdir(), 'chatgpt-zip-'));
const zip = join(dir, 'upload.zip');
execFileSync(join(root, 'scripts/chatgpt-zip.sh'), ['plugins/canva-codex', 'chatgpt-upload', 'LICENSE', zip], { cwd: root });
const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
const read = (f: string) => execFileSync('unzip', ['-p', zip, f], { encoding: 'utf8' });
const manifest = JSON.parse(read('plugin.json'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

const keyPaths = (o: Record<string, unknown>, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => {
  const path = at ? `${at}/${k}` : k;
  return [path, ...(v && typeof v === 'object' && !Array.isArray(v) ? keyPaths(v as Record<string, unknown>, path) : [])];
});

test('the zip holds the 17.0.3 root files, then the skills, and nothing else', () => {
  assert.deepEqual(entries.slice(0, ROOT_FILES.length), ROOT_FILES);
  const rest = entries.slice(ROOT_FILES.length);
  const stray = rest.filter(e => !/^skills\/[a-z0-9-]+\/(SKILL\.md|references\/[^/]+\.md)$/.test(e));
  assert.deepEqual(stray, [], 'no directory entries, dotfiles or files outside skills/');
});

test("the zip's skills are Codex's skills, each named for its folder", () => {
  const zipped = [...new Set(entries.filter(e => e.startsWith('skills/')).map(e => e.split('/')[1]))].sort();
  assert.deepEqual(zipped, readdirSync(join(root, 'plugins/canva-codex/skills')).sort());
  for (const name of zipped) {
    assert.match(read(`skills/${name}/SKILL.md`), new RegExp(`^---\\n[\\s\\S]*?^name:\\s*${name}\\s*$`, 'm'));
  }
});

test('plugin.json has the 17.0.3 fields in the 17.0.3 order', () => {
  assert.deepEqual(keyPaths(manifest), MANIFEST_KEYS);
});

test('plugin.json keeps every 17.0.3 value but the version and the skill copy', () => {
  const openai = manifest.extensions['com.openai'];
  for (const [k, v] of Object.entries(SAME)) assert.deepEqual(manifest[k], v, k);
  for (const [k, v] of Object.entries(SAME_INTERFACE)) assert.deepEqual(openai.interface[k], v, `interface.${k}`);
  assert.deepEqual(openai.review, SAME_REVIEW);
  assert.equal(openai.interface.longDescription, manifest.description, 'the long description repeats the description, as in 17.0.3');
  assert.ok(manifest.description.trim() && openai.publication.release_notes.trim(), 'description and release notes are set');
});

// developers.openai.com/plugins/deploy/submission
test("plugin.json fits OpenAI's listing limits", () => {
  const ui = manifest.extensions['com.openai'].interface;
  assert.ok(ui.displayName.length <= 30 && ui.shortDescription.length <= 30, 'display name and short description: 30 characters');
  assert.ok(ui.longDescription.length <= 4000, 'long description: 4000 characters');
  assert.ok(ui.defaultPrompt.length <= 3 && ui.defaultPrompt.every((p: string) => p.length <= 128), 'up to 3 prompts of 128 characters');
  assert.ok(manifest.keywords.length <= 25, 'up to 25 keywords');
});

test('mcp.json and LICENSE are as 17.0.3 shipped them', () => {
  assert.deepEqual(JSON.parse(read('mcp.json')), MCP);
  assert.equal(read('LICENSE'), readFileSync(join(root, 'LICENSE'), 'utf8'));
});
